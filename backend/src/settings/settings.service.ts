import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Setting } from './entities/setting.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// RN-SEC: só MASTER_ADMIN/SUPER_ADMIN podem gravar configuração global da plataforma
// (tenant_id NULL) — os demais papéis "sem tenant" (FINANCIAL_ADMIN/SUPPORT_ADMIN/
// AUDITOR_ADMIN também têm tenantId=null) não devem poder sobrescrever chaves globais
// como GOOGLE_MAPS_API_KEY ou as credenciais de WhatsApp/Gateway/IA da Plataforma &
// Integrações só porque o endpoint deriva o escopo do tenantId do próprio chamador.
const PAPEIS_CONFIG_GLOBAL: readonly string[] = [Role.MASTER_ADMIN, Role.SUPER_ADMIN];

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(Setting)
    private readonly settingsRepository: Repository<Setting>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  // Sempre inclui as configurações globais (tenant_id IS NULL — definidas por
  // MASTER_ADMIN/SUPER_ADMIN em Plataforma & Integrações) como base, e sobrepõe com as
  // configurações específicas do tenant quando houver (uma franquia pode trocar a chave
  // global por uma própria via o wizard de cadastro). tenantId ausente/null retorna só o
  // conjunto global — é exatamente o caso de quem está logado como MASTER/SUPER admin.
  async findAll(tenantId?: string | null): Promise<Record<string, string>> {
    const globalRows = await this.settingsRepository.find({ where: { tenantId: IsNull() } });
    const merged: Record<string, string> = Object.fromEntries(globalRows.map((r) => [r.key, r.value]));

    if (tenantId) {
      const tenantRows = await this.settingsRepository.find({ where: { tenantId } });
      for (const row of tenantRows) merged[row.key] = row.value;
    }

    return merged;
  }

  // Lê só o escopo exato (sem herdar o global como base) — para credenciais que
  // precisam ser um conjunto coerente e nunca uma mistura tenant+global, como o FCM de
  // cada franquia em FcmService. findAll() mistura por design (ex.: GOOGLE_MAPS_API_KEY);
  // este método é o par de leitura do escopo gravado por upsertMany(tenantId, ...).
  async findOwn(tenantId: string | null): Promise<Record<string, string>> {
    const rows = await this.settingsRepository.find({ where: { tenantId: tenantId === null ? IsNull() : tenantId } });
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async upsertMany(tenantId: string | null | undefined, updates: Record<string, string>, userId?: string, role?: string): Promise<Record<string, string>> {
    const scope = tenantId ?? null;
    if (scope === null && !PAPEIS_CONFIG_GLOBAL.includes(role ?? '')) {
      throw new ForbiddenException('Apenas MASTER_ADMIN ou SUPER_ADMIN podem alterar configurações globais da plataforma.');
    }
    // Gate 7 (N+1 real, achado da auditoria): antes fazia 1 findOne por chave
    // dentro do loop — salvar um formulário de 20+ configurações de uma vez
    // (ex.: Plataforma & Integrações) disparava 20+ SELECTs em série só pra
    // checar existência. Agora é 1 SELECT batelado (In(keys)) fora do loop;
    // os writes continuam 1 por chave (são N updates/inserts reais, não N+1).
    const keys = Object.keys(updates);
    const existingRows = keys.length
      ? await this.settingsRepository.find({
          where: { tenantId: scope === null ? IsNull() : scope, key: In(keys) },
        })
      : [];
    const existingByKey = new Map(existingRows.map((r) => [r.key, r]));
    for (const [key, value] of Object.entries(updates)) {
      const existing = existingByKey.get(key);
      if (existing) {
        await this.settingsRepository.update(existing.id, { value });
      } else {
        await this.settingsRepository.save(this.settingsRepository.create({ tenantId: scope, key, value }));
      }
      await this.auditLogsService.log({ tenantId: scope ?? undefined, userId, action: 'SETTINGS_ATUALIZACAO', resource: 'settings', resourceId: key });
    }
    return this.findAll(tenantId);
  }
}
