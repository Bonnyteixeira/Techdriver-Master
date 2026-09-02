import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { WsException } from '@nestjs/websockets';
import { MessagingGateway } from './messaging.gateway';
import { MessagingService } from './messaging.service';
import { MetricsService } from '../observability/metrics.service';
import { WsRateLimiterService } from '../common/websocket/ws-rate-limiter.service';

// Certificação de produção (Gestão Operacional — achado real): chat.typing
// era a única rota mutável deste gateway sem checagem de participação —
// broadcastava um "digitando" falso em QUALQUER conversationId, mesmo sem o
// emissor ser membro. chat.join/chat.send já validam via
// MessagingService.assertMember/getConversationDetails.

const mockMessagingService = {
  isMember: jest.fn(),
  getConversationDetails: jest.fn(),
  sendMessage: jest.fn(),
  markRead: jest.fn(),
};
const mockMetricsService = { recordWebsocketConnection: jest.fn() };
const mockJwtService = { verify: jest.fn() };
const mockConfigService = { get: jest.fn().mockReturnValue('segredo') };
const mockWsRateLimiter = { permitir: jest.fn().mockResolvedValue(true) };

function makeClient(data: Record<string, any>) {
  return {
    id: 'socket-1',
    data,
    join: jest.fn(),
    to: jest.fn().mockReturnValue({ emit: jest.fn() }),
    emit: jest.fn(),
    handshake: { auth: {}, headers: {} },
  } as any;
}

describe('MessagingGateway — chat.typing exige participação (achado real)', () => {
  let gateway: MessagingGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagingGateway,
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: MessagingService, useValue: mockMessagingService },
        { provide: MetricsService, useValue: mockMetricsService },
        { provide: WsRateLimiterService, useValue: mockWsRateLimiter },
      ],
    }).compile();

    gateway = module.get(MessagingGateway);
    (gateway as any).server = { to: jest.fn().mockReturnValue({ emit: jest.fn() }), emit: jest.fn() };
    jest.clearAllMocks();
    mockWsRateLimiter.permitir.mockResolvedValue(true);
  });

  it('rejeita chat.typing quando o emissor não é membro da conversa (injeção de indicador falso)', async () => {
    mockMessagingService.isMember.mockResolvedValue(false);
    const client = makeClient({ userId: 'user-atacante', name: 'Atacante' });

    await expect(gateway.handleTyping(client, { conversationId: 'conv-alheia', isTyping: true })).rejects.toThrow(WsException);
    expect(client.to).not.toHaveBeenCalled();
  });

  it('permite chat.typing quando o emissor é membro real da conversa', async () => {
    jest.useFakeTimers();
    mockMessagingService.isMember.mockResolvedValue(true);
    const client = makeClient({ userId: 'user-1', name: 'Fulano' });

    await gateway.handleTyping(client, { conversationId: 'conv-1', isTyping: true });

    expect(client.to).toHaveBeenCalledWith('conv:conv-1');
    jest.runOnlyPendingTimers(); // limpa o setTimeout de auto-clear (3s) sem esperar de verdade
    jest.useRealTimers();
  });

  // Certificação de produção (Gestão Operacional — 3ª passada, achado
  // explicitamente cobrado: rate limiting por evento de WebSocket).
  describe('rate limiting por evento (achado cobrado — implementado nesta passada)', () => {
    it('chat.send rejeita quando o limiter reporta limite excedido', async () => {
      mockWsRateLimiter.permitir.mockResolvedValue(false);
      const client = makeClient({ userId: 'user-1' });

      await expect(
        gateway.handleSend(client, { conversationId: 'conv-1', content: 'oi' }),
      ).rejects.toThrow(WsException);
      expect(mockMessagingService.sendMessage).not.toHaveBeenCalled();
    });

    it('chat.send consulta o limiter com a chave (userId:evento) certa', async () => {
      mockMessagingService.sendMessage.mockResolvedValue({ id: 'msg-1' });
      const client = makeClient({ userId: 'user-1' });

      await gateway.handleSend(client, { conversationId: 'conv-1', content: 'oi' });

      expect(mockWsRateLimiter.permitir).toHaveBeenCalledWith('user-1:chat.send', 30, 60);
    });

    it('chat.typing rejeita quando o limiter reporta limite excedido, sem sequer consultar participação', async () => {
      mockWsRateLimiter.permitir.mockResolvedValue(false);
      const client = makeClient({ userId: 'user-1', name: 'Fulano' });

      await expect(gateway.handleTyping(client, { conversationId: 'conv-1', isTyping: true })).rejects.toThrow(WsException);
      expect(mockMessagingService.isMember).not.toHaveBeenCalled();
    });

    it('chat.read rejeita quando o limiter reporta limite excedido', async () => {
      mockWsRateLimiter.permitir.mockResolvedValue(false);
      const client = makeClient({ userId: 'user-1' });

      await expect(gateway.handleRead(client, { conversationId: 'conv-1' })).rejects.toThrow(WsException);
      expect(mockMessagingService.markRead).not.toHaveBeenCalled();
    });
  });

  // Certificação de produção (Gestão Operacional — 3ª passada, achado real):
  // o limite de 4000 caracteres já existia no DTO REST (MessagingDto), mas
  // chat.send — o caminho de tempo real que os clientes de fato usam —
  // aceitava content de qualquer tamanho direto pro banco e pro broadcast.
  describe('chat.send — limite de tamanho de payload (achado real)', () => {
    it('rejeita content acima de 4000 caracteres', async () => {
      const client = makeClient({ userId: 'user-1' });
      await expect(
        gateway.handleSend(client, { conversationId: 'conv-1', content: 'x'.repeat(4001) }),
      ).rejects.toThrow(WsException);
      expect(mockMessagingService.sendMessage).not.toHaveBeenCalled();
    });

    it('rejeita fileName acima de 255 caracteres', async () => {
      const client = makeClient({ userId: 'user-1' });
      await expect(
        gateway.handleSend(client, { conversationId: 'conv-1', content: '', fileUrl: 'http://x', fileName: 'a'.repeat(256) }),
      ).rejects.toThrow(WsException);
    });

    it('rejeita fileUrl acima de 2048 caracteres', async () => {
      const client = makeClient({ userId: 'user-1' });
      await expect(
        gateway.handleSend(client, { conversationId: 'conv-1', content: '', fileUrl: 'http://x/' + 'a'.repeat(2048) }),
      ).rejects.toThrow(WsException);
    });

    it('aceita content dentro do limite', async () => {
      mockMessagingService.sendMessage.mockResolvedValue({ id: 'msg-1' });
      const client = makeClient({ userId: 'user-1' });
      await gateway.handleSend(client, { conversationId: 'conv-1', content: 'x'.repeat(4000) });
      expect(mockMessagingService.sendMessage).toHaveBeenCalled();
    });
  });
});
