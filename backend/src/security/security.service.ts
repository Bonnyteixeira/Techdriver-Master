import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SecurityOccurrence, OccurrenceStatus } from './entities/security-occurrence.entity';
import { SecurityIncident, IncidentStage } from './entities/security-incident.entity';
import { SecurityRiskOverlay, RiskTarget } from './entities/security-risk-overlay.entity';
import { SecurityFraud, FraudStatus } from './entities/security-fraud.entity';
import { SecurityBlock } from './entities/security-block.entity';
import { SecurityPanicEvent, PanicStatus } from './entities/security-panic-event.entity';
import { SecurityRiskArea } from './entities/security-risk-area.entity';
import { SecurityRule } from './entities/security-rule.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const REGRA_PADRAO = (tenantId: string): Omit<SecurityRule, 'id'> => ({
  tenantId,
  exigirSelfieMotorista: true, exigirSelfiePassageiro: false, pinEmbarque: true, pinDesembarque: false,
  codigoSeguranca: false, limiteCorridasNoturnas: false, monitoramentoAutomatico: true, alertaAreaRisco: true,
  bloqueioAutomaticoFraude: false,
});

@Injectable()
export class SecurityService {
  constructor(
    @InjectRepository(SecurityOccurrence) private readonly occurrenceRepo: Repository<SecurityOccurrence>,
    @InjectRepository(SecurityIncident) private readonly incidentRepo: Repository<SecurityIncident>,
    @InjectRepository(SecurityRiskOverlay) private readonly overlayRepo: Repository<SecurityRiskOverlay>,
    @InjectRepository(SecurityFraud) private readonly fraudRepo: Repository<SecurityFraud>,
    @InjectRepository(SecurityBlock) private readonly blockRepo: Repository<SecurityBlock>,
    @InjectRepository(SecurityPanicEvent) private readonly panicRepo: Repository<SecurityPanicEvent>,
    @InjectRepository(SecurityRiskArea) private readonly riskAreaRepo: Repository<SecurityRiskArea>,
    @InjectRepository(SecurityRule) private readonly ruleRepo: Repository<SecurityRule>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(tenantId: string, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId, userId, action, resource: 'security', resourceId });
  }

  async warn(tenantId: string, userId: string | undefined, modulo: string, registroAfetado: string): Promise<void> {
    await this.audit(tenantId, userId, `SECURITY_ADVERTENCIA_${modulo}`, registroAfetado);
  }

  // ─── Central de Ocorrências ─────────────────────────────────────────────

  async listOccurrences(tenantId?: string): Promise<SecurityOccurrence[]> {
    const q = this.occurrenceRepo.createQueryBuilder('o').orderBy('o.created_at', 'DESC');
    if (tenantId) q.where('o.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createOccurrence(tenantId: string, dto: Partial<SecurityOccurrence>, userId?: string): Promise<SecurityOccurrence> {
    const count = await this.occurrenceRepo.count();
    const numero = `OC-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
    const nova = await this.occurrenceRepo.save(this.occurrenceRepo.create({ ...dto, tenantId, numero }));
    await this.audit(tenantId, userId, 'SECURITY_OCORRENCIA_CRIACAO', nova.id);
    return nova;
  }

  async updateOccurrenceStatus(id: string, status: OccurrenceStatus, scopeTenantId: string | undefined, userId?: string): Promise<SecurityOccurrence> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.occurrenceRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Ocorrência não encontrada');
    await this.occurrenceRepo.update(id, { status });
    await this.audit(atual.tenantId, userId, `SECURITY_OCORRENCIA_STATUS_${status}`, id);
    return this.occurrenceRepo.findOne({ where: { id } }) as Promise<SecurityOccurrence>;
  }

  // ─── Gestão de Incidentes ───────────────────────────────────────────────

  async listIncidents(tenantId?: string): Promise<SecurityIncident[]> {
    const q = this.incidentRepo.createQueryBuilder('i').orderBy('i.created_at', 'DESC');
    if (tenantId) q.where('i.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createIncident(tenantId: string, dto: Partial<SecurityIncident>, userId?: string): Promise<SecurityIncident> {
    const novo = await this.incidentRepo.save(this.incidentRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'SECURITY_INCIDENTE_CRIACAO', novo.id);
    return novo;
  }

  async advanceIncidentStage(id: string, etapa: IncidentStage, scopeTenantId: string | undefined, userId?: string): Promise<SecurityIncident> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.incidentRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Incidente não encontrado');
    await this.incidentRepo.update(id, { etapa });
    await this.audit(atual.tenantId, userId, `SECURITY_INCIDENTE_ETAPA_${etapa}`, id);
    return this.incidentRepo.findOne({ where: { id } }) as Promise<SecurityIncident>;
  }

  // ─── Monitoramento de Risco (overlay) ───────────────────────────────────

  async listRiskOverlay(alvoTipo: RiskTarget, tenantId?: string): Promise<SecurityRiskOverlay[]> {
    const q = this.overlayRepo.createQueryBuilder('r').where('r.alvo_tipo = :alvoTipo', { alvoTipo });
    if (tenantId) q.andWhere('r.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async setMonitorando(alvoTipo: RiskTarget, alvoId: string, tenantId: string, monitorando: boolean, userId?: string): Promise<SecurityRiskOverlay> {
    const existente = await this.overlayRepo.findOne({ where: { alvoTipo, alvoId, tenantId } });
    const registro = existente
      ? await this.overlayRepo.save({ ...existente, monitorando })
      : await this.overlayRepo.save(this.overlayRepo.create({ tenantId, alvoTipo, alvoId, monitorando, observacoes: '' }));
    await this.audit(tenantId, userId, monitorando ? `SECURITY_MONITORAMENTO_INICIO_${alvoTipo}` : `SECURITY_MONITORAMENTO_FIM_${alvoTipo}`, alvoId);
    return registro;
  }

  // ─── Central de Fraudes ─────────────────────────────────────────────────

  async listFrauds(tenantId?: string): Promise<SecurityFraud[]> {
    const q = this.fraudRepo.createQueryBuilder('f').orderBy('f.created_at', 'DESC');
    if (tenantId) q.where('f.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createFraud(tenantId: string, dto: Partial<SecurityFraud>, userId?: string): Promise<SecurityFraud> {
    const nova = await this.fraudRepo.save(this.fraudRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'SECURITY_FRAUDE_CRIACAO', nova.id);
    return nova;
  }

  async updateFraudStatus(id: string, status: FraudStatus, scopeTenantId: string | undefined, userId?: string): Promise<SecurityFraud> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.fraudRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Fraude não encontrada');
    await this.fraudRepo.update(id, { status });
    await this.audit(atual.tenantId, userId, `SECURITY_FRAUDE_STATUS_${status}`, id);
    return this.fraudRepo.findOne({ where: { id } }) as Promise<SecurityFraud>;
  }

  // ─── Bloqueios ───────────────────────────────────────────────────────────

  async listBlocks(tenantId?: string): Promise<SecurityBlock[]> {
    const q = this.blockRepo.createQueryBuilder('b').orderBy('b.criado_em', 'DESC');
    if (tenantId) q.where('b.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createBlock(tenantId: string, dto: Partial<SecurityBlock>, userId?: string): Promise<SecurityBlock> {
    const novo = await this.blockRepo.save(this.blockRepo.create({ ...dto, tenantId, ativo: true, encerradoEm: null }));
    await this.audit(tenantId, userId, `SECURITY_BLOQUEIO_${novo.motivo}`, novo.id);
    return novo;
  }

  async unblock(id: string, scopeTenantId: string | undefined, userId?: string): Promise<SecurityBlock> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.blockRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Bloqueio não encontrado');
    await this.blockRepo.update(id, { ativo: false, encerradoEm: new Date() });
    await this.audit(atual.tenantId, userId, 'SECURITY_DESBLOQUEIO', id);
    return this.blockRepo.findOne({ where: { id } }) as Promise<SecurityBlock>;
  }

  // ─── Botões de Pânico ────────────────────────────────────────────────────

  async listPanicEvents(tenantId?: string): Promise<SecurityPanicEvent[]> {
    const q = this.panicRepo.createQueryBuilder('p').orderBy('p.data_hora', 'DESC');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async triggerPanic(tenantId: string, dto: Partial<SecurityPanicEvent>): Promise<SecurityPanicEvent> {
    const novo = await this.panicRepo.save(this.panicRepo.create({ ...dto, tenantId, status: PanicStatus.ATIVO, reconhecidoPor: null, reconhecidoEm: null }));
    await this.audit(tenantId, dto.motoristaId, 'SECURITY_PANICO_ACIONADO', novo.id);
    return novo;
  }

  async acknowledgePanic(id: string, scopeTenantId: string | undefined, userId?: string): Promise<SecurityPanicEvent> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.panicRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Evento de pânico não encontrado');
    await this.panicRepo.update(id, { status: PanicStatus.RECONHECIDO, reconhecidoPor: userId ?? null, reconhecidoEm: new Date() });
    await this.audit(atual.tenantId, userId, 'SECURITY_PANICO_RECONHECIDO', id);
    return this.panicRepo.findOne({ where: { id } }) as Promise<SecurityPanicEvent>;
  }

  async closePanic(id: string, scopeTenantId: string | undefined, userId?: string): Promise<SecurityPanicEvent> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.panicRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Evento de pânico não encontrado');
    await this.panicRepo.update(id, { status: PanicStatus.ENCERRADO });
    await this.audit(atual.tenantId, userId, 'SECURITY_PANICO_ENCERRADO', id);
    return this.panicRepo.findOne({ where: { id } }) as Promise<SecurityPanicEvent>;
  }

  // ─── Áreas de Risco ─────────────────────────────────────────────────────

  async listRiskAreas(tenantId?: string): Promise<SecurityRiskArea[]> {
    const q = this.riskAreaRepo.createQueryBuilder('a').orderBy('a.created_at', 'DESC');
    if (tenantId) q.where('a.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createRiskArea(tenantId: string, dto: Partial<SecurityRiskArea>, userId?: string): Promise<SecurityRiskArea> {
    const nova = await this.riskAreaRepo.save(this.riskAreaRepo.create({ ...dto, tenantId, ativo: true }));
    await this.audit(tenantId, userId, 'SECURITY_AREA_RISCO_CRIACAO', nova.id);
    return nova;
  }

  async updateRiskArea(id: string, dto: Partial<SecurityRiskArea>, scopeTenantId: string | undefined, userId?: string): Promise<SecurityRiskArea> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.riskAreaRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Área de risco não encontrada');
    await this.riskAreaRepo.update(id, dto);
    await this.audit(atual.tenantId, userId, 'SECURITY_AREA_RISCO_EDICAO', id);
    return this.riskAreaRepo.findOne({ where: { id } }) as Promise<SecurityRiskArea>;
  }

  async removeRiskArea(id: string, scopeTenantId: string | undefined, userId?: string): Promise<void> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.riskAreaRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Área de risco não encontrada');
    await this.riskAreaRepo.delete(id);
    await this.audit(atual.tenantId, userId, 'SECURITY_AREA_RISCO_EXCLUSAO', id);
  }

  // ─── Regras de Segurança ────────────────────────────────────────────────

  async getRules(tenantId: string): Promise<Omit<SecurityRule, 'id'>> {
    const existente = await this.ruleRepo.findOne({ where: { tenantId } });
    return existente ?? REGRA_PADRAO(tenantId);
  }

  async updateRules(tenantId: string, dto: Omit<SecurityRule, 'id' | 'tenantId'>, userId?: string): Promise<Omit<SecurityRule, 'id'>> {
    const existente = await this.ruleRepo.findOne({ where: { tenantId } });
    if (existente) await this.ruleRepo.update(existente.id, dto);
    else await this.ruleRepo.save(this.ruleRepo.create({ ...dto, tenantId }));
    await this.audit(tenantId, userId, 'SECURITY_REGRAS_EDICAO', tenantId);
    return this.getRules(tenantId);
  }
}
