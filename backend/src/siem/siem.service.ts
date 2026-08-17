import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SiemEvent, SiemAction, SiemSeverity } from './entities/siem-event.entity';
import { EmitEventDto } from './dto/emit-event.dto';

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
  constructor(
    @InjectRepository(SiemEvent)
    private readonly eventRepo: Repository<SiemEvent>,
  ) {}

  // Emite evento de segurança — chamado por outros serviços (auth, payments, etc.)
  async emit(dto: EmitEventDto): Promise<SiemEvent> {
    const severity = dto.severity ?? this.resolveSeverity(dto.action);
    const event = this.eventRepo.create({ ...dto, severity });
    return this.eventRepo.save(event);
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
