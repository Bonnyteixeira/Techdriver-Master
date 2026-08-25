import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SupportTicket, TicketStatus, TicketPriority, TicketCategory, TicketTipo, IncidentStage, RelacionadoTipo,
  LostItemStage, LostItemDriverResponse, LostItemDeliveryMethod,
} from './entities/support-ticket.entity';
import { TicketMessage } from './entities/ticket-message.entity';
import { ComplaintCategory } from './entities/complaint-category.entity';
import { LostItemCategory } from './entities/lost-item-category.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { AddTicketMessageDto } from './dto/add-message.dto';
import { CreateComplaintCategoryDto, UpdateComplaintCategoryDto } from './dto/complaint-category.dto';
import { CreateComplaintDto } from './dto/create-complaint.dto';
import { CreateLostItemCategoryDto, UpdateLostItemCategoryDto } from './dto/lost-item-category.dto';
import { CreateLostItemDto } from './dto/create-lost-item.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';

const PROTOCOLO_PREFIXO: Record<TicketTipo, string> = {
  [TicketTipo.CHAMADO]: 'CH',
  [TicketTipo.SOLICITACAO]: 'SO',
  [TicketTipo.INCIDENTE]: 'IN',
  [TicketTipo.OBJETO_PERDIDO]: 'OP',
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
    @InjectRepository(LostItemCategory)
    private readonly lostItemCategoryRepo: Repository<LostItemCategory>,
    @InjectRepository(Motorista)
    private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro)
    private readonly passageiroRepo: Repository<Passageiro>,
    @InjectRepository(Corrida)
    private readonly corridaRepo: Repository<Corrida>,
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
    await this.notifyUser(ticket.openedBy, ticket, title, body);
  }

  // Igual notifyTicketOpener, mas pra um usuário QUALQUER ligado ao ticket
  // (Objetos Perdidos precisa notificar o MOTORISTA da corrida relacionada,
  // não quem abriu o protocolo — sempre o passageiro).
  private async notifyUser(userId: string, ticket: SupportTicket, title: string, body: string): Promise<void> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (motorista) {
      await this.notificationsService.sendPush(userId, ticket.tenantId, title, body, motorista.fcmToken ?? undefined, { type: 'SUPPORT_TICKET', ticketId: ticket.id });
    } else {
      await this.notificationsService.create(userId, ticket.tenantId, title, body, undefined, ticket.id, 'support_ticket');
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

    const isObjetoPerdido = tipo === TicketTipo.OBJETO_PERDIDO;
    const ticket = this.ticketRepo.create({
      ...dto,
      tipo,
      protocolo,
      openedBy,
      status: TicketStatus.ABERTO,
      incidentStage: tipo === TicketTipo.INCIDENTE ? IncidentStage.ABERTO : null,
      lostItemStage: isObjetoPerdido ? LostItemStage.ABERTO : null,
      lostItemDriverResponse: isObjetoPerdido ? LostItemDriverResponse.PENDENTE : null,
      slaDeadline,
    });
    const saved = await this.ticketRepo.save(ticket);
    await this.audit(saved.tenantId, openedBy, 'SUPPORT_TICKET_ABERTURA', saved.id);
    await this.notifyTicketOpener(
      saved,
      isObjetoPerdido ? 'Seu protocolo foi recebido' : 'Reclamação recebida',
      isObjetoPerdido
        ? `Protocolo ${saved.protocolo} — seu objeto perdido foi registrado e está com a Central de Atendimento.`
        : `Protocolo ${saved.protocolo} — sua reclamação foi registrada e está com a Central de Atendimento.`,
    );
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
    await this.notifyTicketOpener(ticket, 'Sua reclamação está em análise', `Protocolo ${ticket.protocolo}: nossa equipe já está analisando sua reclamação.`);
    return ticket;
  }

  async resolve(ticketId: string, resolutionNotes: string, userId?: string): Promise<SupportTicket> {
    const atual = await this.findOne(ticketId);
    const isObjetoPerdido = atual.tipo === TicketTipo.OBJETO_PERDIDO;
    await this.ticketRepo.update(ticketId, {
      status: TicketStatus.RESOLVIDO,
      resolvedAt: new Date(),
      resolutionNotes,
      ...(isObjetoPerdido ? { lostItemStage: LostItemStage.CONCLUIDO } : {}),
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, userId, 'SUPPORT_TICKET_RESOLUCAO', ticketId);
    await this.notifyTicketOpener(
      ticket,
      isObjetoPerdido ? 'Protocolo concluído' : 'Sua reclamação foi resolvida',
      isObjetoPerdido
        ? `Protocolo ${ticket.protocolo}: seu processo de objeto perdido foi concluído.`
        : `Protocolo ${ticket.protocolo}: sua reclamação foi marcada como resolvida.`,
    );
    return ticket;
  }

  async close(ticketId: string, userId?: string): Promise<SupportTicket> {
    const atual = await this.findOne(ticketId);
    const isObjetoPerdido = atual.tipo === TicketTipo.OBJETO_PERDIDO;
    await this.ticketRepo.update(ticketId, {
      status: TicketStatus.FECHADO,
      ...(isObjetoPerdido ? { lostItemStage: LostItemStage.ENCERRADO } : {}),
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, userId, 'SUPPORT_TICKET_FECHAMENTO', ticketId);
    await this.notifyTicketOpener(
      ticket,
      isObjetoPerdido ? 'Protocolo encerrado' : 'Sua reclamação foi encerrada',
      isObjetoPerdido
        ? `Protocolo ${ticket.protocolo}: seu protocolo de objeto perdido foi encerrado.`
        : `Protocolo ${ticket.protocolo}: sua reclamação foi encerrada.`,
    );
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

  /* ═══════════════ Categorias de Objeto Perdido (Painel Master) ════════════ */
  // Espelha 1:1 as Categorias de Reclamação acima — mesmo motor
  // (lost_item_categories em vez de complaint_categories), mesmo motivo de
  // ser editorial (nome exibido no app vem 100% daqui).

  async listLostItemCategoriesAdmin(tenantId?: string): Promise<LostItemCategory[]> {
    const q = this.lostItemCategoryRepo.createQueryBuilder('c').orderBy('c.ordem', 'ASC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async createLostItemCategory(tenantId: string | null, dto: CreateLostItemCategoryDto): Promise<LostItemCategory> {
    return this.lostItemCategoryRepo.save(this.lostItemCategoryRepo.create({ ...dto, tenantId }));
  }

  async updateLostItemCategory(id: string, dto: UpdateLostItemCategoryDto): Promise<LostItemCategory> {
    const atual = await this.lostItemCategoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    await this.lostItemCategoryRepo.update(id, dto);
    return this.lostItemCategoryRepo.findOne({ where: { id } }) as Promise<LostItemCategory>;
  }

  async removeLostItemCategory(id: string): Promise<void> {
    const atual = await this.lostItemCategoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    await this.lostItemCategoryRepo.delete(id);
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

  // "Corrida Relacionada" (etapa 2 da Fazer uma Reclamação) — nunca confia
  // no corridaId do cliente sem checar posse (mesmo padrão de
  // RatingsService.resolveParticipantes/CorridasService.getCorridaComoPassageiro).
  // Sem corridaId, cai no fallback de sempre (relacionadoTipo=PASSAGEIRO).
  private async resolveRelacionado(passageiro: Passageiro, corridaId?: string): Promise<{ relacionadoTipo: RelacionadoTipo; relacionadoId: string }> {
    if (!corridaId) return { relacionadoTipo: RelacionadoTipo.PASSAGEIRO, relacionadoId: passageiro.id };
    const corrida = await this.corridaRepo.findOne({ where: { id: corridaId } });
    if (!corrida || corrida.passageiroId !== passageiro.id) {
      throw new BadRequestException('Corrida inválida — não pertence ao passageiro autenticado.');
    }
    return { relacionadoTipo: RelacionadoTipo.CORRIDA, relacionadoId: corrida.id };
  }

  async createComplaintSelfPassageiro(userId: string, dto: CreateComplaintDto): Promise<SupportTicket> {
    const passageiro = await this.resolvePassageiro(userId);
    const categoria = await this.complaintCategoryRepo.findOne({ where: { id: dto.categoriaId } });
    if (!categoria || !categoria.ativo) throw new BadRequestException('Categoria de reclamação inválida.');
    const relacionado = await this.resolveRelacionado(passageiro, dto.corridaId);

    return this.create({
      subject: dto.assunto,
      description: dto.descricao,
      category: categoria.ticketCategory,
      subcategoria: categoria.nome,
      priority: (dto.prioridade as TicketPriority) ?? TicketPriority.MEDIA,
      tenantId: passageiro.tenantId,
      tipo: TicketTipo.CHAMADO,
      relacionadoTipo: relacionado.relacionadoTipo,
      relacionadoId: relacionado.relacionadoId,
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

  /* ═══════════════════ Objetos Perdidos — App Passageiro (self-service) ════ */
  // Mesmo motor de tickets (support_tickets, tipo=OBJETO_PERDIDO) — nunca um
  // módulo paralelo. Corrida relacionada é sempre obrigatória (diferente de
  // reclamação, onde é opcional): reaproveita relacionadoTipo=CORRIDA/
  // relacionadoId, já existente.

  async listLostItemCategoriesForPassenger(userId: string): Promise<LostItemCategory[]> {
    const passageiro = await this.resolvePassageiro(userId);
    return this.lostItemCategoryRepo.createQueryBuilder('c')
      .where('(c.tenant_id IS NULL OR c.tenant_id = :tenantId)', { tenantId: passageiro.tenantId })
      .andWhere('c.ativo = true')
      .orderBy('c.ordem', 'ASC')
      .getMany();
  }

  async createLostItemSelfPassageiro(userId: string, dto: CreateLostItemDto): Promise<SupportTicket> {
    const passageiro = await this.resolvePassageiro(userId);
    const categoria = await this.lostItemCategoryRepo.findOne({ where: { id: dto.categoriaId } });
    if (!categoria || !categoria.ativo) throw new BadRequestException('Categoria de objeto inválida.');

    const corrida = await this.corridaRepo.findOne({ where: { id: dto.corridaId } });
    if (!corrida || corrida.passageiroId !== passageiro.id) {
      throw new BadRequestException('Corrida inválida — não pertence ao passageiro autenticado.');
    }
    if (!corrida.motoristaId) {
      throw new BadRequestException('Esta corrida não tem motorista associado — não é possível notificar sobre o objeto perdido.');
    }

    const ticket = await this.create({
      subject: categoria.nome,
      description: dto.descricao,
      category: TicketCategory.OPERACIONAL,
      subcategoria: categoria.nome,
      priority: TicketPriority.MEDIA,
      tenantId: passageiro.tenantId,
      tipo: TicketTipo.OBJETO_PERDIDO,
      relacionadoTipo: RelacionadoTipo.CORRIDA,
      relacionadoId: corrida.id,
      anexos: dto.anexos ?? [],
    }, userId);

    // Notifica o motorista automaticamente (regra explícita do produto — ver
    // Tela Objetos Perdidos, "Quando protocolo criado: Notificar motorista
    // automaticamente") e já avança o sub-status, sem precisar de uma ação
    // manual da Central de Atendimento pra isso.
    const motorista = await this.motoristaRepo.findOne({ where: { id: corrida.motoristaId } });
    if (motorista?.userId) {
      await this.notifyUser(
        motorista.userId,
        ticket,
        'Objeto perdido registrado',
        `Objeto perdido registrado referente à corrida #${corrida.id.slice(0, 8).toUpperCase()}.`,
      );
      await this.ticketRepo.update(ticket.id, { lostItemStage: LostItemStage.MOTORISTA_NOTIFICADO, status: TicketStatus.EM_ATENDIMENTO });
    }
    return this.findOne(ticket.id);
  }

  async listMyLostItems(userId: string): Promise<SupportTicket[]> {
    return this.ticketRepo.find({ where: { openedBy: userId, tipo: TicketTipo.OBJETO_PERDIDO }, order: { createdAt: 'DESC' } });
  }

  private async getOwnLostItem(userId: string, id: string): Promise<SupportTicket> {
    const ticket = await this.findOne(id);
    if (ticket.openedBy !== userId) throw new ForbiddenException('Acesso negado a este protocolo.');
    if (ticket.tipo !== TicketTipo.OBJETO_PERDIDO) throw new NotFoundException('Protocolo não encontrado.');
    return ticket;
  }

  async getMyLostItem(userId: string, id: string): Promise<{ ticket: SupportTicket; messages: TicketMessage[] }> {
    const ticket = await this.getOwnLostItem(userId, id);
    const messages = await this.getMessages(id, false);
    return { ticket, messages };
  }

  async addMyLostItemMessage(userId: string, id: string, dto: { content: string; attachmentUrl?: string }): Promise<TicketMessage> {
    const ticket = await this.getOwnLostItem(userId, id);
    if (ticket.status === TicketStatus.FECHADO) {
      throw new BadRequestException('Este protocolo já foi encerrado e não aceita mais complementos.');
    }
    const passageiro = await this.resolvePassageiro(userId);
    return this.addMessage(id, { content: dto.content, attachmentUrl: dto.attachmentUrl, isInternal: false }, userId, passageiro.name);
  }

  // "Objeto encontrado" — passageiro escolhe como quer receber (RN explícita
  // do produto: retirar pessoalmente ou pedir entrega). Taxa de devolução
  // (lostItemDeliveryFeeCents) fica preparada mas nunca é cobrada aqui —
  // decisão explícita do prompt ("preparar estrutura... não implementar agora").
  async chooseLostItemDelivery(userId: string, id: string, metodo: LostItemDeliveryMethod): Promise<SupportTicket> {
    const ticket = await this.getOwnLostItem(userId, id);
    if (ticket.lostItemStage !== LostItemStage.OBJETO_ENCONTRADO) {
      throw new BadRequestException('Só é possível escolher a devolução depois que o objeto for localizado.');
    }
    await this.ticketRepo.update(id, { lostItemDeliveryMethod: metodo, lostItemStage: LostItemStage.EM_DEVOLUCAO });
    const atualizado = await this.findOne(id);
    await this.notifyTicketOpener(
      atualizado,
      'Devolução agendada',
      `Protocolo ${atualizado.protocolo}: sua devolução foi agendada (${metodo === LostItemDeliveryMethod.RETIRADA ? 'retirada pessoal' : 'entrega'}).`,
    );
    return atualizado;
  }

  /* ═══════════════════ Objetos Perdidos — App Motorista (self-service) ═════ */

  async listLostItemsForDriver(userId: string): Promise<SupportTicket[]> {
    const motorista = await this.resolveMotorista(userId);
    const corridas = await this.corridaRepo.find({ where: { motoristaId: motorista.id } });
    const corridaIds = corridas.map((c) => c.id);
    if (corridaIds.length === 0) return [];
    return this.ticketRepo.createQueryBuilder('t')
      .where('t.tipo = :tipo', { tipo: TicketTipo.OBJETO_PERDIDO })
      .andWhere('t.relacionado_tipo = :rel', { rel: RelacionadoTipo.CORRIDA })
      .andWhere('t.relacionado_id IN (:...ids)', { ids: corridaIds })
      .orderBy('t.created_at', 'DESC')
      .getMany();
  }

  private async getLostItemForDriverOwned(userId: string, id: string): Promise<{ ticket: SupportTicket; motorista: Motorista }> {
    const motorista = await this.resolveMotorista(userId);
    const ticket = await this.findOne(id);
    if (ticket.tipo !== TicketTipo.OBJETO_PERDIDO || ticket.relacionadoTipo !== RelacionadoTipo.CORRIDA || !ticket.relacionadoId) {
      throw new NotFoundException('Protocolo não encontrado.');
    }
    const corrida = await this.corridaRepo.findOne({ where: { id: ticket.relacionadoId } });
    if (!corrida || corrida.motoristaId !== motorista.id) {
      throw new ForbiddenException('Este protocolo não pertence ao motorista autenticado.');
    }
    return { ticket, motorista };
  }

  async getLostItemForDriver(userId: string, id: string): Promise<{ ticket: SupportTicket; messages: TicketMessage[] }> {
    const { ticket } = await this.getLostItemForDriverOwned(userId, id);
    const messages = await this.getMessages(id, false);
    return { ticket, messages };
  }

  async addLostItemMessageForDriver(userId: string, id: string, dto: { content: string; attachmentUrl?: string }): Promise<TicketMessage> {
    const { ticket, motorista } = await this.getLostItemForDriverOwned(userId, id);
    if (ticket.status === TicketStatus.FECHADO) {
      throw new BadRequestException('Este protocolo já foi encerrado e não aceita mais complementos.');
    }
    return this.addMessage(id, { content: dto.content, attachmentUrl: dto.attachmentUrl, isInternal: false }, userId, motorista.name);
  }

  async respondLostItem(
    userId: string,
    id: string,
    resposta: LostItemDriverResponse.OBJETO_ENCONTRADO | LostItemDriverResponse.NAO_LOCALIZADO,
  ): Promise<SupportTicket> {
    const { ticket, motorista } = await this.getLostItemForDriverOwned(userId, id);
    if (ticket.lostItemDriverResponse && ticket.lostItemDriverResponse !== LostItemDriverResponse.PENDENTE) {
      throw new BadRequestException('Este protocolo já foi respondido.');
    }
    const encontrado = resposta === LostItemDriverResponse.OBJETO_ENCONTRADO;
    await this.ticketRepo.update(id, {
      lostItemDriverResponse: resposta,
      lostItemStage: encontrado ? LostItemStage.OBJETO_ENCONTRADO : LostItemStage.ENCERRADO,
      status: encontrado ? TicketStatus.EM_ATENDIMENTO : TicketStatus.FECHADO,
    });
    const atualizado = await this.findOne(id);
    await this.audit(atualizado.tenantId, userId, 'SUPPORT_LOST_ITEM_RESPOSTA_MOTORISTA', id);
    await this.notifyTicketOpener(
      atualizado,
      encontrado ? 'Objeto localizado!' : 'Objeto não localizado',
      encontrado
        ? `Protocolo ${atualizado.protocolo}: o motorista ${motorista.name} localizou seu objeto. Escolha como deseja recebê-lo.`
        : `Protocolo ${atualizado.protocolo}: o motorista não localizou o objeto nesta corrida.`,
    );
    return atualizado;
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
