import {
  WebSocketGateway, WebSocketServer, SubscribeMessage,
  OnGatewayConnection, OnGatewayDisconnect,
  ConnectedSocket, MessageBody, WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { MessagingService } from './messaging.service';
import { getAllowedOrigins } from '../common/utils/cors-origins.util';
import { MetricsService } from '../observability/metrics.service';

interface JwtPayload { sub: string; email: string; role: string; tenantId?: string; name?: string }

// P7/P9 (hardening): CORS aberto (`*`) combinado com `credentials: true` era
// um achado de segurança real (doc/SECURITY.md §22) — agora usa a mesma
// allowlist do CORS HTTP.
@WebSocketGateway({
  cors: { origin: getAllowedOrigins(), credentials: true },
  namespace: '/chat',
  transports: ['websocket', 'polling'],
})
export class MessagingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(MessagingGateway.name);
  private readonly typingTimers = new Map<string, NodeJS.Timeout>();
  // userId -> nº de sockets ativos (mesma pessoa pode ter mais de uma aba aberta)
  private readonly onlineCounts = new Map<string, number>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly messagingService: MessagingService,
    private readonly metricsService: MetricsService,
  ) {}

  async handleConnection(client: Socket) {
    const payload = this.verifyToken(client);
    if (!payload) { client.disconnect(); return; }

    this.metricsService.recordWebsocketConnection('chat');
    client.data = { userId: payload.sub, tenantId: payload.tenantId, name: payload.name ?? payload.email };
    await client.join(`user:${payload.sub}`);
    if (payload.tenantId) await client.join(`tenant:${payload.tenantId}`);

    // Auto-join all conversation rooms — nunca deve derrubar a conexão (ou o servidor) se falhar
    try {
      const convs = await this.messagingService.getMyConversations(payload.sub);
      for (const c of convs) await client.join(`conv:${c.id}`);
    } catch (err) {
      this.logger.error(`[chat connect] falha ao carregar conversas de user=${payload.sub}: ${err.message}`);
    }

    this.onlineCounts.set(payload.sub, (this.onlineCounts.get(payload.sub) ?? 0) + 1);
    if (this.onlineCounts.get(payload.sub) === 1) {
      this.server.emit('presence.update', { userId: payload.sub, online: true });
    }

    this.logger.log(`[chat connect] user=${payload.sub}`);
    client.emit('chat.connected', { userId: payload.sub });
  }

  handleDisconnect(client: Socket) {
    const userId = client.data?.userId;
    if (userId) {
      const remaining = (this.onlineCounts.get(userId) ?? 1) - 1;
      if (remaining <= 0) {
        this.onlineCounts.delete(userId);
        this.server.emit('presence.update', { userId, online: false });
      } else {
        this.onlineCounts.set(userId, remaining);
      }
    }
    this.logger.log(`[chat disconnect] user=${userId}`);
  }

  @SubscribeMessage('presence.snapshot')
  handlePresenceSnapshot() {
    return { success: true, data: { onlineUserIds: Array.from(this.onlineCounts.keys()) } };
  }

  // ─── Join a conversation room ─────────────────────────────────────────

  @SubscribeMessage('chat.join')
  async handleJoin(@ConnectedSocket() client: Socket, @MessageBody() payload: { conversationId: string }) {
    const { userId } = client.data;
    try {
      await this.messagingService.getConversationDetails(payload.conversationId, userId);
      await client.join(`conv:${payload.conversationId}`);
      client.emit('chat.joined', { conversationId: payload.conversationId });
    } catch {
      throw new WsException('Sem permissão para esta conversa');
    }
  }

  // ─── Send a message ───────────────────────────────────────────────────

  @SubscribeMessage('chat.send')
  async handleSend(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: {
      conversationId: string; content: string; replyToId?: string;
      fileUrl?: string; fileName?: string; type?: 'TEXT' | 'IMAGE' | 'FILE';
    },
  ) {
    const { userId } = client.data;
    if (!payload.content?.trim() && !payload.fileUrl) throw new WsException('Mensagem vazia');

    const msg = await this.messagingService.sendMessage(payload.conversationId, userId, {
      content: payload.content?.trim() || payload.fileName || 'Arquivo',
      replyToId: payload.replyToId,
      fileUrl: payload.fileUrl,
      fileName: payload.fileName,
      type: payload.type as any,
    });

    this.server.to(`conv:${payload.conversationId}`).emit('chat.message', msg);
    return { success: true, data: msg };
  }

  // ─── Typing indicator ─────────────────────────────────────────────────

  @SubscribeMessage('chat.typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId: string; isTyping: boolean },
  ) {
    const { userId, name } = client.data;
    const key = `${userId}:${payload.conversationId}`;

    // Clear previous timer
    const existing = this.typingTimers.get(key);
    if (existing) clearTimeout(existing);

    client.to(`conv:${payload.conversationId}`).emit('chat.typing', {
      userId, name, conversationId: payload.conversationId, isTyping: payload.isTyping,
    });

    if (payload.isTyping) {
      // Auto-clear after 3s if no update
      const timer = setTimeout(() => {
        client.to(`conv:${payload.conversationId}`).emit('chat.typing', {
          userId, name, conversationId: payload.conversationId, isTyping: false,
        });
        this.typingTimers.delete(key);
      }, 3000);
      this.typingTimers.set(key, timer);
    }
  }

  // ─── Mark read ────────────────────────────────────────────────────────

  @SubscribeMessage('chat.read')
  async handleRead(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId: string },
  ) {
    await this.messagingService.markRead(payload.conversationId, client.data.userId);
    client.emit('chat.read.ack', { conversationId: payload.conversationId });
  }

  // ─── Server-side emitter (called from REST after send) ────────────────

  broadcastMessage(conversationId: string, msg: any) {
    this.server.to(`conv:${conversationId}`).emit('chat.message', msg);
  }

  // ─── Private ──────────────────────────────────────────────────────────

  private verifyToken(client: Socket): JwtPayload | null {
    const raw = (client.handshake.auth as any)?.token ??
      client.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');
    if (!raw) return null;
    try {
      return this.jwtService.verify<JwtPayload>(raw, { secret: this.configService.get('JWT_SECRET') });
    } catch { return null; }
  }
}
