import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull } from 'typeorm';
import { Conversation, ConversationType, GroupPermissionMode } from './entities/conversation.entity';
import { ConversationMember, MemberRole } from './entities/conversation-member.entity';
import { Message, MessageType } from './entities/message.entity';
import { ConfiguracaoCentralComunicacao } from './entities/configuracao-central-comunicacao.entity';
import { CreateGroupDto, SendMessageDto, UpdateGroupDto, AtualizarConfiguracaoComunicacaoDto, BuscarMensagensQueryDto } from './dto/messaging.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MetricsService } from '../observability/metrics.service';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { validateChatAttachment } from '../common/validators/safe-chat-attachment.util';
import { StorageService } from '../storage/storage.service';

export interface Requester {
  sub: string;
  role: Role | string;
  tenantId?: string | null;
  ip?: string;
}

export type PeriodoDashboard = 'Hoje' | '7 Dias' | '30 Dias' | '90 Dias' | '12 Meses';
const JANELA_DIAS: Record<PeriodoDashboard, number> = {
  'Hoje': 1, '7 Dias': 7, '30 Dias': 30, '90 Dias': 90, '12 Meses': 365,
};

@Injectable()
export class MessagingService {
  constructor(
    @InjectRepository(Conversation) private readonly convRepo: Repository<Conversation>,
    @InjectRepository(ConversationMember) private readonly memberRepo: Repository<ConversationMember>,
    @InjectRepository(Message) private readonly msgRepo: Repository<Message>,
    @InjectRepository(ConfiguracaoCentralComunicacao) private readonly configRepo: Repository<ConfiguracaoCentralComunicacao>,
    private readonly auditLogs: AuditLogsService,
    private readonly metrics: MetricsService,
    private readonly storage: StorageService,
  ) {}

  // ─── Contatos ─────────────────────────────────────────────────────────────
  // Auditoria (2026-09) — achado CRÍTICO: o frontend usava GET /users pra
  // listar contatos, mas esse endpoint é @Roles(MASTER_ADMIN,SUPER_ADMIN,
  // SUPPORT_ADMIN) — qualquer TENANT_ADMIN/MANAGER/FRANCHISEE abrindo a
  // Central de Comunicação tomava 403 e o módulo INTEIRO quebrava (Promise.all
  // sem contatos = Nova Conversa, Grupos, Dashboard, Histórico e Arquivos
  // todos sem dados). Endpoint próprio, com o RBAC certo pra quem realmente
  // usa este módulo (nunca DRIVER/PASSENGER/CONTADOR — mesmo escopo de
  // CENTRAL_COMUNICACAO_ROLES do controller).
  async getContacts(): Promise<{ id: string; name: string; email: string; role: string; tenantId: string | null }[]> {
    const rows: { id: string; name: string; email: string; role: string; tenant_id: string | null }[] =
      await this.convRepo.manager.query(
        `SELECT id, name, email, role, tenant_id FROM users
         WHERE deleted_at IS NULL AND role NOT IN ('DRIVER', 'PASSENGER', 'CONTADOR')
         ORDER BY name ASC LIMIT 1000`,
      );
    return rows.map((r) => ({ id: r.id, name: r.name, email: r.email, role: r.role, tenantId: r.tenant_id }));
  }

  // ─── Configuração (tenant-scoped) ───────────────────────────────────────────

  async getConfiguracao(tenantId: string): Promise<ConfiguracaoCentralComunicacao> {
    return this.resolverConfiguracao(tenantId);
  }

  async atualizarConfiguracao(tenantId: string, dto: AtualizarConfiguracaoComunicacaoDto, requester: Requester): Promise<ConfiguracaoCentralComunicacao> {
    const cfg = await this.resolverConfiguracao(tenantId);
    const campos: (keyof AtualizarConfiguracaoComunicacaoDto)[] = [
      'permitirEntreFranquias', 'permitirAudios', 'permitirImagens', 'permitirArquivos',
      'notificacoesTempoReal', 'somNotificacao', 'alertasPrioritarios',
      'tempoArmazenamentoDias', 'limiteArquivosPorConversa', 'limiteUploadMb',
    ];
    for (const campo of campos) {
      if (dto[campo] !== undefined) (cfg as any)[campo] = dto[campo];
    }
    const saved = await this.configRepo.save(cfg);
    void this.auditLogs.log({
      tenantId, userId: requester.sub, action: 'CONFIGURACAO_ALTERADA', resource: 'configuracoes_central_comunicacao',
      resourceId: tenantId, ip: requester.ip, metadata: { campos: campos.filter((c) => dto[c] !== undefined) },
    });
    return saved;
  }

  private async resolverConfiguracao(tenantId: string): Promise<ConfiguracaoCentralComunicacao> {
    const cfg = await this.configRepo.findOne({ where: { tenantId } });
    if (cfg) return cfg;
    try {
      return await this.configRepo.save(this.configRepo.create({ tenantId }));
    } catch (err) {
      // Mesma corrida de N chamadas simultâneas resolvida em
      // CentralAtendimentoService.resolverConfiguracao — o primeiro tenant a
      // mandar uma mensagem cria a config default, e sob concorrência real
      // (2+ mensagens simultâneas da mesma franquia nova) todos menos um
      // caíam em "duplicate key value violates ...pkey" (tenant_id é PK).
      if ((err as { code?: string }).code === '23505') {
        const vencedora = await this.configRepo.findOne({ where: { tenantId } });
        if (vencedora) return vencedora;
      }
      throw err;
    }
  }

  // Papéis Matriz operam sem franquia (tenantId null) — sem config pra
  // aplicar, nenhuma das 6 regras com efeito real restringe quem já é Matriz.
  private async resolverConfiguracaoRequester(requester: Requester): Promise<ConfiguracaoCentralComunicacao | null> {
    if (ADMIN_ROLES.includes(requester.role as Role) || !requester.tenantId) return null;
    return this.resolverConfiguracao(requester.tenantId);
  }

  // ─── Conversations ────────────────────────────────────────────────────────

  async getMyConversations(userId: string): Promise<any[]> {
    const memberships = await this.memberRepo.find({ where: { userId } });
    if (!memberships.length) return [];

    const convIds = memberships.map(m => m.conversationId);
    const convs = await this.convRepo.find({
      where: { id: In(convIds), isArchived: false },
      order: { lastMessageAt: 'DESC' },
    });

    return Promise.all(convs.map(async (conv) => {
      const members = await this.memberRepo.find({ where: { conversationId: conv.id } });
      const myMembership = memberships.find(m => m.conversationId === conv.id);
      const unreadCount = await this.msgRepo
        .createQueryBuilder('m')
        .where('m.conversation_id = :id', { id: conv.id })
        .andWhere('m.sender_id != :userId', { userId })
        .andWhere(myMembership?.lastReadAt
          ? 'm.created_at > :lastRead'
          : '1=1', { lastRead: myMembership?.lastReadAt })
        .andWhere('m.deleted_at IS NULL')
        .getCount();

      // Conversas DIRECT não têm "name" próprio — a UI precisa saber quem é o
      // outro participante para exibir como título na lista lateral.
      let otherMember: { id: string; name: string } | null = null;
      if (conv.type === ConversationType.DIRECT) {
        const otherId = members.find(m => m.userId !== userId)?.userId;
        if (otherId) {
          const [row] = await this.convRepo.manager.query('SELECT id, name FROM users WHERE id = $1', [otherId]);
          otherMember = row ? { id: row.id, name: row.name } : null;
        }
      }

      return { ...conv, memberCount: members.length, unreadCount, myRole: myMembership?.role, otherMember };
    }));
  }

  async getOrCreateDirect(userId: string, targetUserId: string, requester: Requester): Promise<Conversation> {
    if (userId === targetUserId) throw new BadRequestException('Não é possível conversar consigo mesmo');

    // Look for existing direct conversation between the two users
    const existing = await this.convRepo
      .createQueryBuilder('c')
      .innerJoin('conversation_members', 'cm1', 'cm1.conversation_id = c.id AND cm1.user_id = :u1', { u1: userId })
      .innerJoin('conversation_members', 'cm2', 'cm2.conversation_id = c.id AND cm2.user_id = :u2', { u2: targetUserId })
      .where('c.type = :type', { type: ConversationType.DIRECT })
      .getOne();

    if (existing) return existing;

    // Achado ALTO — "Permitir Comunicação Entre Franquias" era checado só no
    // NovaConversaDialog (client-side, cosmético): a API aceitava a mesma
    // chamada de qualquer jeito. Aplicado aqui de verdade — Matriz sempre
    // pode; franquia com o toggle desligado só inicia DM com Matriz (sem
    // tenant) ou gente do próprio tenant.
    const cfg = await this.resolverConfiguracaoRequester(requester);
    if (cfg && !cfg.permitirEntreFranquias) {
      const [alvo] = await this.convRepo.manager.query('SELECT tenant_id FROM users WHERE id = $1', [targetUserId]);
      const alvoTenantId = alvo?.tenant_id ?? null;
      if (alvoTenantId && alvoTenantId !== requester.tenantId) {
        throw new ForbiddenException('Comunicação entre franquias está desabilitada para a sua operação.');
      }
    }

    const conv = await this.convRepo.save(this.convRepo.create({
      type: ConversationType.DIRECT,
      createdBy: userId,
    }));

    await this.memberRepo.save([
      this.memberRepo.create({ conversationId: conv.id, userId, role: MemberRole.MEMBER }),
      this.memberRepo.create({ conversationId: conv.id, userId: targetUserId, role: MemberRole.MEMBER }),
    ]);

    void this.auditLogs.log({
      tenantId: requester.tenantId ?? undefined, userId: requester.sub, action: 'CONVERSA_CRIADA',
      resource: 'conversations', resourceId: conv.id, ip: requester.ip, metadata: { tipo: 'DIRECT', com: targetUserId },
    });
    this.metrics.recordCentralComunicacaoConversaCriada('DIRECT');
    return conv;
  }

  async createGroup(userId: string, tenantId: string, dto: CreateGroupDto, requester: Requester): Promise<Conversation> {
    const conv = await this.convRepo.save(this.convRepo.create({
      type: ConversationType.GROUP,
      name: dto.name,
      description: dto.description,
      tenantId,
      createdBy: userId,
      permissionMode: dto.permissionMode ?? GroupPermissionMode.TODOS,
    }));

    const allMemberIds = Array.from(new Set([userId, ...dto.memberIds]));
    await this.memberRepo.save(allMemberIds.map(uid => this.memberRepo.create({
      conversationId: conv.id,
      userId: uid,
      role: uid === userId ? MemberRole.ADMIN : MemberRole.MEMBER,
    })));

    await this.addSystemMessage(conv.id, userId, `Grupo "${conv.name}" criado`);
    void this.auditLogs.log({
      tenantId: requester.tenantId ?? undefined, userId: requester.sub, action: 'CONVERSA_CRIADA',
      resource: 'conversations', resourceId: conv.id, ip: requester.ip,
      metadata: { tipo: 'GROUP', nome: conv.name, membros: allMemberIds.length, permissionMode: conv.permissionMode },
    });
    this.metrics.recordCentralComunicacaoConversaCriada('GROUP');
    return conv;
  }

  async createSupportConversation(userId: string, tenantId: string, subject: string): Promise<Conversation> {
    const conv = await this.convRepo.save(this.convRepo.create({
      type: ConversationType.SUPPORT,
      name: `Suporte: ${subject}`,
      tenantId,
      createdBy: userId,
    }));

    await this.memberRepo.save(this.memberRepo.create({
      conversationId: conv.id, userId, role: MemberRole.MEMBER,
    }));

    await this.addSystemMessage(conv.id, userId, `Ticket de suporte aberto: ${subject}`);
    this.metrics.recordCentralComunicacaoConversaCriada('SUPPORT');
    return conv;
  }

  async updateGroup(convId: string, userId: string, dto: UpdateGroupDto): Promise<Conversation> {
    await this.assertAdmin(convId, userId);
    await this.convRepo.update(convId, { ...dto });
    return this.convRepo.findOne({ where: { id: convId } });
  }

  async addMember(convId: string, requesterId: string, newUserId: string): Promise<void> {
    await this.assertAdmin(convId, requesterId);
    const exists = await this.memberRepo.findOne({ where: { conversationId: convId, userId: newUserId } });
    if (exists) throw new BadRequestException('Usuário já é membro');
    await this.memberRepo.save(this.memberRepo.create({ conversationId: convId, userId: newUserId }));
    await this.addSystemMessage(convId, requesterId, `Novo membro adicionado`);
  }

  async removeMember(convId: string, requesterId: string, targetUserId: string): Promise<void> {
    if (requesterId !== targetUserId) await this.assertAdmin(convId, requesterId);
    await this.memberRepo.delete({ conversationId: convId, userId: targetUserId });
    await this.addSystemMessage(convId, requesterId, requesterId === targetUserId ? 'Membro saiu do grupo' : 'Membro removido do grupo');
  }

  async getConversationDetails(convId: string, userId: string): Promise<any> {
    await this.assertMember(convId, userId);
    const conv = await this.convRepo.findOne({ where: { id: convId } });
    if (!conv) throw new NotFoundException('Conversa não encontrada');
    const members = await this.memberRepo.find({ where: { conversationId: convId } });
    return { ...conv, members };
  }

  // ─── Messages ─────────────────────────────────────────────────────────────

  async getMessages(convId: string, userId: string, page = 1, limit = 50): Promise<{ data: Message[]; meta: any }> {
    await this.assertMember(convId, userId);
    const [data, total] = await this.msgRepo.findAndCount({
      where: { conversationId: convId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    await this.markRead(convId, userId);
    const enriched = await this.attachSenderInfo(data.reverse());
    return { data: enriched, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async sendMessage(convId: string, senderId: string, dto: SendMessageDto, requester: Requester): Promise<Message> {
    const membro = await this.memberRepo.findOne({ where: { conversationId: convId, userId: senderId } });
    if (!membro) throw new ForbiddenException('Você não é membro desta conversa');

    // Achado CRÍTICO — permissão de grupo (Todos/Somente Admins/Somente
    // Leitura) era só um rótulo decorativo em localStorage; nada no backend
    // impedia um MEMBER de escrever mesmo com "Somente Leitura" selecionado.
    const conv = await this.convRepo.findOne({ where: { id: convId } });
    if (!conv) throw new NotFoundException('Conversa não encontrada');
    if (conv.type === ConversationType.GROUP && membro.role !== MemberRole.ADMIN) {
      if (conv.permissionMode === GroupPermissionMode.LEITURA) {
        throw new ForbiddenException('Este grupo está configurado como somente leitura — só administradores podem enviar mensagens.');
      }
      if (conv.permissionMode === GroupPermissionMode.ADMINS) {
        throw new ForbiddenException('Este grupo só aceita mensagens de administradores.');
      }
    }

    const cfg = await this.resolverConfiguracaoRequester(requester);
    const tipo = dto.type ?? MessageType.TEXT;
    let sizeBytes: number | undefined;

    if (dto.fileUrl) {
      // Achados CRÍTICOS combinados — nenhum dos dois caminhos (REST e
      // WebSocket) validava CONTEÚDO de anexo (sem magic-bytes, sem
      // antivírus, sem bloqueio de extensão): qualquer coisa passava como
      // "FILE"/"IMAGE". E o limite configurável de MB por tenant nunca era
      // aplicado nem no cliente nem no servidor.
      if (tipo === MessageType.IMAGE && cfg && !cfg.permitirImagens) {
        throw new ForbiddenException('Envio de imagens está desabilitado para esta operação.');
      }
      if (tipo === MessageType.FILE && cfg) {
        const ehAudio = (dto.fileName ?? '').toLowerCase().endsWith('.webm');
        if (ehAudio && !cfg.permitirAudios) throw new ForbiddenException('Envio de áudios está desabilitado para esta operação.');
        if (!ehAudio && !cfg.permitirArquivos) throw new ForbiddenException('Envio de arquivos está desabilitado para esta operação.');
      }

      const maxBytes = (cfg?.limiteUploadMb ?? 10) * 1024 * 1024;
      const validacao = await validateChatAttachment(dto.fileUrl, dto.fileName, maxBytes);
      if (!validacao.valid) throw new BadRequestException(validacao.reason ?? 'Anexo inválido.');
      sizeBytes = validacao.sizeBytes;

      const limiteArquivos = cfg?.limiteArquivosPorConversa ?? 500;
      const totalArquivos = await this.msgRepo.count({ where: { conversationId: convId, type: In([MessageType.IMAGE, MessageType.FILE]), deletedAt: IsNull() } });
      if (totalArquivos >= limiteArquivos) {
        throw new BadRequestException(`Esta conversa atingiu o limite de ${limiteArquivos} arquivos configurado para a operação.`);
      }
    }

    // Gate 8 (2026-09) — Storage Corporativo: SÓ depois de validado (magic
    // bytes/antivírus/tamanho) o anexo é entregue ao StorageService.
    // Provider "local" (padrão — sem quebrar compatibilidade atual) devolve a
    // MESMA data: URL sem tocar em nada; "s3" grava o objeto de verdade num
    // bucket MinIO/R2/S3 e devolve a URL própria — a linha da mensagem para
    // de carregar o blob inteiro.
    let fileUrl = dto.fileUrl;
    let storageProvider: 'local' | 's3' | null = null;
    let storageKey: string | null = null;
    if (dto.fileUrl) {
      const mimeType = /^data:([^;,]+)/.exec(dto.fileUrl)?.[1] ?? 'application/octet-stream';
      const stored = await this.storage.upload({
        dataUrl: dto.fileUrl, fileName: dto.fileName ?? 'arquivo', mimeType, folder: 'central-comunicacao',
      });
      fileUrl = stored.url;
      storageProvider = stored.provider;
      storageKey = stored.key;
    }

    const msg = await this.msgRepo.save(this.msgRepo.create({
      conversationId: convId,
      senderId,
      content: dto.content,
      replyToId: dto.replyToId,
      fileUrl,
      fileName: dto.fileName,
      type: tipo,
      storageProvider,
      storageKey,
    }));

    const preview = dto.content.length > 80 ? dto.content.slice(0, 77) + '…' : dto.content;
    await this.convRepo.update(convId, { lastMessageAt: new Date(), lastMessagePreview: preview });
    await this.markRead(convId, senderId);

    // Histórico se autodenomina "Auditoria completa da comunicação
    // corporativa" na própria UI — cada envio real gera trilha (quem, quando,
    // pra qual conversa), igual ao resto do projeto certificado.
    void this.auditLogs.log({
      tenantId: requester.tenantId ?? undefined, userId: senderId,
      action: dto.fileUrl ? 'ARQUIVO_ENVIADO' : 'MENSAGEM_ENVIADA',
      resource: 'messages', resourceId: msg.id, ip: requester.ip,
      metadata: { conversationId: convId, tipo, tamanhoBytes: sizeBytes },
    });
    this.metrics.recordCentralComunicacaoMensagem(tipo);

    const [enriched] = await this.attachSenderInfo([msg]);
    return enriched;
  }

  // Message não guarda nome/cargo/franquia do remetente — resolve em lote via
  // join manual (evita N+1 por mensagem) para exibir Nome/Cargo/Franquia no chat.
  private async attachSenderInfo(messages: Message[]): Promise<Message[]> {
    if (!messages.length) return messages;
    const senderIds = Array.from(new Set(messages.map(m => m.senderId)));
    const rows: { id: string; name: string; role: string; tenant_id: string | null }[] =
      await this.convRepo.manager.query('SELECT id, name, role, tenant_id FROM users WHERE id = ANY($1)', [senderIds]);
    const byId = new Map(rows.map(r => [r.id, r]));
    return messages.map(m => {
      const info = byId.get(m.senderId);
      return { ...m, senderName: info?.name, senderRole: info?.role, senderTenantId: info?.tenant_id } as Message;
    });
  }

  async editMessage(msgId: string, userId: string, content: string, requester: Requester): Promise<Message> {
    const msg = await this.msgRepo.findOne({ where: { id: msgId, senderId: userId } });
    if (!msg) throw new ForbiddenException('Mensagem não encontrada ou sem permissão');
    await this.msgRepo.update(msgId, { content, isEdited: true, editedAt: new Date() });
    void this.auditLogs.log({
      tenantId: requester.tenantId ?? undefined, userId, action: 'MENSAGEM_EDITADA',
      resource: 'messages', resourceId: msgId, ip: requester.ip, metadata: { conversationId: msg.conversationId },
    });
    return this.msgRepo.findOne({ where: { id: msgId } });
  }

  async deleteMessage(msgId: string, userId: string, requester: Requester): Promise<void> {
    const msg = await this.msgRepo.findOne({ where: { id: msgId } });
    if (!msg) throw new NotFoundException('Mensagem não encontrada');
    if (msg.senderId !== userId) throw new ForbiddenException('Sem permissão');
    const isArquivo = msg.type === MessageType.IMAGE || msg.type === MessageType.FILE;
    // Gate 8 (2026-09) — achado ALTO de storage: "excluir" um anexo só
    // marcava deletedAt e trocava `content` — o `file_url` (hoje base64
    // embutido ou objeto num bucket, até `limiteUploadMb` por mensagem)
    // continuava gravado pra sempre. O frontend já esconde qualquer render de
    // fileUrl assim que deletedAt existe (MessageBubble.tsx checa deletedAt
    // ANTES de fileUrl), então limpar o blob aqui não muda nada visível — só
    // para de vazar espaço em disco (ou objetos órfãos no bucket) a cada
    // "excluir anexo". A LINHA da mensagem continua existindo (auditoria/
    // Histórico preservados), só o conteúdo pesado sai — e o objeto real é
    // apagado do storage externo quando o provider era "s3".
    if (isArquivo) await this.storage.delete(msg.storageProvider, msg.storageKey);
    await this.msgRepo.update(msgId, {
      deletedAt: new Date(), content: 'Mensagem apagada',
      ...(isArquivo ? { fileUrl: null, fileName: null, storageProvider: null, storageKey: null } : {}),
    });
    void this.auditLogs.log({
      tenantId: requester.tenantId ?? undefined, userId, action: isArquivo ? 'ARQUIVO_REMOVIDO' : 'MENSAGEM_REMOVIDA',
      resource: 'messages', resourceId: msgId, ip: requester.ip, metadata: { conversationId: msg.conversationId },
    });
  }

  async markRead(convId: string, userId: string): Promise<void> {
    await this.memberRepo.update({ conversationId: convId, userId }, { lastReadAt: new Date() });
  }

  async getTotalUnread(userId: string): Promise<number> {
    const memberships = await this.memberRepo.find({ where: { userId } });
    let total = 0;
    for (const m of memberships) {
      const count = await this.msgRepo
        .createQueryBuilder('msg')
        .where('msg.conversation_id = :id', { id: m.conversationId })
        .andWhere('msg.sender_id != :userId', { userId })
        .andWhere(m.lastReadAt ? 'msg.created_at > :lr' : '1=1', { lr: m.lastReadAt })
        .andWhere('msg.deleted_at IS NULL')
        .getCount();
      total += count;
    }
    return total;
  }

  // ─── Dashboard (agregação real — nunca amostra de 25 conversas/100 msgs) ──
  // Achado ALTO (Fase 9) — o dashboard do frontend buscava as 25 conversas
  // mais recentes × 100 mensagens cada e agregava NO NAVEGADOR. Uma franquia
  // com mais de 25 conversas ativas, ou uma única conversa bem movimentada,
  // sub-contava "Mensagens Hoje" e todos os 3 gráficos. Agregação real aqui,
  // escopada às MESMAS conversas que o usuário já enxerga (participação —
  // nunca um agregado de rede que vaze mensagem de conversa alheia).
  async dashboard(requester: Requester, periodo: PeriodoDashboard = '30 Dias'): Promise<any> {
    const userId = requester.sub;
    const requesterTenantId = requester.tenantId;
    const memberships = await this.memberRepo.find({ where: { userId } });
    const convIds = memberships.map((m) => m.conversationId);
    if (!convIds.length) {
      return { periodo, indicadores: { mensagensHoje: 0, arquivosCompartilhados: 0 }, serie: [], porDepartamento: [], porFranquia: [], porColaborador: [] };
    }

    const inicioHoje = new Date(); inicioHoje.setHours(0, 0, 0, 0);
    const janela = JANELA_DIAS[periodo] ?? 30;
    const inicioJanela = new Date(Date.now() - janela * 86400000);
    const trunc = periodo === 'Hoje' ? 'hour' : janela <= 30 ? 'day' : janela <= 90 ? 'week' : 'month';

    const base = () => this.msgRepo.createQueryBuilder('m')
      .where('m.conversation_id IN (:...convIds)', { convIds })
      .andWhere('m.deleted_at IS NULL');

    const [mensagensHoje, arquivosCompartilhados, serieRows, porTipoArquivo] = await Promise.all([
      base().andWhere('m.created_at >= :hoje', { hoje: inicioHoje }).getCount(),
      base().andWhere("m.type IN ('IMAGE','FILE')").getCount(),
      base().andWhere('m.created_at >= :ini', { ini: inicioJanela })
        .select(`date_trunc('${trunc}', m.created_at)`, 'bucket').addSelect('COUNT(*)', 'total')
        .groupBy('bucket').orderBy('bucket', 'ASC').getRawMany(),
      base().andWhere("m.type IN ('IMAGE','FILE')").select('m.type', 'tipo').addSelect('COUNT(*)', 'total').groupBy('m.type').getRawMany(),
    ]);

    // Por departamento (grupo) — quantas mensagens em cada GROUP que o usuário é membro.
    const porDepartamento = await this.msgRepo.createQueryBuilder('m')
      .innerJoin(Conversation, 'c', 'c.id = m.conversation_id AND c.type = :grp', { grp: ConversationType.GROUP })
      .where('m.conversation_id IN (:...convIds)', { convIds })
      .andWhere('m.deleted_at IS NULL').andWhere('m.created_at >= :ini', { ini: inicioJanela })
      .select('c.name', 'nome').addSelect('COUNT(*)', 'total').groupBy('c.name').orderBy('total', 'DESC').limit(10).getRawMany();

    // Por franquia do remetente — join com users.tenant_id (mensagem não guarda tenant próprio).
    const porFranquiaRaw: { tenant_id: string | null; total: string }[] = await this.convRepo.manager.query(
      `SELECT u.tenant_id, COUNT(*)::int AS total
       FROM messages m JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = ANY($1) AND m.deleted_at IS NULL AND m.created_at >= $2
       GROUP BY u.tenant_id ORDER BY total DESC LIMIT 10`,
      [convIds, inicioJanela],
    );

    // Colaboradores mais ativos DA PRÓPRIA FRANQUIA — só quando o requester
    // tem tenant (visão de franquia); Matriz usa porFranquia acima em vez
    // disso (o card "Atividade das Franquias" já cobre o caso dela).
    const porColaboradorRaw: { nome: string; total: string }[] = requesterTenantId
      ? await this.convRepo.manager.query(
        `SELECT u.name AS nome, COUNT(*)::int AS total
         FROM messages m JOIN users u ON u.id = m.sender_id
         WHERE m.conversation_id = ANY($1) AND m.deleted_at IS NULL AND m.created_at >= $2 AND u.tenant_id = $3
         GROUP BY u.name ORDER BY total DESC LIMIT 10`,
        [convIds, inicioJanela, requesterTenantId],
      )
      : [];

    const fmtBucket = (d: Date): string => {
      if (trunc === 'hour') return `${String(d.getHours()).padStart(2, '0')}h`;
      if (trunc === 'month') return d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    };

    // Rastreabilidade de acesso — o dashboard agrega mensagens/departamentos/
    // franquias reais; mesmo padrão já aplicado na Central de Atendimento
    // (Fase 6/13 do gate de hardening).
    void this.auditLogs.log({
      tenantId: requester.tenantId ?? undefined, userId, action: 'DASHBOARD_CONSULTADO',
      resource: 'central_comunicacao_dashboard', ip: requester.ip, metadata: { periodo },
    });

    return {
      periodo,
      indicadores: { mensagensHoje, arquivosCompartilhados },
      serie: serieRows.map((r: any) => ({ label: fmtBucket(new Date(r.bucket)), value: Number(r.total) })),
      porDepartamento: porDepartamento.map((r: any) => ({ nome: r.nome ?? 'Grupo', total: Number(r.total) })),
      porFranquia: porFranquiaRaw.map((r) => ({ tenantId: r.tenant_id, total: Number(r.total) })),
      porColaborador: porColaboradorRaw.map((r) => ({ nome: r.nome, total: Number(r.total) })),
      porTipoArquivo: porTipoArquivo.map((r: any) => ({ tipo: r.tipo, total: Number(r.total) })),
    };
  }

  // ─── Histórico / Arquivos (busca paginada, real — nunca "buscar tudo e
  // paginar no navegador") ────────────────────────────────────────────────
  async buscarMensagens(requester: Requester, query: BuscarMensagensQueryDto): Promise<{ data: any[]; meta: any }> {
    const userId = requester.sub;
    const memberships = await this.memberRepo.find({ where: { userId } });
    const convIds = memberships.map((m) => m.conversationId);
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 15)));
    if (!convIds.length) return { data: [], meta: { total: 0, page, limit, totalPages: 0 } };

    const qb = this.msgRepo.createQueryBuilder('m')
      .where('m.conversation_id IN (:...convIds)', { convIds })
      .andWhere('m.deleted_at IS NULL');

    if (query.usuarioId) qb.andWhere('m.sender_id = :uid', { uid: query.usuarioId });
    if (query.conversaId) qb.andWhere('m.conversation_id = :cid', { cid: query.conversaId });
    if (query.tipo) qb.andWhere('m.type = :tipo', { tipo: query.tipo });
    if (query.apenasAnexos) qb.andWhere("m.type IN ('IMAGE','FILE')");
    if (query.periodo && query.periodo !== 'Todos') {
      const dias: Record<string, number> = { 'Hoje': 1, '7 Dias': 7, '30 Dias': 30, '90 Dias': 90 };
      const limite = new Date(Date.now() - (dias[query.periodo] ?? 30) * 86400000);
      qb.andWhere('m.created_at >= :limite', { limite });
    }

    const total = await qb.getCount();
    const rows = await qb.orderBy('m.created_at', 'DESC').skip((page - 1) * limit).take(limit).getMany();

    const enriched = await this.attachSenderInfo(rows);
    const convIdsPagina = Array.from(new Set(rows.map((r) => r.conversationId)));
    const conversasPagina = convIdsPagina.length
      ? await this.convRepo.find({ where: { id: In(convIdsPagina) }, select: { id: true, name: true, type: true } })
      : [];
    const convById = new Map(conversasPagina.map((c) => [c.id, c]));

    const data = enriched.map((m) => ({
      ...m,
      conversaNome: convById.get(m.conversationId)?.name ?? null,
      conversaTipo: convById.get(m.conversationId)?.type ?? null,
    }));

    // Histórico se autodenomina "Auditoria completa da comunicação
    // corporativa" na própria UI — a consulta em si também vira trilha
    // (quem viu o quê, com qual filtro), mesmo padrão de DASHBOARD_CONSULTADO.
    void this.auditLogs.log({
      tenantId: requester.tenantId ?? undefined, userId, action: 'HISTORICO_CONSULTADO',
      resource: 'messages', ip: requester.ip,
      metadata: { total, page, limit, filtros: Object.keys(query).filter((k) => (query as any)[k] !== undefined) },
    });

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async assertMember(convId: string, userId: string): Promise<void> {
    const m = await this.memberRepo.findOne({ where: { conversationId: convId, userId } });
    if (!m) throw new ForbiddenException('Você não é membro desta conversa');
  }

  // Certificação de produção (Gestão Operacional — achado real, mesma classe
  // do IDOR de WebSocket do EventsGateway): MessagingGateway.handleTyping()
  // broadcastava pra `conv:<id>` sem checar se o emissor é de fato membro —
  // um socket autenticado conseguia injetar um indicador "digitando" falso em
  // QUALQUER conversationId, mesmo sem nunca ter dado `chat.join` nela.
  // Versão leve de assertMember() (sem carregar a conversa inteira) pro
  // gateway poder checar antes de emitir um evento efêmero de baixo custo.
  async isMember(convId: string, userId: string): Promise<boolean> {
    const m = await this.memberRepo.findOne({ where: { conversationId: convId, userId } });
    return !!m;
  }

  private async assertAdmin(convId: string, userId: string): Promise<void> {
    const m = await this.memberRepo.findOne({ where: { conversationId: convId, userId } });
    if (!m || m.role !== MemberRole.ADMIN) throw new ForbiddenException('Apenas admins podem realizar esta ação');
  }

  private async addSystemMessage(convId: string, senderId: string, text: string): Promise<void> {
    await this.msgRepo.save(this.msgRepo.create({
      conversationId: convId, senderId, content: text, type: 'SYSTEM' as any,
    }));
  }
}
