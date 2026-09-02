import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull } from 'typeorm';
import { Conversation, ConversationType } from './entities/conversation.entity';
import { ConversationMember, MemberRole } from './entities/conversation-member.entity';
import { Message, MessageType } from './entities/message.entity';
import { CreateGroupDto, SendMessageDto, UpdateGroupDto } from './dto/messaging.dto';

@Injectable()
export class MessagingService {
  constructor(
    @InjectRepository(Conversation) private readonly convRepo: Repository<Conversation>,
    @InjectRepository(ConversationMember) private readonly memberRepo: Repository<ConversationMember>,
    @InjectRepository(Message) private readonly msgRepo: Repository<Message>,
  ) {}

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

  async getOrCreateDirect(userId: string, targetUserId: string): Promise<Conversation> {
    if (userId === targetUserId) throw new BadRequestException('Não é possível conversar consigo mesmo');

    // Look for existing direct conversation between the two users
    const existing = await this.convRepo
      .createQueryBuilder('c')
      .innerJoin('conversation_members', 'cm1', 'cm1.conversation_id = c.id AND cm1.user_id = :u1', { u1: userId })
      .innerJoin('conversation_members', 'cm2', 'cm2.conversation_id = c.id AND cm2.user_id = :u2', { u2: targetUserId })
      .where('c.type = :type', { type: ConversationType.DIRECT })
      .getOne();

    if (existing) return existing;

    const conv = await this.convRepo.save(this.convRepo.create({
      type: ConversationType.DIRECT,
      createdBy: userId,
    }));

    await this.memberRepo.save([
      this.memberRepo.create({ conversationId: conv.id, userId, role: MemberRole.MEMBER }),
      this.memberRepo.create({ conversationId: conv.id, userId: targetUserId, role: MemberRole.MEMBER }),
    ]);

    return conv;
  }

  async createGroup(userId: string, tenantId: string, dto: CreateGroupDto): Promise<Conversation> {
    const conv = await this.convRepo.save(this.convRepo.create({
      type: ConversationType.GROUP,
      name: dto.name,
      description: dto.description,
      tenantId,
      createdBy: userId,
    }));

    const allMemberIds = Array.from(new Set([userId, ...dto.memberIds]));
    await this.memberRepo.save(allMemberIds.map(uid => this.memberRepo.create({
      conversationId: conv.id,
      userId: uid,
      role: uid === userId ? MemberRole.ADMIN : MemberRole.MEMBER,
    })));

    await this.addSystemMessage(conv.id, userId, `Grupo "${conv.name}" criado`);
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

  async sendMessage(convId: string, senderId: string, dto: SendMessageDto): Promise<Message> {
    await this.assertMember(convId, senderId);

    const msg = await this.msgRepo.save(this.msgRepo.create({
      conversationId: convId,
      senderId,
      content: dto.content,
      replyToId: dto.replyToId,
      fileUrl: dto.fileUrl,
      fileName: dto.fileName,
      type: dto.type ?? MessageType.TEXT,
    }));

    const preview = dto.content.length > 80 ? dto.content.slice(0, 77) + '…' : dto.content;
    await this.convRepo.update(convId, { lastMessageAt: new Date(), lastMessagePreview: preview });
    await this.markRead(convId, senderId);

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

  async editMessage(msgId: string, userId: string, content: string): Promise<Message> {
    const msg = await this.msgRepo.findOne({ where: { id: msgId, senderId: userId } });
    if (!msg) throw new ForbiddenException('Mensagem não encontrada ou sem permissão');
    await this.msgRepo.update(msgId, { content, isEdited: true, editedAt: new Date() });
    return this.msgRepo.findOne({ where: { id: msgId } });
  }

  async deleteMessage(msgId: string, userId: string): Promise<void> {
    const msg = await this.msgRepo.findOne({ where: { id: msgId } });
    if (!msg) throw new NotFoundException('Mensagem não encontrada');
    if (msg.senderId !== userId) throw new ForbiddenException('Sem permissão');
    await this.msgRepo.update(msgId, { deletedAt: new Date(), content: 'Mensagem apagada' });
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
