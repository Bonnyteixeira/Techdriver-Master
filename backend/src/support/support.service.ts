import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportTicket, TicketStatus, TicketPriority, TicketCategory, TicketTipo, IncidentStage } from './entities/support-ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { AddTicketMessageDto } from './dto/add-message.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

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
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(tenantId: string | null | undefined, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId, action, resource: 'support', resourceId });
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
    return saved;
  }

  async addMessage(ticketId: string, dto: AddTicketMessageDto, authorId: string, authorName: string): Promise<TicketMessage> {
    const ticket = await this.findOne(ticketId);
    const msg = this.msgRepo.create({ ticketId, authorId, authorName, ...dto });

    // Atualiza status para em atendimento se suporte responde
    await this.ticketRepo.update(ticketId, { status: TicketStatus.EM_ATENDIMENTO });
    await this.audit(ticket.tenantId, authorId, 'SUPPORT_TICKET_MENSAGEM', ticketId);

    return this.msgRepo.save(msg);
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
    return ticket;
  }

  async close(ticketId: string, userId?: string): Promise<SupportTicket> {
    await this.ticketRepo.update(ticketId, { status: TicketStatus.FECHADO });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, userId, 'SUPPORT_TICKET_FECHAMENTO', ticketId);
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
