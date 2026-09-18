import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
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
import { DriverEmergencyContact } from './entities/driver-emergency-contact.entity';
import { PassengerEmergencyContact } from './entities/passenger-emergency-contact.entity';
import { SecurityTip } from './entities/security-tip.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EventsGateway } from '../events/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';

const REGRA_PADRAO = (tenantId: string): Omit<SecurityRule, 'id'> => ({
  tenantId,
  exigirSelfieMotorista: true, exigirSelfiePassageiro: false, pinEmbarque: true, pinDesembarque: false,
  codigoSeguranca: false, limiteCorridasNoturnas: false, monitoramentoAutomatico: true, alertaAreaRisco: true,
  bloqueioAutomaticoFraude: false,
  sosTelefoneCentral: null, sosWhatsappCentral: null, sosMaxContatosEmergencia: 5,
});

// Estados em que uma corrida do motorista conta como "ativa" pra fins de
// vínculo automático ao SOS/ocorrência (BR-SOS-013) — mesmo conjunto usado
// pela tela Botões de Pânico do Painel Master (ATIVAS em pages/panico).
const CORRIDA_STATUS_ATIVOS = [
  CorridaStatus.MOTORISTA_ACEITO, CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU, CorridaStatus.EM_ANDAMENTO,
];

@Injectable()
export class SecurityService {
  private readonly logger = new Logger(SecurityService.name);

  constructor(
    @InjectRepository(SecurityOccurrence) private readonly occurrenceRepo: Repository<SecurityOccurrence>,
    @InjectRepository(SecurityIncident) private readonly incidentRepo: Repository<SecurityIncident>,
    @InjectRepository(SecurityRiskOverlay) private readonly overlayRepo: Repository<SecurityRiskOverlay>,
    @InjectRepository(SecurityFraud) private readonly fraudRepo: Repository<SecurityFraud>,
    @InjectRepository(SecurityBlock) private readonly blockRepo: Repository<SecurityBlock>,
    @InjectRepository(SecurityPanicEvent) private readonly panicRepo: Repository<SecurityPanicEvent>,
    @InjectRepository(SecurityRiskArea) private readonly riskAreaRepo: Repository<SecurityRiskArea>,
    @InjectRepository(SecurityRule) private readonly ruleRepo: Repository<SecurityRule>,
    @InjectRepository(DriverEmergencyContact) private readonly contactRepo: Repository<DriverEmergencyContact>,
    @InjectRepository(PassengerEmergencyContact) private readonly passengerContactRepo: Repository<PassengerEmergencyContact>,
    @InjectRepository(SecurityTip) private readonly tipRepo: Repository<SecurityTip>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro) private readonly passageiroRepo: Repository<Passageiro>,
    @InjectRepository(Corrida) private readonly corridaRepo: Repository<Corrida>,
    private readonly auditLogsService: AuditLogsService,
    private readonly eventsGateway: EventsGateway,
    private readonly notificationsService: NotificationsService,
    private readonly usersService: UsersService,
  ) {}

  private audit(tenantId: string, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId, userId, action, resource: 'security', resourceId });
  }

  // GATE SECURITY 1.0 (achado crítico — Mass Assignment): todo create*/update*
  // abaixo recebia `@Body() dto: any` no controller (sem classe DTO, então o
  // ValidationPipe global whitelist/forbidNonWhitelisted não tem o que
  // validar) e fazia `repo.create({ ...dto, tenantId })` / `repo.update(id,
  // dto)` direto. Um payload com `id` igual ao de um registro já existente
  // (de QUALQUER tenant) fazia `repo.save()` tratar como UPDATE daquele
  // registro (comportamento upsert do TypeORM quando a PK já existe) — ou
  // seja, um TENANT_ADMIN podia sequestrar/sobrescrever a ocorrência,
  // fraude, bloqueio, pânico ou área de risco de OUTRA franquia só
  // acertando o UUID. Campos como `tenantId`/`createdAt`/`status`/`ativo`
  // também eram graváveis livremente em `.update()`. Removidos aqui antes de
  // qualquer merge — a única forma seria adivinhar um UUID v4 alheio, mas a
  // falha de design (confiar em `id`/`tenantId` vindos do cliente) é real e
  // comprovável com um id emprestado do próprio tenant do atacante também
  // (sobrescreve um registro PRÓPRIO já existente sob um "create").
  private static readonly PROTECTED_KEYS = ['id', 'tenantId', 'createdAt', 'created_at', 'criadoEm', 'criado_em', 'updatedAt', 'updated_at'];
  private sanitizeDto<T extends Record<string, unknown>>(dto: T | null | undefined): Partial<T> {
    const safe: Record<string, unknown> = { ...(dto ?? {}) };
    for (const key of SecurityService.PROTECTED_KEYS) delete safe[key];
    return safe as Partial<T>;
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

  // GATE SECURITY 1.0: numeração trocada de `COUNT(*)` global (racy sob
  // concorrência — dois POSTs simultâneos liam a mesma contagem e geravam o
  // MESMO `numero`, e contava ocorrências de TODAS as franquias, não só a
  // do tenant) para uma sequência por-tenant/por-ano sob advisory lock, mesmo
  // padrão já usado em Corporativo (Gate 8) e Marketplace (Gate 9). A 1ª
  // versão desta correção travava só a LEITURA (COUNT) numa transação curta
  // e fazia o INSERT depois, já fora do lock — provado ao vivo que ainda
  // colidia (15 criações concorrentes geraram só 8 números distintos): o
  // lock tem que envolver leitura E escrita na MESMA transação, senão a
  // segunda requisição lê a contagem antes da primeira commitar seu insert.
  async createOccurrence(tenantId: string, dto: Partial<SecurityOccurrence>, userId?: string): Promise<SecurityOccurrence> {
    const ano = new Date().getFullYear();
    const safe = this.sanitizeDto(dto);
    const nova = await this.occurrenceRepo.manager.transaction(async (trx) => {
      await trx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`security_occurrences:${tenantId}:${ano}`]);
      const [{ total }] = await trx.query(
        `SELECT COUNT(*)::int AS total FROM security_occurrences WHERE tenant_id = $1 AND EXTRACT(YEAR FROM created_at) = $2`,
        [tenantId, ano],
      );
      const numero = `OC-${ano}-${String(Number(total) + 1).padStart(5, '0')}`;
      return trx.save(trx.create(SecurityOccurrence, { ...safe, tenantId, numero }));
    });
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
    const novo = await this.incidentRepo.save(this.incidentRepo.create({ ...this.sanitizeDto(dto), tenantId }));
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
    const nova = await this.fraudRepo.save(this.fraudRepo.create({ ...this.sanitizeDto(dto), tenantId }));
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

  // GATE SECURITY 1.0 (achado — FASE 5 "responsável obrigatório"): `criadoPor`
  // vinha do corpo da requisição (o front mandava `user?.name` do próprio
  // AuthContext do navegador) — qualquer chamada direta à API podia atribuir
  // o bloqueio a um nome arbitrário, quebrando a rastreabilidade de quem
  // bloqueou. Resolvido sempre a partir do usuário autenticado (JWT), nunca
  // do payload.
  async createBlock(tenantId: string, dto: Partial<SecurityBlock>, userId?: string): Promise<SecurityBlock> {
    const criadoPor = userId ? (await this.usersService.findOne(userId).catch(() => null))?.name ?? userId : 'Sistema';
    const novo = await this.blockRepo.save(this.blockRepo.create({ ...this.sanitizeDto(dto), tenantId, ativo: true, encerradoEm: null, criadoPor }));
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
    const novo = await this.panicRepo.save(this.panicRepo.create({ ...this.sanitizeDto(dto), tenantId, status: PanicStatus.ATIVO, reconhecidoPor: null, reconhecidoEm: null }));
    await this.audit(tenantId, dto.motoristaId, 'SECURITY_PANICO_ACIONADO', novo.id);
    // BR-SOS-003: chega em tempo real na Central Operacional — todo admin
    // conectado na sala do tenant recebe na hora, sem precisar dar refresh.
    this.eventsGateway.broadcastToTenant(tenantId, 'sos.triggered', novo);
    return novo;
  }

  async acknowledgePanic(id: string, scopeTenantId: string | undefined, userId?: string): Promise<SecurityPanicEvent> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.panicRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Evento de pânico não encontrado');
    await this.panicRepo.update(id, { status: PanicStatus.RECONHECIDO, reconhecidoPor: userId ?? null, reconhecidoEm: new Date() });
    await this.audit(atual.tenantId, userId, 'SECURITY_PANICO_RECONHECIDO', id);
    this.eventsGateway.broadcastToTenant(atual.tenantId, 'sos.updated', { ...atual, status: PanicStatus.RECONHECIDO });
    await this.notifyPanicActorStatus(atual, 'Central notificada', 'Um operador foi designado para o seu chamado de emergência.');
    return this.panicRepo.findOne({ where: { id } }) as Promise<SecurityPanicEvent>;
  }

  async closePanic(id: string, scopeTenantId: string | undefined, userId?: string): Promise<SecurityPanicEvent> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.panicRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Evento de pânico não encontrado');
    await this.panicRepo.update(id, { status: PanicStatus.ENCERRADO });
    await this.audit(atual.tenantId, userId, 'SECURITY_PANICO_ENCERRADO', id);
    this.eventsGateway.broadcastToTenant(atual.tenantId, 'sos.updated', { ...atual, status: PanicStatus.ENCERRADO });
    await this.notifyPanicActorStatus(atual, 'Emergência finalizada', 'Seu chamado de emergência foi encerrado pela Central.');
    return this.panicRepo.findOne({ where: { id } }) as Promise<SecurityPanicEvent>;
  }

  // Evento de pânico agora pode ter sido acionado por motorista OU passageiro
  // (ver migration AddPassageiroToSecurityPanicEvents1700000096000) — nunca os
  // dois, então só um dos dois branches roda.
  //
  // GATE SECURITY 1.0 (achado — resiliência/FASE 13): esta chamada é sempre
  // feita DEPOIS de `panicRepo.update()` + auditoria já terem sido gravados —
  // ou seja, reconhecer/encerrar uma emergência real já aconteceu. Uma falha
  // aqui (FCM fora do ar, credencial de push mal configurada) nunca pode virar
  // 500 pro operador que está tentando atender/fechar uma emergência: o
  // try/catch garante que o pior caso é a vítima não receber o push de status,
  // não a Central ficar impedida de reconhecer/encerrar o chamado.
  private async notifyPanicActorStatus(evento: SecurityPanicEvent, title: string, body: string): Promise<void> {
    try {
      if (evento.motoristaId) {
        const motorista = await this.motoristaRepo.findOne({ where: { id: evento.motoristaId } });
        if (motorista?.userId) {
          await this.notificationsService.sendPush(motorista.userId, evento.tenantId, title, body, motorista.fcmToken ?? undefined, { type: 'SOS' });
        }
        return;
      }
      if (evento.passageiroId) {
        const passageiro = await this.passageiroRepo.findOne({ where: { id: evento.passageiroId } });
        if (passageiro?.userId) {
          await this.notificationsService.sendPush(passageiro.userId, evento.tenantId, title, body, passageiro.fcmToken ?? undefined, { type: 'SOS' });
        }
      }
    } catch (err) {
      this.logger.error(`Falha ao notificar status do SOS ${evento.id} (não bloqueia o reconhecer/encerrar): ${(err as Error).message}`);
    }
  }

  /* ═══════════════════════ Central SOS — App Motorista ═══════════════════ */

  // Nunca confia em motoristaId/tenantId vindos do corpo da requisição — só o
  // JWT decide quem é o motorista (mesmo raciocínio de help-articles
  // resolveMotorista/driver-payment-methods). Evita um motorista acionar SOS
  // "em nome" de outro.
  private async resolveMotorista(userId: string): Promise<Motorista> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    return motorista;
  }

  private async findCorridaAtivaId(motoristaId: string, tenantId: string): Promise<string | null> {
    const corrida = await this.corridaRepo.createQueryBuilder('c')
      .where('c.motorista_id = :motoristaId', { motoristaId })
      .andWhere('c.tenant_id = :tenantId', { tenantId })
      .andWhere('c.status IN (:...status)', { status: CORRIDA_STATUS_ATIVOS })
      .orderBy('c.updated_at', 'DESC')
      .getOne();
    return corrida?.id ?? null;
  }

  // BR-SOS-001/002/003/004/013: protocolo único (id da linha), localização
  // obrigatória, tempo real pra Central, corrida ativa vinculada automático.
  async triggerPanicSelf(userId: string, lat: number, lng: number, observacoes?: string): Promise<SecurityPanicEvent> {
    const motorista = await this.resolveMotorista(userId);
    const corridaId = await this.findCorridaAtivaId(motorista.id, motorista.tenantId);
    const evento = await this.triggerPanic(motorista.tenantId, {
      motoristaId: motorista.id,
      motoristaNome: motorista.name,
      corridaId,
      lat,
      lng,
      dataHora: new Date(),
      observacoes: observacoes ?? null,
    } as Partial<SecurityPanicEvent>);
    await this.notificationsService.create(userId, motorista.tenantId, 'SOS acionado', 'Sua emergência foi enviada para a Central Operacional. Aguarde contato.', undefined, evento.id, 'sos_panic', 'TechDriver Segurança');
    return evento;
  }

  // BR-SOS-012: localização contínua enquanto o evento está ativo — o app
  // chama isso em loop curto; encerra sozinho (não falha) se o evento não
  // estiver mais ATIVO, pra não exigir round-trip extra do cliente perguntando.
  async updatePanicLocation(userId: string, panicId: string, lat: number, lng: number): Promise<{ status: PanicStatus }> {
    const motorista = await this.resolveMotorista(userId);
    const evento = await this.panicRepo.findOne({ where: { id: panicId, motoristaId: motorista.id } });
    if (!evento) throw new NotFoundException('Evento SOS não encontrado');
    if (evento.status === PanicStatus.ATIVO) {
      await this.panicRepo.update(panicId, { lat, lng });
      this.eventsGateway.broadcastToTenant(motorista.tenantId, 'sos.location', { id: panicId, motoristaId: motorista.id, lat, lng });
    }
    return { status: evento.status };
  }

  async myActivePanic(userId: string): Promise<SecurityPanicEvent | null> {
    const motorista = await this.resolveMotorista(userId);
    return this.panicRepo.findOne({ where: { motoristaId: motorista.id, status: PanicStatus.ATIVO } })
      ?? this.panicRepo.findOne({ where: { motoristaId: motorista.id, status: PanicStatus.RECONHECIDO } });
  }

  async myPanicHistory(userId: string): Promise<SecurityPanicEvent[]> {
    const motorista = await this.resolveMotorista(userId);
    return this.panicRepo.find({ where: { motoristaId: motorista.id }, order: { dataHora: 'DESC' } });
  }

  // ─── Ocorrências — self-service do motorista ───────────────────────────

  async createOccurrenceSelf(userId: string, dto: {
    tipo: SecurityOccurrence['tipo']; descricao: string; lat?: number; lng?: number;
    anexos?: Partial<SecurityOccurrence['anexos']>;
  }): Promise<SecurityOccurrence> {
    const motorista = await this.resolveMotorista(userId);
    const corridaId = await this.findCorridaAtivaId(motorista.id, motorista.tenantId);
    const corrida = corridaId ? await this.corridaRepo.findOne({ where: { id: corridaId } }) : null;
    const agora = new Date();
    const nova = await this.createOccurrence(motorista.tenantId, {
      tipo: dto.tipo,
      data: agora.toISOString().slice(0, 10),
      hora: agora.toTimeString().slice(0, 5),
      motoristaId: motorista.id,
      corridaId,
      passageiroId: corrida?.passageiroId ?? null,
      lat: dto.lat ?? null,
      lng: dto.lng ?? null,
      descricao: dto.descricao,
      anexos: { fotos: [], audios: [], documentos: [], videos: [], boletimOcorrencia: null, ...dto.anexos },
    }, userId);
    return nova;
  }

  async listMyOccurrences(userId: string): Promise<SecurityOccurrence[]> {
    const motorista = await this.resolveMotorista(userId);
    return this.occurrenceRepo.find({ where: { motoristaId: motorista.id }, order: { createdAt: 'DESC' } });
  }

  // ─── Contatos de Emergência (BR-SOS-006/007) ───────────────────────────

  async listContacts(userId: string): Promise<DriverEmergencyContact[]> {
    const motorista = await this.resolveMotorista(userId);
    return this.contactRepo.find({ where: { motoristaId: motorista.id }, order: { createdAt: 'ASC' } });
  }

  async createContact(userId: string, dto: { nome: string; parentesco: string; telefone: string }): Promise<DriverEmergencyContact> {
    const motorista = await this.resolveMotorista(userId);
    const regras = await this.getRules(motorista.tenantId);
    const atuais = await this.contactRepo.count({ where: { motoristaId: motorista.id } });
    if (atuais >= regras.sosMaxContatosEmergencia) {
      throw new BadRequestException(`Limite de ${regras.sosMaxContatosEmergencia} contato(s) de emergência atingido.`);
    }
    return this.contactRepo.save(this.contactRepo.create({ ...dto, motoristaId: motorista.id }));
  }

  async updateContact(userId: string, id: string, dto: Partial<{ nome: string; parentesco: string; telefone: string }>): Promise<DriverEmergencyContact> {
    const motorista = await this.resolveMotorista(userId);
    const atual = await this.contactRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Contato não encontrado');
    if (atual.motoristaId !== motorista.id) throw new ForbiddenException('Acesso negado a contato de outro motorista');
    await this.contactRepo.update(id, dto);
    return this.contactRepo.findOne({ where: { id } }) as Promise<DriverEmergencyContact>;
  }

  async removeContact(userId: string, id: string): Promise<void> {
    const motorista = await this.resolveMotorista(userId);
    const atual = await this.contactRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Contato não encontrado');
    if (atual.motoristaId !== motorista.id) throw new ForbiddenException('Acesso negado a contato de outro motorista');
    await this.contactRepo.delete(id);
  }

  // ─── Config SOS visível ao motorista (subconjunto público de SecurityRule) ─

  async getSosConfigForDriver(userId: string): Promise<{ telefoneCentral: string | null; whatsappCentral: string | null; maxContatosEmergencia: number }> {
    const motorista = await this.resolveMotorista(userId);
    const regras = await this.getRules(motorista.tenantId);
    return { telefoneCentral: regras.sosTelefoneCentral, whatsappCentral: regras.sosWhatsappCentral, maxContatosEmergencia: regras.sosMaxContatosEmergencia };
  }

  // ─── Central de Segurança educativa (BR-SOS-009) ───────────────────────

  async listTipsAdmin(tenantId?: string): Promise<SecurityTip[]> {
    const q = this.tipRepo.createQueryBuilder('t').orderBy('t.ordem', 'ASC');
    if (tenantId) q.where('t.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createTip(tenantId: string | null, dto: Partial<SecurityTip>): Promise<SecurityTip> {
    return this.tipRepo.save(this.tipRepo.create({ ...this.sanitizeDto(dto), tenantId }));
  }

  async updateTip(id: string, dto: Partial<SecurityTip>, scopeTenantId: string | undefined): Promise<SecurityTip> {
    const atual = await this.tipRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Conteúdo não encontrado');
    if (scopeTenantId !== undefined && (atual.tenantId ?? null) !== (scopeTenantId ?? null)) throw new ForbiddenException('Acesso negado a recurso de outro tenant');
    await this.tipRepo.update(id, this.sanitizeDto(dto));
    return this.tipRepo.findOne({ where: { id } }) as Promise<SecurityTip>;
  }

  async removeTip(id: string, scopeTenantId: string | undefined): Promise<void> {
    const atual = await this.tipRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Conteúdo não encontrado');
    if (scopeTenantId !== undefined && (atual.tenantId ?? null) !== (scopeTenantId ?? null)) throw new ForbiddenException('Acesso negado a recurso de outro tenant');
    await this.tipRepo.delete(id);
  }

  async listTipsForDriver(userId: string): Promise<SecurityTip[]> {
    const motorista = await this.resolveMotorista(userId);
    return this.tipRepo.createQueryBuilder('t')
      .where('(t.tenant_id IS NULL OR t.tenant_id = :tenantId)', { tenantId: motorista.tenantId })
      .andWhere('t.ativo = true')
      .orderBy('t.ordem', 'ASC')
      .getMany();
  }

  /* ═══════════════════════ Central SOS — App Passageiro ══════════════════ */
  // Mesmas regras de negócio de cima (BR-SOS-001/002/003/004/012/013) — a
  // Central SOS agora é reaproveitada 1:1 pelo app passageiro
  // (mobile/src/modules/shared/sos). Nunca confia em passageiroId/tenantId
  // vindos do corpo da requisição, mesmo raciocínio de resolveMotorista acima.

  private async resolvePassageiro(userId: string): Promise<Passageiro> {
    const passageiro = await this.passageiroRepo.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado');
    return passageiro;
  }

  private async findCorridaAtivaIdPassageiro(passageiroId: string, tenantId: string): Promise<string | null> {
    const corrida = await this.corridaRepo.createQueryBuilder('c')
      .where('c.passageiro_id = :passageiroId', { passageiroId })
      .andWhere('c.tenant_id = :tenantId', { tenantId })
      .andWhere('c.status IN (:...status)', { status: CORRIDA_STATUS_ATIVOS })
      .orderBy('c.updated_at', 'DESC')
      .getOne();
    return corrida?.id ?? null;
  }

  async triggerPanicSelfPassenger(userId: string, lat: number, lng: number, observacoes?: string): Promise<SecurityPanicEvent> {
    const passageiro = await this.resolvePassageiro(userId);
    const corridaId = await this.findCorridaAtivaIdPassageiro(passageiro.id, passageiro.tenantId);
    const evento = await this.triggerPanic(passageiro.tenantId, {
      passageiroId: passageiro.id,
      passageiroNome: passageiro.name,
      corridaId,
      lat,
      lng,
      dataHora: new Date(),
      observacoes: observacoes ?? null,
    } as Partial<SecurityPanicEvent>);
    await this.notificationsService.create(userId, passageiro.tenantId, 'SOS acionado', 'Sua emergência foi enviada para a Central Operacional. Aguarde contato.', undefined, evento.id, 'sos_panic', 'TechDriver Segurança');
    return evento;
  }

  async updatePanicLocationPassenger(userId: string, panicId: string, lat: number, lng: number): Promise<{ status: PanicStatus }> {
    const passageiro = await this.resolvePassageiro(userId);
    const evento = await this.panicRepo.findOne({ where: { id: panicId, passageiroId: passageiro.id } });
    if (!evento) throw new NotFoundException('Evento SOS não encontrado');
    if (evento.status === PanicStatus.ATIVO) {
      await this.panicRepo.update(panicId, { lat, lng });
      this.eventsGateway.broadcastToTenant(passageiro.tenantId, 'sos.location', { id: panicId, passageiroId: passageiro.id, lat, lng });
    }
    return { status: evento.status };
  }

  async myActivePanicPassenger(userId: string): Promise<SecurityPanicEvent | null> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.panicRepo.findOne({ where: { passageiroId: passageiro.id, status: PanicStatus.ATIVO } })
      ?? this.panicRepo.findOne({ where: { passageiroId: passageiro.id, status: PanicStatus.RECONHECIDO } });
  }

  async myPanicHistoryPassenger(userId: string): Promise<SecurityPanicEvent[]> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.panicRepo.find({ where: { passageiroId: passageiro.id }, order: { dataHora: 'DESC' } });
  }

  async createOccurrenceSelfPassenger(userId: string, dto: {
    tipo: SecurityOccurrence['tipo']; descricao: string; lat?: number; lng?: number;
    anexos?: Partial<SecurityOccurrence['anexos']>;
  }): Promise<SecurityOccurrence> {
    const passageiro = await this.resolvePassageiro(userId);
    const corridaId = await this.findCorridaAtivaIdPassageiro(passageiro.id, passageiro.tenantId);
    const corrida = corridaId ? await this.corridaRepo.findOne({ where: { id: corridaId } }) : null;
    const agora = new Date();
    return this.createOccurrence(passageiro.tenantId, {
      tipo: dto.tipo,
      data: agora.toISOString().slice(0, 10),
      hora: agora.toTimeString().slice(0, 5),
      passageiroId: passageiro.id,
      corridaId,
      motoristaId: corrida?.motoristaId ?? null,
      lat: dto.lat ?? null,
      lng: dto.lng ?? null,
      descricao: dto.descricao,
      anexos: { fotos: [], audios: [], documentos: [], videos: [], boletimOcorrencia: null, ...dto.anexos },
    }, userId);
  }

  async listMyOccurrencesPassenger(userId: string): Promise<SecurityOccurrence[]> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.occurrenceRepo.find({ where: { passageiroId: passageiro.id }, order: { createdAt: 'DESC' } });
  }

  async listContactsPassenger(userId: string): Promise<PassengerEmergencyContact[]> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.passengerContactRepo.find({ where: { passageiroId: passageiro.id }, order: { createdAt: 'ASC' } });
  }

  async createContactPassenger(userId: string, dto: { nome: string; parentesco: string; telefone: string }): Promise<PassengerEmergencyContact> {
    const passageiro = await this.resolvePassageiro(userId);
    const regras = await this.getRules(passageiro.tenantId);
    const atuais = await this.passengerContactRepo.count({ where: { passageiroId: passageiro.id } });
    if (atuais >= regras.sosMaxContatosEmergencia) {
      throw new BadRequestException(`Limite de ${regras.sosMaxContatosEmergencia} contato(s) de emergência atingido.`);
    }
    return this.passengerContactRepo.save(this.passengerContactRepo.create({ ...dto, passageiroId: passageiro.id }));
  }

  async updateContactPassenger(userId: string, id: string, dto: Partial<{ nome: string; parentesco: string; telefone: string }>): Promise<PassengerEmergencyContact> {
    const passageiro = await this.resolvePassageiro(userId);
    const atual = await this.passengerContactRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Contato não encontrado');
    if (atual.passageiroId !== passageiro.id) throw new ForbiddenException('Acesso negado a contato de outro passageiro');
    await this.passengerContactRepo.update(id, dto);
    return this.passengerContactRepo.findOne({ where: { id } }) as Promise<PassengerEmergencyContact>;
  }

  async removeContactPassenger(userId: string, id: string): Promise<void> {
    const passageiro = await this.resolvePassageiro(userId);
    const atual = await this.passengerContactRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Contato não encontrado');
    if (atual.passageiroId !== passageiro.id) throw new ForbiddenException('Acesso negado a contato de outro passageiro');
    await this.passengerContactRepo.delete(id);
  }

  async getSosConfigForPassenger(userId: string): Promise<{ telefoneCentral: string | null; whatsappCentral: string | null; maxContatosEmergencia: number }> {
    const passageiro = await this.resolvePassageiro(userId);
    const regras = await this.getRules(passageiro.tenantId);
    return { telefoneCentral: regras.sosTelefoneCentral, whatsappCentral: regras.sosWhatsappCentral, maxContatosEmergencia: regras.sosMaxContatosEmergencia };
  }

  async listTipsForPassenger(userId: string): Promise<SecurityTip[]> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.tipRepo.createQueryBuilder('t')
      .where('(t.tenant_id IS NULL OR t.tenant_id = :tenantId)', { tenantId: passageiro.tenantId })
      .andWhere('t.ativo = true')
      .orderBy('t.ordem', 'ASC')
      .getMany();
  }

  // ─── Áreas de Risco ─────────────────────────────────────────────────────

  async listRiskAreas(tenantId?: string): Promise<SecurityRiskArea[]> {
    const q = this.riskAreaRepo.createQueryBuilder('a').orderBy('a.created_at', 'DESC');
    if (tenantId) q.where('a.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createRiskArea(tenantId: string, dto: Partial<SecurityRiskArea>, userId?: string): Promise<SecurityRiskArea> {
    const nova = await this.riskAreaRepo.save(this.riskAreaRepo.create({ ...this.sanitizeDto(dto), tenantId, ativo: true }));
    await this.audit(tenantId, userId, 'SECURITY_AREA_RISCO_CRIACAO', nova.id);
    return nova;
  }

  async updateRiskArea(id: string, dto: Partial<SecurityRiskArea>, scopeTenantId: string | undefined, userId?: string): Promise<SecurityRiskArea> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const atual = await this.riskAreaRepo.findOne({ where: where as any });
    if (!atual) throw new NotFoundException('Área de risco não encontrada');
    // GATE SECURITY 1.0: `.update(id, dto)` gravava QUALQUER coluna presente
    // no corpo, inclusive `tenant_id` — um TENANT_ADMIN podia "mover" uma
    // área de risco própria para outro tenant (ou uma global para o seu).
    // sanitizeDto tira id/tenantId/timestamps antes do update.
    await this.riskAreaRepo.update(id, this.sanitizeDto(dto));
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
    // GATE SECURITY 1.0: `Omit<SecurityRule, 'id' | 'tenantId'>` só existe em
    // tempo de compilação — o controller passa `@Body() dto: any`, então em
    // runtime nada impedia um `tenantId` no payload de ser gravado por
    // `.update()`/`.create()` e reatribuir a regra a outro tenant.
    const safe = this.sanitizeDto(dto as Record<string, unknown>);
    const existente = await this.ruleRepo.findOne({ where: { tenantId } });
    if (existente) await this.ruleRepo.update(existente.id, safe);
    else await this.ruleRepo.save(this.ruleRepo.create({ ...safe, tenantId }));
    await this.audit(tenantId, userId, 'SECURITY_REGRAS_EDICAO', tenantId);
    return this.getRules(tenantId);
  }
}
