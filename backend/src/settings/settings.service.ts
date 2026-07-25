import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Setting } from './entities/setting.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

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

  async upsertMany(tenantId: string | null | undefined, updates: Record<string, string>, userId?: string): Promise<Record<string, string>> {
    const scope = tenantId ?? null;
    for (const [key, value] of Object.entries(updates)) {
      const existing = await this.settingsRepository.findOne({
        where: { tenantId: scope === null ? IsNull() : scope, key },
      });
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
