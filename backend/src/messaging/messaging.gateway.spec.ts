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
  getMyConversations: jest.fn(),
};
const mockMetricsService = { recordWebsocketConnection: jest.fn(), recordCentralComunicacaoUploadRejeitado: jest.fn() };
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
    handshake: { auth: { token: 'token-fake' }, headers: {} },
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
    mockMessagingService.getConversationDetails.mockResolvedValue({ id: 'conv-1' });
  });

  describe('handleConnection / handleDisconnect / presence', () => {
    it('autentica via header Authorization quando handshake.auth.token está ausente', async () => {
      mockJwtService.verify.mockReturnValue({ sub: 'user-1', email: 'u@x.com', role: 'MANAGER' });
      mockMessagingService.getMyConversations.mockResolvedValue([]);
      const client = makeClient({});
      client.handshake = { auth: {}, headers: { authorization: 'Bearer token-do-header' } };
      await gateway.handleConnection(client);
      expect(mockJwtService.verify).toHaveBeenCalledWith('token-do-header', expect.anything());
      expect(client.data.userId).toBe('user-1');
    });

    it('sem token nenhum (nem auth nem header): desconecta sem chamar jwtService.verify', async () => {
      const client = makeClient({});
      client.handshake = { auth: {}, headers: {} };
      client.disconnect = jest.fn();
      await gateway.handleConnection(client);
      expect(mockJwtService.verify).not.toHaveBeenCalled();
      expect(client.disconnect).toHaveBeenCalled();
    });

    it('token inválido: desconecta sem montar client.data', async () => {
      mockJwtService.verify.mockImplementation(() => { throw new Error('expirado'); });
      const client = makeClient({});
      client.disconnect = jest.fn();
      await gateway.handleConnection(client);
      expect(client.disconnect).toHaveBeenCalled();
      expect(client.emit).not.toHaveBeenCalledWith('chat.connected', expect.anything());
    });

    it('token válido: entra nas salas, auto-join das conversas e emite presence.update na 1ª conexão', async () => {
      mockJwtService.verify.mockReturnValue({ sub: 'user-1', email: 'u@x.com', role: 'TENANT_ADMIN', tenantId: 'tenant-A', name: 'Ana' });
      mockMessagingService.getMyConversations.mockResolvedValue([{ id: 'conv-1' }, { id: 'conv-2' }]);
      const client = makeClient({});
      await gateway.handleConnection(client);
      expect(client.join).toHaveBeenCalledWith('user:user-1');
      expect(client.join).toHaveBeenCalledWith('tenant:tenant-A');
      expect(client.join).toHaveBeenCalledWith('conv:conv-1');
      expect(client.join).toHaveBeenCalledWith('conv:conv-2');
      expect((gateway as any).server.emit).toHaveBeenCalledWith('presence.update', { userId: 'user-1', online: true });
      expect(client.emit).toHaveBeenCalledWith('chat.connected', { userId: 'user-1' });
      expect(client.data).toMatchObject({ userId: 'user-1', tenantId: 'tenant-A', role: 'TENANT_ADMIN' });
    });

    it('2ª conexão da mesma pessoa (segunda aba) não reemite presence.update', async () => {
      mockJwtService.verify.mockReturnValue({ sub: 'user-1', email: 'u@x.com', role: 'MANAGER' });
      mockMessagingService.getMyConversations.mockResolvedValue([]);
      await gateway.handleConnection(makeClient({}));
      ((gateway as any).server.emit as jest.Mock).mockClear();
      await gateway.handleConnection(makeClient({}));
      expect((gateway as any).server.emit).not.toHaveBeenCalledWith('presence.update', expect.anything());
    });

    it('falha ao carregar conversas no connect nunca derruba a conexão', async () => {
      mockJwtService.verify.mockReturnValue({ sub: 'user-1', email: 'u@x.com', role: 'MANAGER' });
      mockMessagingService.getMyConversations.mockRejectedValue(new Error('timeout'));
      const client = makeClient({});
      await expect(gateway.handleConnection(client)).resolves.toBeUndefined();
      expect(client.emit).toHaveBeenCalledWith('chat.connected', { userId: 'user-1' });
    });

    it('handleDisconnect: último socket do usuário → presence offline', () => {
      (gateway as any).onlineCounts.set('user-1', 1);
      gateway.handleDisconnect(makeClient({ userId: 'user-1' }));
      expect((gateway as any).server.emit).toHaveBeenCalledWith('presence.update', { userId: 'user-1', online: false });
      expect((gateway as any).onlineCounts.has('user-1')).toBe(false);
    });

    it('handleDisconnect: ainda há outras abas abertas → não emite offline', () => {
      (gateway as any).onlineCounts.set('user-1', 2);
      gateway.handleDisconnect(makeClient({ userId: 'user-1' }));
      expect((gateway as any).server.emit).not.toHaveBeenCalledWith('presence.update', expect.anything());
      expect((gateway as any).onlineCounts.get('user-1')).toBe(1);
    });

    it('handleDisconnect sem userId (nunca autenticou) não quebra', () => {
      expect(() => gateway.handleDisconnect(makeClient({}))).not.toThrow();
    });

    it('handleDisconnect sem contagem prévia (?? 1) trata como última conexão', () => {
      (gateway as any).onlineCounts.clear();
      gateway.handleDisconnect(makeClient({ userId: 'user-orfao' }));
      expect((gateway as any).server.emit).toHaveBeenCalledWith('presence.update', { userId: 'user-orfao', online: false });
    });

    it('assertDentroDoLimite sem userId nunca consulta o rate limiter (early return)', async () => {
      const client = makeClient({});
      client.data = {};
      await gateway.handleRead(client, { conversationId: 'conv-1' });
      expect(mockWsRateLimiter.permitir).not.toHaveBeenCalled();
    });

    it('presence.snapshot devolve os ids online atuais', () => {
      (gateway as any).onlineCounts.set('user-1', 1);
      (gateway as any).onlineCounts.set('user-2', 1);
      const out = gateway.handlePresenceSnapshot();
      expect(out.data.onlineUserIds.sort()).toEqual(['user-1', 'user-2']);
    });
  });

  describe('chat.join', () => {
    it('membro real: entra na sala e confirma', async () => {
      const client = makeClient({ userId: 'user-1' });
      await gateway.handleJoin(client, { conversationId: 'conv-1' });
      expect(client.join).toHaveBeenCalledWith('conv:conv-1');
      expect(client.emit).toHaveBeenCalledWith('chat.joined', { conversationId: 'conv-1' });
    });

    it('quem não é membro (getConversationDetails rejeita) → WsException, nunca entra na sala', async () => {
      mockMessagingService.getConversationDetails.mockRejectedValue(new Error('sem permissão'));
      const client = makeClient({ userId: 'intruso' });
      await expect(gateway.handleJoin(client, { conversationId: 'conv-alheia' })).rejects.toThrow(WsException);
      expect(client.join).not.toHaveBeenCalled();
    });

    it('chat.join respeita o rate limit', async () => {
      mockWsRateLimiter.permitir.mockResolvedValue(false);
      const client = makeClient({ userId: 'user-1' });
      await expect(gateway.handleJoin(client, { conversationId: 'conv-1' })).rejects.toThrow(WsException);
      expect(mockMessagingService.getConversationDetails).not.toHaveBeenCalled();
    });
  });

  it('chat.typing com isTyping=false só emite o evento, sem armar timer de auto-clear', async () => {
    mockMessagingService.isMember.mockResolvedValue(true);
    const client = makeClient({ userId: 'user-1', name: 'Fulano' });
    await gateway.handleTyping(client, { conversationId: 'conv-1', isTyping: false });
    expect(client.to).toHaveBeenCalledWith('conv:conv-1');
    expect((gateway as any).typingTimers.size).toBe(0);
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

  it('chat.typing repetido (digitando contínuo) cancela o timer de auto-clear anterior', async () => {
    jest.useFakeTimers();
    mockMessagingService.isMember.mockResolvedValue(true);
    const client = makeClient({ userId: 'user-1', name: 'Fulano' });

    await gateway.handleTyping(client, { conversationId: 'conv-1', isTyping: true });
    await gateway.handleTyping(client, { conversationId: 'conv-1', isTyping: true }); // 2ª tecla — deve limpar o 1º timer, não empilhar

    expect((gateway as any).typingTimers.size).toBe(1);
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  // Gate 8 (2026-09) — achado BAIXO: desconectar com um "digitando" pendente
  // não limpava o timer imediatamente, só quando os 3s expirassem sozinhos
  // (nunca crescia sem limite, mas deixava um setTimeout agendado apontando
  // pra um socket já desconectado). handleDisconnect agora limpa na hora.
  it('handleDisconnect limpa timers de "digitando" pendentes do usuário imediatamente', async () => {
    jest.useFakeTimers();
    mockMessagingService.isMember.mockResolvedValue(true);
    const client = makeClient({ userId: 'user-1', name: 'Fulano' });

    await gateway.handleTyping(client, { conversationId: 'conv-1', isTyping: true });
    await gateway.handleTyping(client, { conversationId: 'conv-2', isTyping: true });
    expect((gateway as any).typingTimers.size).toBe(2);

    gateway.handleDisconnect(client);

    expect((gateway as any).typingTimers.size).toBe(0);
    jest.useRealTimers();
  });

  it('handleDisconnect não mexe em timers de "digitando" de OUTRO usuário', async () => {
    jest.useFakeTimers();
    mockMessagingService.isMember.mockResolvedValue(true);
    const clientA = makeClient({ userId: 'user-a', name: 'A' });
    const clientB = makeClient({ userId: 'user-b', name: 'B' });

    await gateway.handleTyping(clientA, { conversationId: 'conv-1', isTyping: true });
    await gateway.handleTyping(clientB, { conversationId: 'conv-1', isTyping: true });
    expect((gateway as any).typingTimers.size).toBe(2);

    gateway.handleDisconnect(clientA);

    expect((gateway as any).typingTimers.size).toBe(1);
    expect((gateway as any).typingTimers.has('user-b:conv-1')).toBe(true);
    jest.runOnlyPendingTimers();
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

    it('chat.read marca como lida e confirma via chat.read.ack', async () => {
      const client = makeClient({ userId: 'user-1' });
      await gateway.handleRead(client, { conversationId: 'conv-1' });
      expect(mockMessagingService.markRead).toHaveBeenCalledWith('conv-1', 'user-1');
      expect(client.emit).toHaveBeenCalledWith('chat.read.ack', { conversationId: 'conv-1' });
    });
  });

  describe('broadcastMessage (emissor server-side, usado pelo fallback REST)', () => {
    it('emite chat.message na sala da conversa', () => {
      gateway.broadcastMessage('conv-1', { id: 'msg-1' });
      expect((gateway as any).server.to).toHaveBeenCalledWith('conv:conv-1');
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

    it('aceita content dentro do limite', async () => {
      mockMessagingService.sendMessage.mockResolvedValue({ id: 'msg-1' });
      const client = makeClient({ userId: 'user-1' });
      await gateway.handleSend(client, { conversationId: 'conv-1', content: 'x'.repeat(4000) });
      expect(mockMessagingService.sendMessage).toHaveBeenCalled();
    });
  });

  // Auditoria Central de Comunicação (2026-09) — achados CRÍTICOS combinados
  // corrigidos nesta passada: (1) maxHttpBufferSize de 64KB rejeitava
  // qualquer anexo real de 8MB antes mesmo de chegar aqui — subiu pra 16MB;
  // (2) o length check hardcoded de 2048 chars em fileUrl foi REMOVIDO — a
  // validação de conteúdo/tamanho real (magic bytes, antivírus, limite de MB
  // configurável por tenant) agora é responsabilidade de
  // MessagingService.sendMessage(), o MESMO caminho que o REST usa.
  describe('chat.send — anexo delega validação real pro MessagingService (achado CRÍTICO)', () => {
    it('não aplica mais nenhum limite hardcoded de tamanho em fileUrl — um data URL de vários MB passa pro service', async () => {
      mockMessagingService.sendMessage.mockResolvedValue({ id: 'msg-1' });
      const client = makeClient({ userId: 'user-1', tenantId: 'tenant-A', role: 'TENANT_ADMIN' });
      const fileUrlGrande = 'data:image/png;base64,' + 'A'.repeat(3000); // > 2048 chars — antes seria rejeitado aqui mesmo
      await gateway.handleSend(client, { conversationId: 'conv-1', content: '', fileUrl: fileUrlGrande, fileName: 'foto.png', type: 'IMAGE' });
      expect(mockMessagingService.sendMessage).toHaveBeenCalledWith(
        'conv-1', 'user-1',
        expect.objectContaining({ fileUrl: fileUrlGrande, fileName: 'foto.png' }),
        expect.objectContaining({ sub: 'user-1', role: 'TENANT_ADMIN', tenantId: 'tenant-A' }),
      );
    });

    it('propaga role/tenantId do socket autenticado pro Requester do service', async () => {
      mockMessagingService.sendMessage.mockResolvedValue({ id: 'msg-1' });
      const client = makeClient({ userId: 'user-1', tenantId: 'tenant-A', role: 'MANAGER' });
      await gateway.handleSend(client, { conversationId: 'conv-1', content: 'oi' });
      expect(mockMessagingService.sendMessage).toHaveBeenCalledWith('conv-1', 'user-1', expect.anything(), { sub: 'user-1', role: 'MANAGER', tenantId: 'tenant-A', ip: undefined });
    });

    it('rejeição do service (config/permissão/anexo inválido) vira WsException com a mesma mensagem, e conta a métrica de upload rejeitado', async () => {
      mockMessagingService.sendMessage.mockRejectedValue(new Error('Envio de imagens está desabilitado para esta operação.'));
      const client = makeClient({ userId: 'user-1' });
      await expect(
        gateway.handleSend(client, { conversationId: 'conv-1', content: '', fileUrl: 'data:x', fileName: 'a.png', type: 'IMAGE' }),
      ).rejects.toThrow('Envio de imagens está desabilitado para esta operação.');
      expect(mockMetricsService.recordCentralComunicacaoUploadRejeitado).toHaveBeenCalledWith('anexo_invalido');
    });

    it('rejeição de mensagem de texto pura (sem fileUrl) não conta métrica de upload', async () => {
      mockMessagingService.sendMessage.mockRejectedValue(new Error('Este grupo está configurado como somente leitura.'));
      const client = makeClient({ userId: 'user-1' });
      await expect(gateway.handleSend(client, { conversationId: 'conv-1', content: 'oi' })).rejects.toThrow(WsException);
      expect(mockMetricsService.recordCentralComunicacaoUploadRejeitado).not.toHaveBeenCalled();
    });

    it('erro sem .message (objeto rejeitado sem essa propriedade) cai no fallback padrão da WsException', async () => {
      mockMessagingService.sendMessage.mockRejectedValue({});
      const client = makeClient({ userId: 'user-1' });
      await expect(gateway.handleSend(client, { conversationId: 'conv-1', content: 'oi' })).rejects.toThrow('Não foi possível enviar a mensagem');
    });

    it('content ausente (nem string vazia) e sem fileUrl também é "Mensagem vazia"', async () => {
      const client = makeClient({ userId: 'user-1' });
      await expect(gateway.handleSend(client, { conversationId: 'conv-1' } as any)).rejects.toThrow('Mensagem vazia');
    });

    it('anexo sem fileName nem content usa "Arquivo" como conteúdo (3º fallback)', async () => {
      mockMessagingService.sendMessage.mockResolvedValue({ id: 'msg-1' });
      const client = makeClient({ userId: 'user-1' });
      await gateway.handleSend(client, { conversationId: 'conv-1', content: '', fileUrl: 'data:x', type: 'FILE' } as any);
      expect(mockMessagingService.sendMessage).toHaveBeenCalledWith('conv-1', 'user-1', expect.objectContaining({ content: 'Arquivo' }), expect.anything());
    });
  });
});
