import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SiemEvent, SiemAction, SiemSeverity } from './entities/siem-event.entity';
import { EmitEventDto } from './dto/emit-event.dto';
import { contextoRls, executarComoRede } from '../common/rls/rls-context';

export interface CefEvent {
  version:    string;   // CEF:0
  deviceType: string;   // TechDriver
  eventId:    string;
  name:       string;
  severity:   number;   // 0–10
  extension:  string;   // key=value pairs
}

// Mapa de severidade para escala CEF (0–10) usada por Wazuh/Elastic/Splunk
const SEVERITY_CEF_MAP: Record<SiemSeverity, number> = {
  [SiemSeverity.LOW]:      3,
  [SiemSeverity.MEDIUM]:   5,
  [SiemSeverity.HIGH]:     8,
  [SiemSeverity.CRITICAL]: 10,
};

// Ações de alto risco → severidade mínima MEDIUM (doc/10 §Monitoramento de Segurança)
const HIGH_RISK_ACTIONS = new Set([
  SiemAction.LOGIN_FAILED,
  SiemAction.MFA_FAILED,
  SiemAction.SUSPICIOUS_ACTIVITY,
  SiemAction.TENANT_SUSPENDED,
  SiemAction.TENANT_BLOCKED,
  SiemAction.BIOMETRIC_LOGIN_FAILED,
  SiemAction.BIOMETRIC_DEVICE_MISMATCH,
]);

@Injectable()
export class SiemService {
  private readonly logger = new Logger('Siem');
  // GATE 6 (F-15) — encaminhamento para um SIEM externo imutável (Wazuh /
  // Elastic / Splunk HEC). Persistir só na própria base — mesmo banco, mesma
  // mutabilidade — não é trilha de segurança de verdade. Com SIEM_FORWARD_URL
  // configurada, cada evento é enviado no formato CEF (HTTP POST) além de
  // gravado localmente. Fail-open: uma falha de rede do forward nunca derruba
  // o fluxo de segurança que está sendo auditado.
  private readonly forwardUrl = process.env.SIEM_FORWARD_URL;
  private readonly forwardToken = process.env.SIEM_FORWARD_TOKEN;

  constructor(
    @InjectRepository(SiemEvent)
    private readonly eventRepo: Repository<SiemEvent>,
  ) {}

  // Emite evento de segurança — chamado por outros serviços (auth, payments, etc.)
  async emit(dto: EmitEventDto): Promise<SiemEvent> {
    const severity = dto.severity ?? this.resolveSeverity(dto.action);
    // RLS Fase C: evento sem tenant explícito pertence ao tenant de quem agiu
    // (mesma regra da auditoria). Sem tenant nenhum (login da Matriz, falha de
    // login sem conta, CONTADOR) é evento de REDE: gravado com elevação
    // declarada — sem isso o WITH CHECK recusaria o INSERT dentro de um request
    // de franquia/motorista e o evento de segurança se perderia em silêncio.
    const tenantId = dto.tenantId ?? contextoRls()?.tenantId ?? undefined;
    const event = this.eventRepo.create({ ...dto, tenantId: tenantId || undefined, severity });
    const saved = tenantId
      ? await this.eventRepo.save(event)
      : await executarComoRede('siem:evento-de-rede', () => this.eventRepo.save(event));
    void this.forward(saved);
    return saved;
  }

  private async forward(event: SiemEvent): Promise<void> {
    if (!this.forwardUrl) return;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        await fetch(this.forwardUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'text/plain',
            ...(this.forwardToken ? { Authorization: `Bearer ${this.forwardToken}` } : {}),
          },
          body: this.formatCefString(event),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      this.logger.warn(`Falha ao encaminhar evento SIEM para ${this.forwardUrl}: ${(err as Error).message}`);
    }
  }

  async findAll(
    tenantId?: string,
    action?: SiemAction,
    severity?: SiemSeverity,
    page = 1,
    limit = 50,
  ) {
    const qb = this.eventRepo.createQueryBuilder('e');

    if (tenantId) qb.andWhere('e.tenant_id = :tenantId', { tenantId });
    if (action)   qb.andWhere('e.action = :action', { action });
    if (severity) qb.andWhere('e.severity = :severity', { severity });

    const total = await qb.getCount();
    const data  = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // Central de Segurança (app mobile) — histórico de acessos do próprio
  // usuário logado (BR-SEC-009/010). Mesma tabela/consulta de `findAll`, só
  // que auto-escopada por userId em vez de tenantId+role admin — nunca
  // duplica o log, só expõe uma fatia dele pro dono da conta.
  async findByUser(userId: string, page = 1, limit = 20) {
    const qb = this.eventRepo.createQueryBuilder('e').where('e.user_id = :userId', { userId });

    const total = await qb.getCount();
    const data = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // "Dispositivos Conectados" (BR-SEC-006) — deriva a lista de aparelhos dos
  // eventos de biometria já registrados (únicos que carregam `deviceId` no
  // metadata hoje), 1 linha por deviceId com o evento mais recente. Não é
  // uma tabela de sessões nova: é uma leitura agregada do mesmo siem_events.
  async findDevicesByUser(userId: string) {
    const rows = await this.eventRepo
      .createQueryBuilder('e')
      .where('e.user_id = :userId', { userId })
      .andWhere('e.action IN (:...actions)', {
        actions: [SiemAction.BIOMETRIC_ENABLED, SiemAction.BIOMETRIC_LOGIN_SUCCESS],
      })
      .orderBy('e.created_at', 'DESC')
      .getMany();

    const byDevice = new Map<string, SiemEvent>();
    for (const row of rows) {
      const deviceId = (row.metadata as any)?.deviceId;
      if (!deviceId || byDevice.has(deviceId)) continue;
      byDevice.set(deviceId, row);
    }

    return Array.from(byDevice.values()).map((row) => {
      const meta = (row.metadata ?? {}) as Record<string, unknown>;
      return {
        deviceId: meta.deviceId as string,
        deviceModel: (meta.deviceModel as string) ?? null,
        platform: (meta.platform as string) ?? null,
        lastAccessAt: row.createdAt,
      };
    });
  }

  async getStats(tenantId?: string) {
    const qb = this.eventRepo.createQueryBuilder('e');
    if (tenantId) qb.where('e.tenant_id = :tenantId', { tenantId });

    const [total, critical, high, loginFailed, suspicious] = await Promise.all([
      qb.getCount(),
      qb.clone().andWhere('e.severity = :s', { s: SiemSeverity.CRITICAL }).getCount(),
      qb.clone().andWhere('e.severity = :s', { s: SiemSeverity.HIGH }).getCount(),
      qb.clone().andWhere('e.action = :a', { a: SiemAction.LOGIN_FAILED }).getCount(),
      qb.clone().andWhere('e.action = :a', { a: SiemAction.SUSPICIOUS_ACTIVITY }).getCount(),
    ]);

    return { total, critical, high, loginFailed, suspicious };
  }

  // Converte um SiemEvent para CEF — formato nativo de Wazuh, Elastic SIEM, Splunk, Sentinel
  toCef(event: SiemEvent): CefEvent {
    const cefSeverity = SEVERITY_CEF_MAP[event.severity] ?? 3;

    const ext = [
      event.userId   ? `suser=${event.userId}`     : null,
      event.tenantId ? `cs1=${event.tenantId}`      : null,
      event.ip       ? `src=${event.ip}`             : null,
      event.userAgent? `requestClientApplication=${event.userAgent}` : null,
      `rt=${event.createdAt.getTime()}`,
    ]
      .filter(Boolean)
      .join(' ');

    return {
      version:    'CEF:0',
      deviceType: 'TechDriver',
      eventId:    event.id,
      name:       event.action,
      severity:   cefSeverity,
      extension:  ext,
    };
  }

  // Serializa o evento CEF como string (padrão syslog de SIEM)
  formatCefString(event: SiemEvent): string {
    const cef = this.toCef(event);
    return `${cef.version}|${cef.deviceType}|TechDriver Backend|1.0|${cef.eventId}|${cef.name}|${cef.severity}|${cef.extension}`;
  }

  private resolveSeverity(action: SiemAction): SiemSeverity {
    if (action === SiemAction.SUSPICIOUS_ACTIVITY || action === SiemAction.TENANT_BLOCKED) {
      return SiemSeverity.HIGH;
    }
    if (HIGH_RISK_ACTIONS.has(action)) return SiemSeverity.MEDIUM;
    return SiemSeverity.LOW;
  }
}
