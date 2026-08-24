import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportTicket, TicketStatus, TicketPriority, TicketCategory, TicketTipo, IncidentStage, RelacionadoTipo } from './entities/support-ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { ComplaintCategory } from './entities/complaint-category.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { AddTicketMessageDto } from './dto/add-message.dto';
import { CreateComplaintCategoryDto, UpdateComplaintCategoryDto } from './dto/complaint-category.dto';
import { CreateComplaintDto } from './dto/create-complaint.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';

const PROTOCOLO_PREFIXO: Record<TicketTipo, string> = {
  [TicketTipo.CHAMADO]: 'CH',
  [TicketTipo.SOLICITACAO]: 'SO',
  [TicketTipo.INCIDENTE]: 'IN',
};

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportTicket)
    private readonly ticketRepo: Repository<SupportTicket>,
    @InjectRepository(TicketMessage)
    private readonly msgRepo: Repository<TicketMessage>,
    @InjectRepository(ComplaintCategory)
    private readonly complaintCategoryRepo: Repository<ComplaintCategory>,
    @InjectRepository(Motorista)
    private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro)
    private readonly passageiroRepo: Repository<Passageiro>,
    private readonly auditLogsService: AuditLogsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private audit(tenantId: string | null | undefined, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'support', resourceId });
  }

  // BR-COMP-008: toda abertura/resposta/encerramento gera notificação real
  // (in-app sempre; push também quando o autor do ticket é um motorista com
  // token registrado) — genérico o bastante pra beneficiar qualquer ticket
  // aberto por um usuário final, não só reclamações do app motorista.
  private async notifyTicketOpener(ticket: SupportTicket, title: string, body: string): Promise<void> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId: ticket.openedBy } });
    if (motorista) {
      await this.notificationsService.sendPush(ticket.openedBy, ticket.tenantId, title, body, motorista.fcmToken ?? undefined, { type: 'SUPPORT_TICKET', ticketId: ticket.id });
    } else {
      await this.notificationsService.create(ticket.openedBy, ticket.tenantId, title, body, undefined, ticket.id, 'support_ticket');
    }
  }

  async findAll(filters?: {
    tenantId?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
    category?: TicketCategory;
    assignedTo?: string;
    tipo?: TicketTipo;
  }): Promise<SupportTicket[]> {
    const where: any = {};
    if (filters?.tenantId) where.tenantId = filters.tenantId;
    if (filters?.status) where.status = filters.status;
    if (filters?.priority) where.priority = filters.priority;
    if (filters?.category) where.category = filters.category;
    if (filters?.assignedTo) where.assignedTo = filters.assignedTo;
    if (filters?.tipo) where.tipo = filters.tipo;
    return this.ticketRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<SupportTicket> {
    const ticket = await this.ticketRepo.findOne({ where: { id } });
    if (!ticket) throw new NotFoundException('Ticket não encontrado');
    return ticket;
  }

  async getMessages(ticketId: string, includeInternal = false): Promise<TicketMessage[]> {
    const qb = this.msgRepo
      .createQueryBuilder('m')
      .where('m.ticket_id = :ticketId', { ticketId })
      .orderBy('m.created_at', 'ASC');
    if (!includeInternal) qb.andWhere('m.is_internal = false');
    return qb.getMany();
  }

  async create(dto: CreateTicketDto, openedBy: string): Promise<SupportTicket> {
    const slaDeadline = new Date();
    const hoursMap: Record<TicketPriority, number> = {
      [TicketPriority.BAIXA]: 72,
      [TicketPriority.MEDIA]: 24,
      [TicketPriority.ALTA]: 8,
      [TicketPriority.URGENTE]: 4,
      [TicketPriority.CRITICA]: 2,
    };
    slaDeadline.setHours(slaDeadline.getHours() + (hoursMap[dto.priority ?? TicketPriority.MEDIA] ?? 24));

    const tipo = dto.tipo ?? TicketTipo.CHAMADO;
    const ano = new Date().getFullYear();
    const totalDoTipo = await this.ticketRepo.count({ where: { tipo } });
    const protocolo = `${PROTOCOLO_PREFIXO[tipo]}-${ano}-${String(totalDoTipo + 1).padStart(5, '0')}`;

    const ticket = this.ticketRepo.create({
      ...dto,
      tipo,
      protocolo,
      openedBy,
      status: TicketStatus.ABERTO,
      incidentStage: tipo === TicketTipo.INCIDENTE ? IncidentStage.ABERTO : null,
      slaDeadline,
    });
    const saved = await this.ticketRepo.save(ticket);
    await this.audit(saved.tenantId, openedBy, 'SUPPORT_TICKET_ABERTURA', saved.id);
    await this.notifyTicketOpener(saved, 'Reclamação recebida', `Protocolo ${saved.protocolo} — sua reclamação foi registrada e está com a Central de Atendimento.`);
    return saved;
  }

  async addMessage(ticketId: string, dto: AddTicketMessageDto, authorId: string, authorName: string): Promise<TicketMessage> {
    const ticket = await this.findOne(ticketId);
    const msg = this.msgRepo.create({ ticketId, authorId, authorName, ...dto });

    // Atualiza status para em atendimento se suporte responde
    await this.ticketRepo.update(ticketId, { status: TicketStatus.EM_ATENDIMENTO });
    await this.audit(ticket.tenantId, authorId, 'SUPPORT_TICKET_MENSAGEM', ticketId);

    const saved = await this.msgRepo.save(msg);
    // Só notifica quem ABRIU o ticket, e só quando quem respondeu foi outra
    // pessoa (a própria equipe) — a resposta do próprio motorista não deveria
    // virar uma notificação pra ele mesmo. Mensagem interna (nota da equipe
    // pra equipe) também nunca notifica o motorista.
    if (!dto.isInternal && authorId !== ticket.openedBy) {
      await this.notifyTicketOpener(ticket, 'Sua reclamação recebeu uma resposta', `Protocolo ${ticket.protocolo}: ${authorName} respondeu à sua reclamação.`);
    }
    return saved;
  }

  async assign(ticketId: string, assignedTo: string, userId?: string): Promise<SupportTicket> {
    await this.ticketRepo.update(ticketId, {
      assignedTo,
      status: TicketStatus.EM_ATENDIMENTO,
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, userId, 'SUPPORT_TICKET_ATRIBUICAO', ticketId);
    return ticket;
  }

  async resolve(ticketId: string, resolutionNotes: string, userId?: string): Promise<SupportTicket> {
    await this.ticketRepo.update(ticketId, {
      status: TicketStatus.RESOLVIDO,
      resolvedAt: new Date(),
      resolutionNotes,
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, userId, 'SUPPORT_TICKET_RESOLUCAO', ticketId);
    await this.notifyTicketOpener(ticket, 'Sua reclamação foi resolvida', `Protocolo ${ticket.protocolo}: sua reclamação foi marcada como resolvida.`);
    return ticket;
  }

  async close(ticketId: string, userId?: string): Promise<SupportTicket> {
    await this.ticketRepo.update(ticketId, { status: TicketStatus.FECHADO });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, userId, 'SUPPORT_TICKET_FECHAMENTO', ticketId);
    await this.notifyTicketOpener(ticket, 'Sua reclamação foi encerrada', `Protocolo ${ticket.protocolo}: sua reclamação foi encerrada.`);
    return ticket;
  }

  async reopen(ticketId: string, userId?: string): Promise<SupportTicket> {
    await this.ticketRepo.update(ticketId, {
      status: TicketStatus.ABERTO,
      resolvedAt: null,
      resolutionNotes: null,
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, userId, 'SUPPORT_TICKET_REABERTURA', ticketId);
    return ticket;
  }

  async rate(ticketId: string, rating: number, comment?: string, userId?: string): Promise<SupportTicket> {
    const ticket = await this.findOne(ticketId);
    if (ticket.status !== TicketStatus.RESOLVIDO && ticket.status !== TicketStatus.FECHADO) {
      throw new BadRequestException('Só é possível avaliar chamados resolvidos ou fechados');
    }
    await this.ticketRepo.update(ticketId, { satisfactionRating: rating, satisfactionComment: comment });
    await this.audit(ticket.tenantId, userId, 'SUPPORT_TICKET_AVALIACAO', ticketId);
    return this.findOne(ticketId);
  }

  async updateIncidentStage(ticketId: string, stage: IncidentStage, userId?: string): Promise<SupportTicket> {
    const ticket = await this.findOne(ticketId);
    if (ticket.tipo !== TicketTipo.INCIDENTE) {
      throw new BadRequestException('Etapa de incidente só se aplica a tickets do tipo INCIDENTE');
    }
    const status = stage === IncidentStage.RESOLVIDO ? TicketStatus.RESOLVIDO : TicketStatus.EM_ATENDIMENTO;
    await this.ticketRepo.update(ticketId, { incidentStage: stage, status });
    await this.audit(ticket.tenantId, userId, `SUPPORT_INCIDENTE_${stage}`, ticketId);
    return this.findOne(ticketId);
  }

  /* ═══════════════ Categorias de Reclamação (Painel Master) ═══════════════ */

  async listComplaintCategoriesAdmin(tenantId?: string): Promise<ComplaintCategory[]> {
    const q = this.complaintCategoryRepo.createQueryBuilder('c').orderBy('c.ordem', 'ASC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createComplaintCategory(tenantId: string | null, dto: CreateComplaintCategoryDto): Promise<ComplaintCategory> {
    return this.complaintCategoryRepo.save(this.complaintCategoryRepo.create({ ...dto, tenantId }));
  }

  async updateComplaintCategory(id: string, dto: UpdateComplaintCategoryDto): Promise<ComplaintCategory> {
    const atual = await this.complaintCategoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    await this.complaintCategoryRepo.update(id, dto);
    return this.complaintCategoryRepo.findOne({ where: { id } }) as Promise<ComplaintCategory>;
  }

  async removeComplaintCategory(id: string): Promise<void> {
    const atual = await this.complaintCategoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    await this.complaintCategoryRepo.delete(id);
  }

  /* ═══════════════════ Reclamações — App Motorista (self-service) ═══════════ */

  private async resolveMotorista(userId: string): Promise<Motorista> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    return motorista;
  }

  async listComplaintCategoriesForDriver(userId: string): Promise<ComplaintCategory[]> {
    const motorista = await this.resolveMotorista(userId);
    return this.complaintCategoryRepo.createQueryBuilder('c')
      .where('(c.tenant_id IS NULL OR c.tenant_id = :tenantId)', { tenantId: motorista.tenantId })
      .andWhere('c.ativo = true')
      .orderBy('c.ordem', 'ASC')
      .getMany();
  }

  // BR-COMP-001/002/003/011: protocolo único (herdado de create()), histórico
  // completo (mensagens + audit log), sempre vinculada ao motorista e ao
  // tenant — nunca aceita esses dois do corpo da requisição.
  async createComplaintSelf(userId: string, dto: CreateComplaintDto): Promise<SupportTicket> {
    const motorista = await this.resolveMotorista(userId);
    const categoria = await this.complaintCategoryRepo.findOne({ where: { id: dto.categoriaId } });
    if (!categoria || !categoria.ativo) throw new BadRequestException('Categoria de reclamação inválida.');

    return this.create({
      subject: dto.assunto,
      description: dto.descricao,
      category: categoria.ticketCategory,
      subcategoria: categoria.nome,
      priority: (dto.prioridade as TicketPriority) ?? TicketPriority.MEDIA,
      tenantId: motorista.tenantId,
      tipo: TicketTipo.CHAMADO,
      relacionadoTipo: RelacionadoTipo.MOTORISTA,
      relacionadoId: motorista.id,
      anexos: dto.anexos ?? [],
    }, userId);
  }

  // BR-COMP-009: só o próprio motorista vê suas reclamações — filtra por
  // quem abriu (openedBy = userId, não motoristaId), já suficiente pra
  // isolar sem precisar de outro join.
  async listMyComplaints(userId: string): Promise<SupportTicket[]> {
    return this.ticketRepo.find({ where: { openedBy: userId, tipo: TicketTipo.CHAMADO }, order: { createdAt: 'DESC' } });
  }

  private async getOwnComplaint(userId: string, id: string): Promise<SupportTicket> {
    const ticket = await this.findOne(id);
    if (ticket.openedBy !== userId) throw new ForbiddenException('Acesso negado a reclamação de outro motorista');
    return ticket;
  }

  async getMyComplaint(userId: string, id: string): Promise<{ ticket: SupportTicket; messages: TicketMessage[] }> {
    const ticket = await this.getOwnComplaint(userId, id);
    const messages = await this.getMessages(id, false);
    return { ticket, messages };
  }

  // BR-COMP-013: só permite complementar enquanto não está FECHADO. Nome do
  // autor vem do cadastro do motorista, não do JWT (o token só carrega
  // sub/email/role/tenantId — ver auth.service.ts).
  async addMyComplaintMessage(userId: string, id: string, dto: { content: string; attachmentUrl?: string }): Promise<TicketMessage> {
    const ticket = await this.getOwnComplaint(userId, id);
    if (ticket.status === TicketStatus.FECHADO) {
      throw new BadRequestException('Esta reclamação já foi encerrada e não aceita mais complementos.');
    }
    const motorista = await this.resolveMotorista(userId);
    return this.addMessage(id, { content: dto.content, attachmentUrl: dto.attachmentUrl, isInternal: false }, userId, motorista.name);
  }

  /* ═══════════════════ Reclamações — App Passageiro (self-service) ═════════ */
  // Espelha 1:1 os métodos "Reclamações — App Motorista" acima, só trocando
  // Motorista por Passageiro e RelacionadoTipo.MOTORISTA por .PASSAGEIRO —
  // mesmo motor de tickets (support_tickets), mesmas categorias (a lista de
  // categorias de reclamação é compartilhada entre os dois perfis).

  private async resolvePassageiro(userId: string): Promise<Passageiro> {
    const passageiro = await this.passageiroRepo.findOne({ where: { userId } });
    if (!passageiro) throw new NotFoundException('Passageiro não encontrado');
    return passageiro;
  }

  async listComplaintCategoriesForPassenger(userId: string): Promise<ComplaintCategory[]> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.complaintCategoryRepo.createQueryBuilder('c')
      .where('(c.tenant_id IS NULL OR c.tenant_id = :tenantId)', { tenantId: passageiro.tenantId })
      .andWhere('c.ativo = true')
      .orderBy('c.ordem', 'ASC')
      .getMany();
  }

  async createComplaintSelfPassageiro(userId: string, dto: CreateComplaintDto): Promise<SupportTicket> {
    const passageiro = await this.resolvePassageiro(userId);
    const categoria = await this.complaintCategoryRepo.findOne({ where: { id: dto.categoriaId } });
    if (!categoria || !categoria.ativo) throw new BadRequestException('Categoria de reclamação inválida.');

    return this.create({
      subject: dto.assunto,
      description: dto.descricao,
      category: categoria.ticketCategory,
      subcategoria: categoria.nome,
      priority: (dto.prioridade as TicketPriority) ?? TicketPriority.MEDIA,
      tenantId: passageiro.tenantId,
      tipo: TicketTipo.CHAMADO,
      relacionadoTipo: RelacionadoTipo.PASSAGEIRO,
      relacionadoId: passageiro.id,
      anexos: dto.anexos ?? [],
    }, userId);
  }

  // listMyComplaints/getMyComplaint já são genéricos (filtram por
  // openedBy=userId, sem resolver motorista/passageiro) — reaproveitados
  // sem mudança pelo controller do passageiro.

  async addMyComplaintMessagePassageiro(userId: string, id: string, dto: { content: string; attachmentUrl?: string }): Promise<TicketMessage> {
    const ticket = await this.getOwnComplaint(userId, id);
    if (ticket.status === TicketStatus.FECHADO) {
      throw new BadRequestException('Esta reclamação já foi encerrada e não aceita mais complementos.');
    }
    const passageiro = await this.resolvePassageiro(userId);
    return this.addMessage(id, { content: dto.content, attachmentUrl: dto.attachmentUrl, isInternal: false }, userId, passageiro.name);
  }

  async getStats(tenantId?: string): Promise<Record<string, number>> {
    const qb = this.ticketRepo.createQueryBuilder('t');
    if (tenantId) qb.where('t.tenant_id = :tenantId', { tenantId });
    const tickets = await qb.getMany();
    return {
      total: tickets.length,
      abertos: tickets.filter(t => t.status === TicketStatus.ABERTO).length,
      emAtendimento: tickets.filter(t => t.status === TicketStatus.EM_ATENDIMENTO).length,
      resolvidos: tickets.filter(t => t.status === TicketStatus.RESOLVIDO).length,
      criticos: tickets.filter(t => t.priority === TicketPriority.CRITICA && t.status !== TicketStatus.FECHADO).length,
    };
  }
}
