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
import { SettingsService } from '../settings/settings.service';
import { LOST_ITEMS_LIMITE_MAXIMO, LOST_ITEMS_LIMITE_PADRAO } from './dto/list-lost-items-query.dto';
import { assertTenantAccess, ScopedRequester } from '../common/utils/tenant-scope.util';

const PROTOCOLO_PREFIXO: Record<TicketTipo, string> = {
  [TicketTipo.CHAMADO]: 'CH',
  [TicketTipo.SOLICITACAO]: 'SO',
  [TicketTipo.INCIDENTE]: 'IN',
  [TicketTipo.OBJETO_PERDIDO]: 'OP',
};

// T-01 — DRIVER/PASSENGER só usam categoria GLOBAL (tenant_id NULL) ou do
// PRÓPRIO tenant (mesma regra da listagem). Antes a criação buscava a
// categoria só pelo id: um id de categoria de outra franquia era aceito.
export function categoriaValidaParaTenant(categoria: { ativo: boolean; tenantId?: string | null } | null | undefined, tenantId: string): boolean {
  if (!categoria || !categoria.ativo) return false;
  return !categoria.tenantId || categoria.tenantId === tenantId;
}

// F7-09 — taxa de devolução (entrega) de objeto esquecido. Preço é decisão da
// franquia (governança Matriz × Franqueado): chave em `settings` do próprio
// tenant, com a global (tenant_id NULL, Matriz) como default de rede. O valor
// nunca vem do app — o servidor lê a configuração, valida e grava no ticket.
export const SETTING_TAXA_DEVOLUCAO = 'LOST_ITEM_DELIVERY_FEE_CENTS';
export const TAXA_DEVOLUCAO_MAX_CENTS = 50_000;

/** Configuração inválida (não inteiro, negativa ou acima do teto) vale como "sem taxa". */
export function taxaDevolucaoDaConfiguracao(raw: string | undefined | null): number {
  if (raw === undefined || raw === null || !/^\d+$/.test(raw.trim())) return 0;
  const cents = Number(raw.trim());
  return cents <= TAXA_DEVOLUCAO_MAX_CENTS ? cents : 0;
}

// COMP-F8-01 — chat com o suporte na central de ajuda do app. Não é um módulo
// paralelo: a conversa é um ticket SOLICITACAO marcado com esta subcategoria,
// atendido na Central de Suporte como qualquer outro (mesmas mensagens, SLA,
// RBAC e auditoria). Uma conversa aberta por usuário; encerrada pelo suporte
// (RESOLVIDO/FECHADO), a próxima mensagem abre outra.
export const CHAT_SUBCATEGORIA = 'Chat do app';
const CHAT_STATUS_ENCERRADOS = [TicketStatus.RESOLVIDO, TicketStatus.FECHADO];

export interface PaginaLostItems {
  items: SupportTicket[];
  total: number;
  page: number;
  limit: number;
}

function paginacao(page?: number, limit?: number): { page: number; limit: number; skip: number } {
  const p = Math.max(1, Math.floor(page ?? 1));
  const l = Math.min(LOST_ITEMS_LIMITE_MAXIMO, Math.max(1, Math.floor(limit ?? LOST_ITEMS_LIMITE_PADRAO)));
  return { page: p, limit: l, skip: (p - 1) * l };
}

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
    private readonly settingsService: SettingsService,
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

  // Defesa contra IDOR/tenant escape (Auditoria Enterprise Gold, 2026-09):
  // toda leitura/mutação endereçada por :id vindo do painel administrativo
  // passa por aqui antes de tocar o registro. Papel Matriz (ADMIN_ROLES) passa
  // direto; papel de franquia só acessa ticket do próprio tenant — fail-closed
  // (ForbiddenException). Fluxos self-service (motorista/passageiro) usam suas
  // próprias verificações de posse (openedBy) e não passam por aqui.
  async findOneForRequester(id: string, requester: ScopedRequester): Promise<SupportTicket> {
    const ticket = await this.findOne(id);
    assertTenantAccess(ticket.tenantId, requester);
    return ticket;
  }

  async getMessages(ticketId: string, includeInternal = false, requester?: ScopedRequester): Promise<TicketMessage[]> {
    if (requester) await this.findOneForRequester(ticketId, requester);
    const qb = this.msgRepo
      .createQueryBuilder('m')
      .where('m.ticket_id = :ticketId', { ticketId })
      .orderBy('m.created_at', 'ASC');
    if (!includeInternal) qb.andWhere('m.is_internal = false');
    return qb.getMany();
  }

  async create(dto: CreateTicketDto, openedBy: string, tenantId: string): Promise<SupportTicket> {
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
    const isObjetoPerdido = tipo === TicketTipo.OBJETO_PERDIDO;

    // Gate Final Enterprise Gold (2026-09) — 2ª correção real sob carga: o
    // contador em tabela (gate anterior) resolvia 100/250 concorrentes, mas em
    // 500 simultâneas um UPDATE numa linha compartilhada é bloqueante — cada
    // transação espera a anterior COMMITAR, formando fila serial que esgotou o
    // pool de conexões (82% "timeout exceeded when trying to connect", 0
    // corrupção mas disponibilidade real comprometida). SEQUENCE nativa do
    // Postgres usa um lock leve NÃO-transacional pra nextval() — desenhado
    // exatamente pra isso, ao contrário de um UPDATE de linha comum. Efeito
    // colateral aceito: o número não reinicia mais por ano (só o prefixo+ano
    // no texto do protocolo mudam), troca justa por não ter mais nenhum ponto
    // de serialização na criação de ticket.
    const seqTable: Record<TicketTipo, string> = {
      [TicketTipo.CHAMADO]: 'support_protocol_seq_chamado',
      [TicketTipo.SOLICITACAO]: 'support_protocol_seq_solicitacao',
      [TicketTipo.INCIDENTE]: 'support_protocol_seq_incidente',
      [TicketTipo.OBJETO_PERDIDO]: 'support_protocol_seq_objeto_perdido',
    };
    const [{ seq }] = await this.ticketRepo.manager.query(`SELECT nextval('${seqTable[tipo]}') AS seq`);
    const protocolo = `${PROTOCOLO_PREFIXO[tipo]}-${ano}-${String(seq).padStart(5, '0')}`;

    const ticket = this.ticketRepo.create({
      ...dto,
      tenantId, // sempre o escopo resolvido no controller — nunca confia em tenantId do corpo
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

  async addMessage(ticketId: string, dto: AddTicketMessageDto, authorId: string, authorName: string, requester?: ScopedRequester): Promise<TicketMessage> {
    const ticket = requester ? await this.findOneForRequester(ticketId, requester) : await this.findOne(ticketId);
    const msg = this.msgRepo.create({ ticketId, authorId, authorName, ...dto });

    // Gate Definitivo (2026-09) — achado real sob concorrência: mesmo só
    // escrevendo quando o status muda (fix anterior), uma rajada de
    // centenas de mensagens simultâneas na MESMA ticket recém-criada ainda
    // lê o status ANTES de qualquer UPDATE ter comitado — todas concluem
    // "preciso transicionar" e disputam o lock de linha ao mesmo tempo. O
    // Postgres sempre serializa UPDATEs concorrentes na mesma linha (é
    // propriedade de MVCC, não um bug de query) — sob 500 simultâneas isso
    // esgota o pool de conexões esperando a vez. A transição de status é um
    // efeito colateral de UI (ABERTO→EM_ATENDIMENTO), não faz parte do
    // contrato da mensagem em si — não precisa bloquear a resposta ao
    // cliente. Fica non-blocking, com erro só logado, nunca propagado.
    if (ticket.status !== TicketStatus.EM_ATENDIMENTO) {
      this.ticketRepo.update(ticketId, { status: TicketStatus.EM_ATENDIMENTO }).catch((err) =>
        console.error(`[SupportService] falha ao transicionar status do ticket ${ticketId} pra EM_ATENDIMENTO:`, err?.message ?? err),
      );
    }
    await this.audit(ticket.tenantId, authorId, 'SUPPORT_TICKET_MENSAGEM', ticketId);

    const saved = await this.msgRepo.save(msg);
    // Só notifica quem ABRIU o ticket, e só quando quem respondeu foi outra
    // pessoa (a própria equipe) — a resposta do próprio motorista não deveria
    // virar uma notificação pra ele mesmo. Mensagem interna (nota da equipe
    // pra equipe) também nunca notifica o motorista.
    if (!dto.isInternal && authorId !== ticket.openedBy) {
      if (ticket.subcategoria === CHAT_SUBCATEGORIA) {
        await this.notifyTicketOpener(ticket, 'O suporte respondeu', `${authorName}: ${String(dto.content ?? '').slice(0, 120)}`);
      } else {
        await this.notifyTicketOpener(ticket, 'Sua reclamação recebeu uma resposta', `Protocolo ${ticket.protocolo}: ${authorName} respondeu à sua reclamação.`);
      }
    }
    return saved;
  }

  async assign(ticketId: string, assignedTo: string, requester: ScopedRequester): Promise<SupportTicket> {
    await this.findOneForRequester(ticketId, requester);
    await this.ticketRepo.update(ticketId, {
      assignedTo,
      status: TicketStatus.EM_ATENDIMENTO,
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, requester.sub, 'SUPPORT_TICKET_ATRIBUICAO', ticketId);
    await this.notifyTicketOpener(ticket, 'Sua reclamação está em análise', `Protocolo ${ticket.protocolo}: nossa equipe já está analisando sua reclamação.`);
    return ticket;
  }

  async resolve(ticketId: string, resolutionNotes: string, requester: ScopedRequester): Promise<SupportTicket> {
    const atual = await this.findOneForRequester(ticketId, requester);
    const isObjetoPerdido = atual.tipo === TicketTipo.OBJETO_PERDIDO;
    await this.ticketRepo.update(ticketId, {
      status: TicketStatus.RESOLVIDO,
      resolvedAt: new Date(),
      resolutionNotes,
      ...(isObjetoPerdido ? { lostItemStage: LostItemStage.CONCLUIDO } : {}),
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, requester.sub, 'SUPPORT_TICKET_RESOLUCAO', ticketId);
    await this.notifyTicketOpener(
      ticket,
      isObjetoPerdido ? 'Protocolo concluído' : 'Sua reclamação foi resolvida',
      isObjetoPerdido
        ? `Protocolo ${ticket.protocolo}: seu processo de objeto perdido foi concluído.`
        : `Protocolo ${ticket.protocolo}: sua reclamação foi marcada como resolvida.`,
    );
    return ticket;
  }

  async close(ticketId: string, requester: ScopedRequester): Promise<SupportTicket> {
    const atual = await this.findOneForRequester(ticketId, requester);
    const isObjetoPerdido = atual.tipo === TicketTipo.OBJETO_PERDIDO;
    await this.ticketRepo.update(ticketId, {
      status: TicketStatus.FECHADO,
      ...(isObjetoPerdido ? { lostItemStage: LostItemStage.ENCERRADO } : {}),
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, requester.sub, 'SUPPORT_TICKET_FECHAMENTO', ticketId);
    await this.notifyTicketOpener(
      ticket,
      isObjetoPerdido ? 'Protocolo encerrado' : 'Sua reclamação foi encerrada',
      isObjetoPerdido
        ? `Protocolo ${ticket.protocolo}: seu protocolo de objeto perdido foi encerrado.`
        : `Protocolo ${ticket.protocolo}: sua reclamação foi encerrada.`,
    );
    return ticket;
  }

  async reopen(ticketId: string, requester: ScopedRequester): Promise<SupportTicket> {
    await this.findOneForRequester(ticketId, requester);
    await this.ticketRepo.update(ticketId, {
      status: TicketStatus.ABERTO,
      resolvedAt: null,
      resolutionNotes: null,
    });
    const ticket = await this.findOne(ticketId);
    await this.audit(ticket.tenantId, requester.sub, 'SUPPORT_TICKET_REABERTURA', ticketId);
    return ticket;
  }

  async rate(ticketId: string, rating: number, comment: string | undefined, requester: ScopedRequester): Promise<SupportTicket> {
    const ticket = await this.findOneForRequester(ticketId, requester);
    if (ticket.status !== TicketStatus.RESOLVIDO && ticket.status !== TicketStatus.FECHADO) {
      throw new BadRequestException('Só é possível avaliar chamados resolvidos ou fechados');
    }
    await this.ticketRepo.update(ticketId, { satisfactionRating: rating, satisfactionComment: comment });
    await this.audit(ticket.tenantId, requester.sub, 'SUPPORT_TICKET_AVALIACAO', ticketId);
    return this.findOne(ticketId);
  }

  async updateIncidentStage(ticketId: string, stage: IncidentStage, requester: ScopedRequester): Promise<SupportTicket> {
    const ticket = await this.findOneForRequester(ticketId, requester);
    if (ticket.tipo !== TicketTipo.INCIDENTE) {
      throw new BadRequestException('Etapa de incidente só se aplica a tickets do tipo INCIDENTE');
    }
    // Auditoria Enterprise Gold (2026-09): a etapa não aceitava mais nenhuma
    // validação de sequência — dava pra pular direto de ABERTO pra RESOLVIDO
    // (achado real, provado em execução) ou saltar etapas arbitrariamente.
    // Regra: só avança/recua uma etapa por vez (ida normal do fluxo, ou
    // reabertura de uma etapa quando o problema volta) — nunca um salto.
    const ordem = [IncidentStage.ABERTO, IncidentStage.INVESTIGANDO, IncidentStage.CORRIGINDO, IncidentStage.MONITORANDO, IncidentStage.RESOLVIDO];
    const atualIdx = ordem.indexOf(ticket.incidentStage as IncidentStage);
    const novaIdx = ordem.indexOf(stage);
    if (novaIdx === -1) throw new BadRequestException('Etapa de incidente inválida.');
    if (atualIdx !== -1 && Math.abs(novaIdx - atualIdx) > 1) {
      throw new BadRequestException(`Transição de etapa inválida: não é possível ir de ${ticket.incidentStage} direto para ${stage}.`);
    }
    const status = stage === IncidentStage.RESOLVIDO ? TicketStatus.RESOLVIDO : TicketStatus.EM_ATENDIMENTO;
    await this.ticketRepo.update(ticketId, { incidentStage: stage, status });
    await this.audit(ticket.tenantId, requester.sub, `SUPPORT_INCIDENTE_${stage}`, ticketId);
    return this.findOne(ticketId);
  }

  /* ═══════════════ Categorias de Reclamação (Painel Master) ═══════════════ */

  // scope=null (papel Matriz sem filtro): vê tudo. scope=<tenantId> (papel de
  // franquia, ou Matriz filtrando por franquia): vê as globais (tenant_id
  // NULL) + as da própria franquia — nunca as de outra franquia.
  async listComplaintCategoriesAdmin(scope: string | null): Promise<ComplaintCategory[]> {
    const q = this.complaintCategoryRepo.createQueryBuilder('c').orderBy('c.ordem', 'ASC');
    if (scope) q.where('(c.tenant_id IS NULL OR c.tenant_id = :tenantId)', { tenantId: scope });
    return q.getMany();
  }

  async createComplaintCategory(tenantId: string | null, dto: CreateComplaintCategoryDto): Promise<ComplaintCategory> {
    return this.complaintCategoryRepo.save(this.complaintCategoryRepo.create({ ...dto, tenantId }));
  }

  async updateComplaintCategory(id: string, dto: UpdateComplaintCategoryDto, requester: ScopedRequester): Promise<ComplaintCategory> {
    const atual = await this.complaintCategoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.complaintCategoryRepo.update(id, dto);
    return this.complaintCategoryRepo.findOne({ where: { id } }) as Promise<ComplaintCategory>;
  }

  async removeComplaintCategory(id: string, requester: ScopedRequester): Promise<void> {
    const atual = await this.complaintCategoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.complaintCategoryRepo.delete(id);
  }

  /* ═══════════════ Categorias de Objeto Perdido (Painel Master) ════════════ */
  // Espelha 1:1 as Categorias de Reclamação acima — mesmo motor
  // (lost_item_categories em vez de complaint_categories), mesmo motivo de
  // ser editorial (nome exibido no app vem 100% daqui).

  async listLostItemCategoriesAdmin(scope: string | null): Promise<LostItemCategory[]> {
    const q = this.lostItemCategoryRepo.createQueryBuilder('c').orderBy('c.ordem', 'ASC');
    if (scope) q.where('(c.tenant_id IS NULL OR c.tenant_id = :tenantId)', { tenantId: scope });
    return q.getMany();
  }

  async createLostItemCategory(tenantId: string | null, dto: CreateLostItemCategoryDto): Promise<LostItemCategory> {
    return this.lostItemCategoryRepo.save(this.lostItemCategoryRepo.create({ ...dto, tenantId }));
  }

  async updateLostItemCategory(id: string, dto: UpdateLostItemCategoryDto, requester: ScopedRequester): Promise<LostItemCategory> {
    const atual = await this.lostItemCategoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    assertTenantAccess(atual.tenantId, requester);
    await this.lostItemCategoryRepo.update(id, dto);
    return this.lostItemCategoryRepo.findOne({ where: { id } }) as Promise<LostItemCategory>;
  }

  async removeLostItemCategory(id: string, requester: ScopedRequester): Promise<void> {
    const atual = await this.lostItemCategoryRepo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Categoria não encontrada');
    assertTenantAccess(atual.tenantId, requester);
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
    if (!categoriaValidaParaTenant(categoria, motorista.tenantId)) throw new BadRequestException('Categoria de reclamação inválida.');
    const relacionado = await this.resolveRelacionadoMotorista(motorista, dto.corridaId);

    return this.create({
      subject: dto.assunto,
      description: dto.descricao,
      category: categoria.ticketCategory,
      subcategoria: categoria.nome,
      priority: (dto.prioridade as TicketPriority) ?? TicketPriority.MEDIA,
      tipo: TicketTipo.CHAMADO,
      relacionadoTipo: relacionado.relacionadoTipo,
      relacionadoId: relacionado.relacionadoId,
      anexos: dto.anexos ?? [],
    }, userId, motorista.tenantId);
  }

  // F7-08 / TELA-38: o motorista também relata problema de UMA corrida (antes
  // o corridaId do DTO era ignorado e o chamado ficava só "do motorista").
  // Mesma checagem de posse do lado do passageiro (resolveRelacionado).
  private async resolveRelacionadoMotorista(motorista: Motorista, corridaId?: string): Promise<{ relacionadoTipo: RelacionadoTipo; relacionadoId: string }> {
    if (!corridaId) return { relacionadoTipo: RelacionadoTipo.MOTORISTA, relacionadoId: motorista.id };
    const corrida = await this.corridaRepo.findOne({ where: { id: corridaId } });
    if (!corrida || corrida.motoristaId !== motorista.id) {
      throw new BadRequestException('Corrida inválida — não pertence ao motorista autenticado.');
    }
    return { relacionadoTipo: RelacionadoTipo.CORRIDA, relacionadoId: corrida.id };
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
    if (!categoriaValidaParaTenant(categoria, passageiro.tenantId)) throw new BadRequestException('Categoria de reclamação inválida.');
    const relacionado = await this.resolveRelacionado(passageiro, dto.corridaId);

    return this.create({
      subject: dto.assunto,
      description: dto.descricao,
      category: categoria.ticketCategory,
      subcategoria: categoria.nome,
      priority: (dto.prioridade as TicketPriority) ?? TicketPriority.MEDIA,
      tipo: TicketTipo.CHAMADO,
      relacionadoTipo: relacionado.relacionadoTipo,
      relacionadoId: relacionado.relacionadoId,
      anexos: dto.anexos ?? [],
    }, userId, passageiro.tenantId);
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

  /* ═══════════════════ Chat com o suporte — App (passageiro e motorista) ════ */
  // COMP-F8-01. Usuário e tenant sempre do JWT (motorista/passageiro do `sub`);
  // nunca do corpo. Mensagens internas da equipe nunca aparecem no app.

  private async autorChat(userId: string, papel: 'PASSAGEIRO' | 'MOTORISTA'): Promise<{ id: string; tenantId: string; name: string }> {
    return papel === 'MOTORISTA' ? this.resolveMotorista(userId) : this.resolvePassageiro(userId);
  }

  private chatAberto(userId: string): Promise<SupportTicket | null> {
    return this.ticketRepo.createQueryBuilder('t')
      .where('t.opened_by = :userId', { userId })
      .andWhere('t.tipo = :tipo', { tipo: TicketTipo.SOLICITACAO })
      .andWhere('t.subcategoria = :sub', { sub: CHAT_SUBCATEGORIA })
      .andWhere('t.status NOT IN (:...encerrados)', { encerrados: CHAT_STATUS_ENCERRADOS })
      .orderBy('t.created_at', 'DESC')
      .getOne();
  }

  async getChatSuporte(userId: string, papel: 'PASSAGEIRO' | 'MOTORISTA'): Promise<{ ticket: SupportTicket | null; messages: TicketMessage[] }> {
    await this.autorChat(userId, papel);
    const ticket = await this.chatAberto(userId);
    return { ticket, messages: ticket ? await this.getMessages(ticket.id, false) : [] };
  }

  async enviarMensagemChat(
    userId: string,
    papel: 'PASSAGEIRO' | 'MOTORISTA',
    dto: { content: string; attachmentUrl?: string },
  ): Promise<{ ticket: SupportTicket; message: TicketMessage }> {
    const autor = await this.autorChat(userId, papel);
    const content = String(dto.content ?? '').trim();
    if (!content) throw new BadRequestException('Escreva a mensagem.');

    let ticket = await this.chatAberto(userId);
    if (!ticket) {
      ticket = await this.create({
        subject: 'Chat com o suporte',
        description: content.slice(0, 500),
        category: TicketCategory.OPERACIONAL,
        subcategoria: CHAT_SUBCATEGORIA,
        priority: TicketPriority.MEDIA,
        tipo: TicketTipo.SOLICITACAO,
        relacionadoTipo: papel === 'MOTORISTA' ? RelacionadoTipo.MOTORISTA : RelacionadoTipo.PASSAGEIRO,
        relacionadoId: autor.id,
        anexos: [],
      }, userId, autor.tenantId);
    }
    const message = await this.addMessage(ticket.id, { content, attachmentUrl: dto.attachmentUrl, isInternal: false }, userId, autor.name);
    return { ticket, message };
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
    if (!categoriaValidaParaTenant(categoria, passageiro.tenantId)) throw new BadRequestException('Categoria de objeto inválida.');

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
      tipo: TicketTipo.OBJETO_PERDIDO,
      relacionadoTipo: RelacionadoTipo.CORRIDA,
      relacionadoId: corrida.id,
      anexos: dto.anexos ?? [],
    }, userId, passageiro.tenantId);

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

  async listMyLostItems(userId: string, page?: number, limit?: number): Promise<PaginaLostItems> {
    const pg = paginacao(page, limit);
    const [items, total] = await this.ticketRepo.findAndCount({
      where: { openedBy: userId, tipo: TicketTipo.OBJETO_PERDIDO },
      order: { createdAt: 'DESC' },
      skip: pg.skip,
      take: pg.limit,
    });
    return { items, total, page: pg.page, limit: pg.limit };
  }

  /** Taxa de entrega vigente para o tenant (franquia sobrepõe o default da rede). */
  async taxaDevolucaoCents(tenantId: string | null | undefined): Promise<number> {
    const config = await this.settingsService.findAll(tenantId ?? null);
    return taxaDevolucaoDaConfiguracao(config[SETTING_TAXA_DEVOLUCAO]);
  }

  private async getOwnLostItem(userId: string, id: string): Promise<SupportTicket> {
    const ticket = await this.findOne(id);
    if (ticket.openedBy !== userId) throw new ForbiddenException('Acesso negado a este protocolo.');
    if (ticket.tipo !== TicketTipo.OBJETO_PERDIDO) throw new NotFoundException('Protocolo não encontrado.');
    return ticket;
  }

  async getMyLostItem(userId: string, id: string): Promise<{ ticket: SupportTicket; messages: TicketMessage[]; taxaEntregaCents: number }> {
    const ticket = await this.getOwnLostItem(userId, id);
    const messages = await this.getMessages(id, false);
    // Cotação exibida ANTES da escolha; a gravada no ticket é recalculada no servidor.
    const taxaEntregaCents = await this.taxaDevolucaoCents(ticket.tenantId);
    return { ticket, messages, taxaEntregaCents };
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
  // do produto: retirar pessoalmente ou pedir entrega).
  // F7-09 — ENTREGA tem a taxa de devolução da franquia (SETTING_TAXA_DEVOLUCAO),
  // gravada no ticket pelo servidor no momento da escolha; RETIRADA não tem
  // taxa. A taxa é paga ao motorista na entrega (100% dele, fora da comissão):
  // a plataforma não cobra nem retém nada dela e a Matriz nunca recebe (D1).
  async chooseLostItemDelivery(userId: string, id: string, metodo: LostItemDeliveryMethod): Promise<SupportTicket> {
    const ticket = await this.getOwnLostItem(userId, id);
    if (ticket.lostItemStage !== LostItemStage.OBJETO_ENCONTRADO) {
      throw new BadRequestException('Só é possível escolher a devolução depois que o objeto for localizado.');
    }
    const taxa = metodo === LostItemDeliveryMethod.ENTREGA ? await this.taxaDevolucaoCents(ticket.tenantId) : 0;
    await this.ticketRepo.update(id, {
      lostItemDeliveryMethod: metodo,
      lostItemStage: LostItemStage.EM_DEVOLUCAO,
      lostItemDeliveryFeeCents: taxa > 0 ? taxa : null,
    });
    const atualizado = await this.findOne(id);
    const sufixoTaxa = taxa > 0 ? ` Taxa de devolução: R$ ${(taxa / 100).toFixed(2).replace('.', ',')}, paga ao motorista na entrega.` : '';
    await this.notifyTicketOpener(
      atualizado,
      'Devolução agendada',
      `Protocolo ${atualizado.protocolo}: sua devolução foi agendada (${metodo === LostItemDeliveryMethod.RETIRADA ? 'retirada pessoal' : 'entrega'}).${sufixoTaxa}`,
    );
    return atualizado;
  }

  /* ═══════════════════ Objetos Perdidos — App Motorista (self-service) ═════ */

  // F7-09 — antes carregava TODAS as corridas do motorista para montar um
  // IN (...) sem limite; agora é um EXISTS paginado, escopado ao tenant.
  async listLostItemsForDriver(userId: string, page?: number, limit?: number): Promise<PaginaLostItems> {
    const motorista = await this.resolveMotorista(userId);
    const pg = paginacao(page, limit);
    const [items, total] = await this.ticketRepo.createQueryBuilder('t')
      .where('t.tipo = :tipo', { tipo: TicketTipo.OBJETO_PERDIDO })
      .andWhere('t.tenant_id = :tenantId', { tenantId: motorista.tenantId })
      .andWhere('t.relacionado_tipo = :rel', { rel: RelacionadoTipo.CORRIDA })
      .andWhere(
        'EXISTS (SELECT 1 FROM corridas c WHERE c.id::text = t.relacionado_id AND c.motorista_id = :motoristaId)',
        { motoristaId: motorista.id },
      )
      .orderBy('t.created_at', 'DESC')
      .skip(pg.skip)
      .take(pg.limit)
      .getManyAndCount();
    return { items, total, page: pg.page, limit: pg.limit };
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
