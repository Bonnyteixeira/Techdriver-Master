import { executarComContexto } from '../common/rls/rls-context';
import { contextoDoUsuario } from '../common/rls/rls.interceptor';
import { accessDoHandshake } from '../auth/session-cookies';
import {
  WebSocketGateway, WebSocketServer, SubscribeMessage,
  OnGatewayConnection, OnGatewayDisconnect,
  ConnectedSocket, MessageBody, WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Logger, UseInterceptors } from '@nestjs/common';
import { RlsInterceptor } from '../common/rls/rls.interceptor';
import { MessagingService } from './messaging.service';
import { getAllowedOrigins } from '../common/utils/cors-origins.util';
import { MetricsService } from '../observability/metrics.service';
import { WsRateLimiterService } from '../common/websocket/ws-rate-limiter.service';

interface JwtPayload { sub: string; email: string; role: string; tenantId?: string; name?: string }

// P7/P9 (hardening): CORS aberto (`*`) combinado com `credentials: true` era
// um achado de segurança real (doc/SECURITY.md §22) — agora usa a mesma
// allowlist do CORS HTTP.
//
// Auditoria Central de Comunicação (2026-09) — achado CRÍTICO: o limite
// anterior (64KB) foi calibrado pensando só em `content` (texto, já capado em
// 4000 chars no handler) — mas ESTE é o caminho real que o Composer usa pra
// anexar imagem/arquivo/áudio (base64 embutido em `fileUrl`, até 8MB
// documentado na tela Configurações). 64KB de frame Socket.IO rejeitava
// qualquer anexo de verdade antes mesmo de chegar em handleSend — a feature
// de anexo do chat estava inteira quebrada em produção. 16MB dá folga pro
// pior caso (10MB de arquivo × ~4/3 de inflação do base64 + envelope JSON).
@WebSocketGateway({
  cors: { origin: getAllowedOrigins(), credentials: true },
  namespace: '/chat',
  transports: ['websocket', 'polling'],
  maxHttpBufferSize: 16 * 1024 * 1024,
})
// RLS: interceptor global não alcança gateway WebSocket (ver EventsGateway) —
// declarado aqui para os handlers de mensagem; o connect já declara o seu.
@UseInterceptors(RlsInterceptor)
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
    private readonly wsRateLimiter: WsRateLimiterService,
  ) {}

  // Certificação de produção (Gestão Operacional — 3ª passada): mesmo padrão
  // de rate limit distribuído (Redis) já aplicado em events.gateway.ts —
  // ver comentário de WsRateLimiterService pra justificativa.
  private async assertDentroDoLimite(userId: string | undefined, evento: string, limite: number, janelaSegundos: number): Promise<void> {
    if (!userId) return;
    const permitido = await this.wsRateLimiter.permitir(`${userId}:${evento}`, limite, janelaSegundos);
    if (!permitido) throw new WsException(`Muitas requisições — aguarde antes de tentar "${evento}" novamente.`);
  }

  async handleConnection(client: Socket) {
    const payload = this.verifyToken(client);
    if (!payload) { client.disconnect(); return; }

    this.metricsService.recordWebsocketConnection('chat');
    client.data = { userId: payload.sub, tenantId: payload.tenantId, role: payload.role, name: payload.name ?? payload.email };
    await client.join(`user:${payload.sub}`);
    if (payload.tenantId) await client.join(`tenant:${payload.tenantId}`);

    // Auto-join all conversation rooms — nunca deve derrubar a conexão (ou o servidor) se falhar
    try {
      // RLS Fase C: fora do pipeline de interceptors — declara o contexto do papel.
      const ctx = contextoDoUsuario({ role: payload.role, tenantId: payload.tenantId, sub: payload.sub }, 'ws:chat.connect')
        ?? { tipo: 'indefinido' as const, origem: 'ws:chat.connect' };
      const convs = await executarComContexto(ctx, () => this.messagingService.getMyConversations(payload.sub));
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
      // Gate 8 (2026-09) — achado BAIXO: timers de "digitando" pendentes deste
      // usuário ficavam no Map até o próprio setTimeout disparar (no máximo
      // 3s depois) — nunca cresciam sem limite, mas um usuário desconectado
      // não devia deixar timer nenhum agendado. Limpa na desconexão em vez de
      // esperar o timer se auto-resolver.
      for (const [key, timer] of this.typingTimers) {
        if (key.startsWith(`${userId}:`)) {
          clearTimeout(timer);
          this.typingTimers.delete(key);
        }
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
    await this.assertDentroDoLimite(userId, 'chat.join', 30, 60);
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
    const { userId, tenantId, role } = client.data;
    await this.assertDentroDoLimite(userId, 'chat.send', 30, 60);
    if (!payload.content?.trim() && !payload.fileUrl) throw new WsException('Mensagem vazia');
    // Certificação de produção (Gestão Operacional — 3ª passada, achado real
    // — mesma classe de bug do GO-04 revisitada): content de qualquer
    // tamanho ia direto pro banco (coluna `text`, sem limite) e pro broadcast.
    if (payload.content && payload.content.length > 4000) throw new WsException('Mensagem excede o tamanho máximo (4000 caracteres)');
    if (payload.fileName && payload.fileName.length > 255) throw new WsException('Nome de arquivo excede o tamanho máximo');
    // O tamanho/segurança real do anexo (magic bytes, antivírus, limite de MB
    // por tenant) é responsabilidade de MessagingService.sendMessage() — o
    // MESMO caminho que o REST usa (achado CRÍTICO: nenhum dos dois validava
    // conteúdo de anexo antes desta correção). ForbiddenException/
    // BadRequestException do service viram WsException aqui.
    let msg;
    try {
      msg = await this.messagingService.sendMessage(payload.conversationId, userId, {
        content: payload.content?.trim() || payload.fileName || 'Arquivo',
        replyToId: payload.replyToId,
        fileUrl: payload.fileUrl,
        fileName: payload.fileName,
        type: payload.type as any,
      }, { sub: userId, role, tenantId, ip: (client.handshake.address as string) || undefined });
    } catch (err) {
      // Rótulo fixo (nunca a mensagem de erro crua) — evita explosão de
      // cardinalidade no Prometheus com texto livre vindo do usuário/arquivo.
      if (payload.fileUrl) this.metricsService.recordCentralComunicacaoUploadRejeitado('anexo_invalido');
      throw new WsException((err as Error).message ?? 'Não foi possível enviar a mensagem');
    }

    this.server.to(`conv:${payload.conversationId}`).emit('chat.message', msg);
    return { success: true, data: msg };
  }

  // ─── Typing indicator ─────────────────────────────────────────────────

  @SubscribeMessage('chat.typing')
  async handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId: string; isTyping: boolean },
  ) {
    const { userId, name } = client.data;
    await this.assertDentroDoLimite(userId, 'chat.typing', 60, 60);

    // Certificação de produção (Gestão Operacional — achado real): esta era a
    // única rota mutável deste gateway sem checagem de participação — um
    // socket autenticado conseguia injetar um "digitando" falso em qualquer
    // conversationId, mesmo sem ser membro (chat.join/chat.send/chat.read já
    // validam via assertMember/markRead com WHERE composto).
    if (!(await this.messagingService.isMember(payload?.conversationId, userId))) {
      throw new WsException('Você não é membro desta conversa');
    }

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
    await this.assertDentroDoLimite(client.data?.userId, 'chat.read', 60, 60);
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
      client.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '') ??
      // Painel: token só no cookie HttpOnly — o navegador o envia no handshake
      // da mesma origem (nginx faz proxy de /socket.io). Ver auth/session-cookies.ts.
      accessDoHandshake(client.handshake.headers?.cookie);
    if (!raw) return null;
    try {
      return this.jwtService.verify<JwtPayload>(raw, { secret: this.configService.get('JWT_SECRET') });
    } catch { return null; }
  }
}
