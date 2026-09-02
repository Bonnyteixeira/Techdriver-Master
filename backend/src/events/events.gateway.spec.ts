import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WsException } from '@nestjs/websockets';
import { EventsGateway } from './events.gateway';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Role } from '../roles/roles.enum';
import { MetricsService } from '../observability/metrics.service';
import { WsRateLimiterService } from '../common/websocket/ws-rate-limiter.service';

// Certificação de produção (Gestão Operacional — achado crítico): este
// gateway nunca teve suíte de testes nenhuma, apesar de ser a peça que
// protege contra escuta cross-tenant/cross-usuário de GPS e status de
// corrida em tempo real (podeEntrarNaSalaDaCorrida). Cobre especificamente
// o achado desta passada (ride.request sem a trava) e trava os outros
// handlers que já tinham a proteção, pra nenhum regredir no futuro.

const mockCorridaRepo = { findOne: jest.fn() };
const mockMotoristaRepo = { findOne: jest.fn() };
const mockPassageiroRepo = { findOne: jest.fn() };
const mockMetricsService = { recordWebsocketConnection: jest.fn() };
const mockJwtService = { verify: jest.fn() };
const mockConfigService = { get: jest.fn().mockReturnValue('segredo') };
const mockWsRateLimiter = { permitir: jest.fn().mockResolvedValue(true) };

function makeClient(data: Record<string, any>) {
  const joined: string[] = [];
  return {
    id: 'socket-1',
    data,
    join: jest.fn(async (room: string) => { joined.push(room); }),
    leave: jest.fn(),
    emit: jest.fn(),
    handshake: { auth: {}, headers: {} },
    __joined: joined,
  } as any;
}

describe('EventsGateway — isolamento de sala de corrida (achado crítico)', () => {
  let gateway: EventsGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsGateway,
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: MetricsService, useValue: mockMetricsService },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridaRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageiroRepo },
        { provide: WsRateLimiterService, useValue: mockWsRateLimiter },
      ],
    }).compile();

    gateway = module.get(EventsGateway);
    (gateway as any).server = { to: jest.fn().mockReturnValue({ emit: jest.fn() }), emit: jest.fn() };
    jest.clearAllMocks();
    mockWsRateLimiter.permitir.mockResolvedValue(true); // dentro do limite por padrão nos testes que não são sobre rate limit
  });

  describe('ride.request (achado crítico — única rota sem a trava até esta passada)', () => {
    it('rejeita quando o rideId pertence a OUTRO passageiro (cross-user IDOR)', async () => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-A', motoristaId: null, passageiroId: 'pas-dono' });
      mockPassageiroRepo.findOne.mockResolvedValue({ id: 'pas-atacante' }); // não é o dono da corrida
      const client = makeClient({ userId: 'user-atacante', role: Role.PASSENGER, tenantId: 'tenant-A' });

      await expect(
        gateway.handleRideRequest(client, {
          rideId: '11111111-1111-4111-8111-111111111111', originLat: 0, originLng: 0, originAddress: '', destLat: 0, destLng: 0, destAddress: '', estimatedFare: 10,
        }),
      ).rejects.toThrow(WsException);
      expect(client.join).not.toHaveBeenCalled();
    });

    it('rejeita rideId inexistente', async () => {
      mockCorridaRepo.findOne.mockResolvedValue(null);
      const client = makeClient({ userId: 'user-1', role: Role.PASSENGER, tenantId: 'tenant-A' });

      await expect(
        gateway.handleRideRequest(client, {
          rideId: '22222222-2222-4222-8222-222222222222', originLat: 0, originLng: 0, originAddress: '', destLat: 0, destLng: 0, destAddress: '', estimatedFare: 10,
        }),
      ).rejects.toThrow(WsException);
    });

    it('permite quando o passageiro é o dono real da corrida, mesmo tenant', async () => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-A', motoristaId: null, passageiroId: 'pas-1' });
      mockPassageiroRepo.findOne.mockResolvedValue({ id: 'pas-1' });
      const client = makeClient({ userId: 'user-1', role: Role.PASSENGER, tenantId: 'tenant-A' });

      await gateway.handleRideRequest(client, {
        rideId: '11111111-1111-4111-8111-111111111111', originLat: 0, originLng: 0, originAddress: '', destLat: 0, destLng: 0, destAddress: '', estimatedFare: 10,
      });

      expect(client.join).toHaveBeenCalledWith('ride:11111111-1111-4111-8111-111111111111');
    });
  });

  describe('podeEntrarNaSalaDaCorrida — outros handlers (reconfirmação, não regredir)', () => {
    it('ride.join rejeita motorista que não é o da corrida', async () => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-A', motoristaId: 'mot-dono', passageiroId: 'pas-1' });
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-outro' });
      const client = makeClient({ userId: 'user-outro', role: Role.DRIVER, tenantId: 'tenant-A' });

      await expect(gateway.handleRideJoin(client, { rideId: '11111111-1111-4111-8111-111111111111' })).rejects.toThrow(WsException);
    });

    it('ride.join permite papel de painel do MESMO tenant', async () => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-A', motoristaId: 'mot-1', passageiroId: 'pas-1' });
      const client = makeClient({ userId: 'admin-1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' });

      await gateway.handleRideJoin(client, { rideId: '11111111-1111-4111-8111-111111111111' });
      expect(client.join).toHaveBeenCalledWith('ride:11111111-1111-4111-8111-111111111111');
    });

    it('ride.join rejeita papel de painel de OUTRO tenant', async () => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-B', motoristaId: 'mot-1', passageiroId: 'pas-1' });
      const client = makeClient({ userId: 'admin-1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' });

      await expect(gateway.handleRideJoin(client, { rideId: '11111111-1111-4111-8111-111111111111' })).rejects.toThrow(WsException);
    });

    it('driver.location.update rejeita quando o emissor não é motorista', async () => {
      const client = makeClient({ userId: 'user-1', role: Role.PASSENGER, tenantId: 'tenant-A' });
      await expect(
        gateway.handleLocationUpdate(client, { rideId: '11111111-1111-4111-8111-111111111111', lat: 0, lng: 0 }),
      ).rejects.toThrow(WsException);
    });
  });

  // Certificação de produção (Gestão Operacional — 5ª passada, achado real
  // GO-08, encontrado no war test de isolamento de tenant ao vivo — não por
  // leitura de código): `Corrida.id` é `uuid` no Postgres. Um `rideId`
  // malformado (não-UUID) chegava direto em `corridaRepo.findOne({where:{id}})`,
  // que o Postgres rejeita com "invalid input syntax for type uuid" — uma
  // exceção NÃO tratada que o Nest transforma em "Internal server error"
  // genérico em vez da rejeição controlada "Acesso negado a esta corrida".
  // O acesso já era negado (a corrida nunca era encontrada), mas de forma
  // descontrolada — reproduzível por QUALQUER socket autenticado em QUALQUER
  // um dos 7 handlers que passam por podeEntrarNaSalaDaCorrida().
  describe('podeEntrarNaSalaDaCorrida — rideId malformado (GO-08, achado real)', () => {
    it('rejeita com "Acesso negado" (não com erro de banco) quando rideId não é um UUID válido', async () => {
      const client = makeClient({ userId: 'user-1', role: Role.PASSENGER, tenantId: 'tenant-A' });

      await expect(
        gateway.handleRideRequest(client, {
          rideId: 'rideId-nao-e-uuid', originLat: 0, originLng: 0, originAddress: '', destLat: 0, destLng: 0, destAddress: '', estimatedFare: 10,
        }),
      ).rejects.toThrow(new WsException('Acesso negado a esta corrida'));
      // nunca chega a consultar o banco com um valor que o driver rejeitaria
      expect(mockCorridaRepo.findOne).not.toHaveBeenCalled();
    });
  });

  // Certificação de produção (Gestão Operacional — 2ª passada, achado real):
  // driver.location.update nunca validava o payload — lat/lng inválidos
  // iam direto pro broadcast em tempo real do mapa do passageiro.
  describe('driver.location.update — validação de coordenadas (achado real)', () => {
    const base = { userId: 'user-1', role: Role.DRIVER, tenantId: 'tenant-A' };
    beforeEach(() => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-A', motoristaId: 'mot-1', passageiroId: 'pas-1' });
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1' });
    });

    it.each([
      ['latitude acima de 90', { rideId: '11111111-1111-4111-8111-111111111111', lat: 999, lng: 0 }],
      ['latitude abaixo de -90', { rideId: '11111111-1111-4111-8111-111111111111', lat: -999, lng: 0 }],
      ['longitude acima de 180', { rideId: '11111111-1111-4111-8111-111111111111', lat: 0, lng: 999 }],
      ['NaN', { rideId: '11111111-1111-4111-8111-111111111111', lat: NaN, lng: 0 }],
      ['Infinity', { rideId: '11111111-1111-4111-8111-111111111111', lat: Infinity, lng: 0 }],
      ['string em vez de número', { rideId: '11111111-1111-4111-8111-111111111111', lat: 'malicioso' as any, lng: 0 }],
      ['heading fora de 0-360', { rideId: '11111111-1111-4111-8111-111111111111', lat: 0, lng: 0, heading: 999 }],
      ['speed negativo', { rideId: '11111111-1111-4111-8111-111111111111', lat: 0, lng: 0, speed: -10 }],
    ])('rejeita payload com %s', async (_label, payload) => {
      const client = makeClient(base);
      await expect(gateway.handleLocationUpdate(client, payload as any)).rejects.toThrow(WsException);
    });

    it('aceita coordenadas válidas e faz o broadcast', async () => {
      const client = makeClient(base);
      await gateway.handleLocationUpdate(client, { rideId: '11111111-1111-4111-8111-111111111111', lat: -23.55, lng: -46.63, heading: 90, speed: 30 });
      expect((gateway as any).server.to).toHaveBeenCalledWith('ride:11111111-1111-4111-8111-111111111111');
    });
  });

  // Certificação de produção (Gestão Operacional — 3ª passada, achado
  // explicitamente cobrado pelo prompt de hardening: "implemente rate
  // limiting por evento de WebSocket"). Testa a integração com
  // WsRateLimiterService — a lógica do limiter em si (Redis + fallback
  // local) é coberta em ws-rate-limiter.service.spec.ts.
  describe('rate limiting por evento (achado cobrado — implementado nesta passada)', () => {
    it('driver.location.update rejeita quando o limiter reporta limite excedido', async () => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-A', motoristaId: 'mot-1', passageiroId: 'pas-1' });
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1' });
      mockWsRateLimiter.permitir.mockResolvedValue(false);
      const client = makeClient({ userId: 'user-1', role: Role.DRIVER, tenantId: 'tenant-A' });

      await expect(
        gateway.handleLocationUpdate(client, { rideId: '11111111-1111-4111-8111-111111111111', lat: 0, lng: 0 }),
      ).rejects.toThrow(WsException);
      // rejeitado ANTES de tocar no banco — protege contra flood custando query.
      expect(mockCorridaRepo.findOne).not.toHaveBeenCalled();
    });

    it('driver.location.update consulta o limiter com a chave (userId:evento) e a janela certa', async () => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-A', motoristaId: 'mot-1', passageiroId: 'pas-1' });
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1' });
      const client = makeClient({ userId: 'user-1', role: Role.DRIVER, tenantId: 'tenant-A' });

      await gateway.handleLocationUpdate(client, { rideId: '11111111-1111-4111-8111-111111111111', lat: 0, lng: 0 });

      expect(mockWsRateLimiter.permitir).toHaveBeenCalledWith('user-1:driver.location.update', 90, 60);
    });

    it('ride.request rejeita quando o limiter reporta limite excedido', async () => {
      mockWsRateLimiter.permitir.mockResolvedValue(false);
      const client = makeClient({ userId: 'user-1', role: Role.PASSENGER, tenantId: 'tenant-A' });

      await expect(
        gateway.handleRideRequest(client, {
          rideId: '11111111-1111-4111-8111-111111111111', originLat: 0, originLng: 0, originAddress: '', destLat: 0, destLng: 0, destAddress: '', estimatedFare: 10,
        }),
      ).rejects.toThrow(WsException);
      expect(mockCorridaRepo.findOne).not.toHaveBeenCalled();
    });
  });

  // Certificação de produção (Gestão Operacional — 3ª passada, achado real):
  // motivo não é persistido por este handler (só espelho de broadcast — a
  // razão real é um enum gravado via REST), mas um valor arbitrariamente
  // grande ainda seria propagado a todos os sockets da sala.
  describe('ride.cancel — limite de tamanho do motivo (achado real)', () => {
    it('trunca motivo acima de 500 caracteres antes de propagar', async () => {
      mockCorridaRepo.findOne.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', tenantId: 'tenant-A', motoristaId: 'mot-1', passageiroId: 'pas-1' });
      mockPassageiroRepo.findOne.mockResolvedValue({ id: 'pas-1' });
      const emit = jest.fn();
      (gateway as any).server.to.mockReturnValue({ emit });
      const client = makeClient({ userId: 'user-1', role: Role.PASSENGER, tenantId: 'tenant-A' });

      await gateway.handleRideCancel(client, { rideId: '11111111-1111-4111-8111-111111111111', motivo: 'x'.repeat(600), cancelledBy: 'PASSENGER' });

      const [, payload] = emit.mock.calls[0];
      expect(payload.motivo.length).toBe(500);
    });
  });
});
