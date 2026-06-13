import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportTicket, TicketStatus, TicketPriority, TicketCategory } from './entities/support-ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { AddTicketMessageDto } from './dto/add-message.dto';

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportTicket)
    private readonly ticketRepo: Repository<SupportTicket>,
    @InjectRepository(TicketMessage)
    private readonly msgRepo: Repository<TicketMessage>,
  ) {}

  async findAll(filters?: {
    tenantId?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
    category?: TicketCategory;
    assignedTo?: string;
  }): Promise<SupportTicket[]> {
    const where: any = {};
    if (filters?.tenantId) where.tenantId = filters.tenantId;
    if (filters?.status) where.status = filters.status;
    if (filters?.priority) where.priority = filters.priority;
    if (filters?.category) where.category = filters.category;
    if (filters?.assignedTo) where.assignedTo = filters.assignedTo;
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
      [TicketPriority.CRITICA]: 2,
    };
    slaDeadline.setHours(slaDeadline.getHours() + (hoursMap[dto.priority ?? TicketPriority.MEDIA] ?? 24));

    const ticket = this.ticketRepo.create({
      ...dto,
      openedBy,
      status: TicketStatus.ABERTO,
      slaDeadline,
    });
    return this.ticketRepo.save(ticket);
  }

  async addMessage(ticketId: string, dto: AddTicketMessageDto, authorId: string, authorName: string): Promise<TicketMessage> {
    await this.findOne(ticketId);
    const msg = this.msgRepo.create({ ticketId, authorId, authorName, ...dto });

    // Atualiza status para em atendimento se suporte responde
    await this.ticketRepo.update(ticketId, { status: TicketStatus.EM_ATENDIMENTO });

    return this.msgRepo.save(msg);
  }

  async assign(ticketId: string, assignedTo: string): Promise<SupportTicket> {
    await this.ticketRepo.update(ticketId, {
      assignedTo,
      status: TicketStatus.EM_ATENDIMENTO,
    });
    return this.findOne(ticketId);
  }

  async resolve(ticketId: string, resolutionNotes: string): Promise<SupportTicket> {
    await this.ticketRepo.update(ticketId, {
      status: TicketStatus.RESOLVIDO,
      resolvedAt: new Date(),
      resolutionNotes,
    });
    return this.findOne(ticketId);
  }

  async close(ticketId: string): Promise<SupportTicket> {
    await this.ticketRepo.update(ticketId, { status: TicketStatus.FECHADO });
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
