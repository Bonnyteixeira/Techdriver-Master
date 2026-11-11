import { accessDoHandshake } from '../auth/session-cookies';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Logger, UseInterceptors } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RlsInterceptor } from '../common/rls/rls.interceptor';
import { Repository } from 'typeorm';
import { isUUID } from 'class-validator';
import { getAllowedOrigins } from '../common/utils/cors-origins.util';
import { MetricsService } from '../observability/metrics.service';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { WsRateLimiterService } from '../common/websocket/ws-rate-limiter.service';

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  tenantId?: string;
}

// TD-A11 (Remediação Go-Live): papéis que enxergam a operação da franquia
// (Painel Master / portal do franqueado). Eventos de corrida com GPS vão só
// para a sala `tenant:<id>:ops` destes papéis + a sala `ride:<id>` dos
// participantes — nunca mais para a sala ampla `tenant:<id>` (onde TODO
// motorista/passageiro logado entrava).
const PAINEL_ROLES: readonly string[] = [
  Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN,
  Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE,
];

/** Sala dos papéis Matriz (MASTER_ROLES) — avisos de rede para o Painel Master. */
export const SALA_MATRIZ_OPS = 'matriz:ops';

/** Tipos do aviso `cadastro.novo` (OPERACAO = tenant recém-cadastrado). */
export type TipoNovoCadastro = 'MOTORISTA' | 'PASSAGEIRO' | 'OPERACAO';

// P7/P9 (hardening): CORS aberto (`*`) combinado com `credentials: true` era
// um achado de segurança real (doc/SECURITY.md §22) — agora usa a mesma
// allowlist do CORS HTTP.
@WebSocketGateway({
  cors: { origin: getAllowedOrigins(), credentials: true },
  namespace: '/events',
  transports: ['websocket', 'polling'],
  // Certificação de produção (Gestão Operacional — 3ª passada): o padrão do
  // Socket.IO é 1MB por frame — nenhum evento deste gateway (GPS, ids,
  // strings curtas) precisa de mais que uma fração disso; 64KB dá folga
  // generosa e reduz a superfície de abuso de tamanho de payload.
  maxHttpBufferSize: 64 * 1024,
})
// RLS: interceptor global (APP_INTERCEPTOR) NÃO alcança gateway WebSocket — o
// WsContextCreator do Nest monta os interceptors sem a config da aplicação. Sem
// esta linha todo handler daqui rodava sem contexto declarado (achado do E2E
// da corrida, 2026-09-30: 34 queries no contador) e quebraria no corte do bypass.
@UseInterceptors(RlsInterceptor)
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);

  // driverId → socketId  (so server can push directly to a driver)
  private readonly driverSockets = new Map<string, string>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly metricsService: MetricsService,
    @InjectRepository(Corrida) private readonly corridaRepo: Repository<Corrida>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(Passageiro) private readonly passageiroRepo: Repository<Passageiro>,
    private readonly wsRateLimiter: WsRateLimiterService,
  ) {}

  // Certificação de produção (Gestão Operacional — 3ª passada, achado
  // explicitamente cobrado: "NÃO IMPLEMENTADO — rate limiting específico de
  // eventos WebSocket"). Chave por (usuário, evento) — nunca por socket
  // isolado, senão um atacante abre N sockets e cada um ganha seu próprio
  // orçamento. Coordenado via Redis (WsRateLimiterService.permitir),
  // funciona entre múltiplas réplicas do backend e múltiplos sockets do
  // mesmo usuário.
  private async assertDentroDoLimite(userId: string | undefined, evento: string, limite: number, janelaSegundos: number): Promise<void> {
    if (!userId) return; // handlers já rejeitam sem userId antes de chegar aqui
    const permitido = await this.wsRateLimiter.permitir(`${userId}:${evento}`, limite, janelaSegundos);
    if (!permitido) throw new WsException(`Muitas requisições — aguarde antes de tentar "${evento}" novamente.`);
  }

  // Certificação de produção (Gestão Operacional — 2ª passada, achado real):
  // driver.location.update nunca validava o payload — lat/lng chegavam direto
  // no `server.to(ride).emit(...)`, sem checar tipo, NaN, Infinity ou faixa
  // geográfica válida. Mesmo padrão de bounds já usado em outros módulos
  // (ver CU-05 — Central Urbana, @Min/@Max -90..90/-180..180), aqui aplicado
  // manualmente porque o payload do WebSocket não passa pelo ValidationPipe
  // global (que só enxerga classes com decorators, não os tipos inline
  // usados neste gateway). Sem isto, um app comprometido/bugado injetava
  // coordenada inválida (lat=999, NaN, Infinity) direto no mapa em tempo real
  // do passageiro.
  private localizacaoValida(payload: { lat: unknown; lng: unknown; heading?: unknown; speed?: unknown }): boolean {
    const numOk = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
    if (!numOk(payload?.lat) || !numOk(payload?.lng)) return false;
    const lat = payload.lat as number;
    const lng = payload.lng as number;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
    if (payload.heading !== undefined && payload.heading !== null && (!numOk(payload.heading) || (payload.heading as number) < 0 || (payload.heading as number) > 360)) return false;
    if (payload.speed !== undefined && payload.speed !== null && (!numOk(payload.speed) || (payload.speed as number) < 0)) return false;
    return true;
  }

  // TD-M12: só entra na sala de uma corrida quem participa dela (motorista/
  // passageiro) ou um papel de painel do MESMO tenant. Antes, `ride.join`
  // aceitava qualquer rideId — IDOR de tempo real cross-tenant.
  private async podeEntrarNaSalaDaCorrida(
    client: Socket, rideId: string,
  ): Promise<boolean> {
    if (!rideId || typeof rideId !== 'string' || !isUUID(rideId)) return false;
    const corrida = await this.corridaRepo.findOne({
      where: { id: rideId },
      select: { id: true, tenantId: true, motoristaId: true, passageiroId: true },
    });
    if (!corrida) return false;

    const { role, tenantId, userId } = client.data ?? {};
    if (MASTER_ROLES.includes(role)) return true;
    if (PAINEL_ROLES.includes(role)) return corrida.tenantId === tenantId;
    if (role === Role.DRIVER) {
      if (!corrida.motoristaId) return false;
      const mot = await this.motoristaRepo.findOne({ where: { userId }, select: { id: true } });
      return !!mot && mot.id === corrida.motoristaId;
    }
    if (role === Role.PASSENGER) {
      const pas = await this.passageiroRepo.findOne({ where: { userId }, select: { id: true } });
      return !!pas && pas.id === corrida.passageiroId;
    }
    return false;
  }

  // ─────────────────────────────────────────────────────────────────────
  // Connection lifecycle
  // ─────────────────────────────────────────────────────────────────────

  async handleConnection(client: Socket) {
    const payload = this.verifyToken(client);
    if (!payload) {
      client.emit('exception', { message: 'Token inválido ou ausente' });
      client.disconnect();
      return;
    }

    this.metricsService.recordWebsocketConnection('events');
    client.data.userId   = payload.sub;
    client.data.role     = payload.role;
    client.data.tenantId = payload.tenantId;

    // Personal room (receives targeted notifications)
    await client.join(`user:${payload.sub}`);

    // Sala da Matriz — papéis globais recebem avisos de cadastro de toda a
    // rede (ver notificarNovoCadastro), independentemente do tenant do JWT.
    if ((MASTER_ROLES as readonly string[]).includes(payload.role)) {
      await client.join(SALA_MATRIZ_OPS);
    }

    // Tenant room — broadcasts de rede (geofences, notificações). Continua
    // aberta a todos: NÃO carrega mais evento de corrida com GPS.
    if (payload.tenantId) {
      await client.join(`tenant:${payload.tenantId}`);
      // TD-A11: sala operacional — só papéis de painel. É aqui que os eventos
      // de corrida (com lat/long) são espelhados para o Painel Master / portal.
      if (PAINEL_ROLES.includes(payload.role)) {
        await client.join(`tenant:${payload.tenantId}:ops`);
      }
    }

    this.logger.log(
      `[connect] socket=${client.id} user=${payload.sub} role=${payload.role} tenant=${payload.tenantId ?? '—'}`,
    );
  }

  handleDisconnect(client: Socket) {
    const { userId } = client.data ?? {};
    if (userId && this.driverSockets.get(userId) === client.id) {
      this.driverSockets.delete(userId);
    }
    this.logger.log(`[disconnect] socket=${client.id} user=${userId ?? 'unknown'}`);
  }

  // ─────────────────────────────────────────────────────────────────────
  // ride.join  ─  entrar na sala de uma corrida (driver e passenger)
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('ride.join')
  async handleRideJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { rideId: string },
  ) {
    await this.assertDentroDoLimite(client.data?.userId, 'ride.join', 20, 60);
    // TD-M12: verificação de participação antes de entrar na sala.
    if (!(await this.podeEntrarNaSalaDaCorrida(client, payload?.rideId))) {
      throw new WsException('Acesso negado a esta corrida');
    }
    await client.join(`ride:${payload.rideId}`);
    client.emit('ride.joined', { rideId: payload.rideId });
  }

  @SubscribeMessage('ride.leave')
  async handleRideLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { rideId: string },
  ) {
    await client.leave(`ride:${payload.rideId}`);
  }

  // ─────────────────────────────────────────────────────────────────────
  // Handlers LEGADOS (DOC-15): driver.location.update, ride.request,
  // ride.accept, ride.arrived, ride.complete e ride.cancel não têm consumidor
  // nos apps — o estado real é REST (CorridasService) e a posição do motorista
  // chega por POST /tracking/location (P0-18), que emite `driver.location`.
  // Ficam só como espelho na sala, com checagem de participação e rate limit.
  // Catálogo dos eventos emitidos: doc/EVENTS.md §1.1.
  // ─────────────────────────────────────────────────────────────────────

  // ─────────────────────────────────────────────────────────────────────
  // driver.location.update  ─  motorista envia posição em tempo real
  // Payload: { rideId, lat, lng, heading?, speed? }
  // Broadcast: ride room → 'driver.location'
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('driver.location.update')
  async handleLocationUpdate(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: {
      rideId: string;
      lat: number;
      lng: number;
      heading?: number;
      speed?: number;
    },
  ) {
    const driverId = client.data?.userId;
    if (!driverId) throw new WsException('Unauthorized');
    // GPS pinga a cada poucos segundos por desenho — limite mais alto que os
    // demais eventos, mas ainda finito (protege contra um app bugado/malicioso
    // martelando o evento).
    await this.assertDentroDoLimite(driverId, 'driver.location.update', 90, 60);
    // TD-M13: só o motorista da corrida emite localização nela — antes qualquer
    // socket na sala injetava um `driver.location` falso no mapa do passageiro.
    if (client.data?.role !== Role.DRIVER || !(await this.podeEntrarNaSalaDaCorrida(client, payload?.rideId))) {
      throw new WsException('Acesso negado a esta corrida');
    }
    if (!this.localizacaoValida(payload)) {
      throw new WsException('Coordenadas inválidas');
    }

    this.driverSockets.set(driverId, client.id);

    this.server.to(`ride:${payload.rideId}`).emit('driver.location', {
      driverId,
      rideId: payload.rideId,
      lat: payload.lat,
      lng: payload.lng,
      heading: payload.heading ?? null,
      speed: payload.speed ?? null,
      timestamp: new Date().toISOString(),
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // ride.request  ─  passageiro solicita corrida
  // Broadcast: tenant room → 'ride.requested'  (todos os motoristas recebem)
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('ride.request')
  async handleRideRequest(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: {
      rideId: string;
      originLat: number;
      originLng: number;
      originAddress: string;
      destLat: number;
      destLng: number;
      destAddress: string;
      estimatedFare: number;
    },
  ) {
    const { userId: passageiroId, tenantId } = client.data;
    await this.assertDentroDoLimite(passageiroId, 'ride.request', 5, 60);

    // Certificação de produção (Gestão Operacional — achado crítico): este
    // era o ÚNICO dos 7 handlers deste gateway que fazia `client.join` numa
    // sala `ride:<id>` sem passar por podeEntrarNaSalaDaCorrida() — a mesma
    // trava que protege ride.join/ride.accept/driver.location.update/etc.
    // Sem ela, qualquer socket autenticado (inclusive de OUTRO tenant) entrava
    // na sala de QUALQUER corrida só chamando `ride.request` com o rideId
    // alheio no payload — e passava a receber, em silêncio, todo broadcast
    // subsequente daquela sala (GPS do motorista via driver.location, status,
    // conclusão). Exatamente o IDOR de tempo real cross-tenant que TD-M12 já
    // tinha fechado pra ride.join, reaberto aqui por um caminho paralelo.
    if (!(await this.podeEntrarNaSalaDaCorrida(client, payload?.rideId))) {
      throw new WsException('Acesso negado a esta corrida');
    }

    // Passageiro entra na sala da corrida para receber atualizações
    await client.join(`ride:${payload.rideId}`);

    // TD-A11: origem/destino de uma solicitação vão só para a sala operacional
    // (Painel Master / franqueado). Motoristas recebem a oferta pelo Dispatch
    // Engine (notificação direcionada), nunca por um broadcast pra todo o tenant.
    this.server.to(`tenant:${tenantId}:ops`).emit('ride.requested', {
      ...payload,
      passageiroId,
      tenantId,
      timestamp: new Date().toISOString(),
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // ride.accept  ─  motorista aceita a corrida
  // Broadcast: ride room → 'ride.accepted'
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('ride.accept')
  async handleRideAccept(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: {
      rideId: string;
      estimatedArrivalMinutes?: number;
    },
  ) {
    const driverId = client.data?.userId;
    if (!driverId) throw new WsException('Unauthorized');
    await this.assertDentroDoLimite(driverId, 'ride.accept', 10, 60);
    // TD-M13: a máquina de estados real é o REST (CorridasService.aceitar →
    // RideEventsService). Este evento só espelha para a sala e exige que o
    // emissor seja o motorista da corrida.
    if (client.data?.role !== Role.DRIVER || !(await this.podeEntrarNaSalaDaCorrida(client, payload?.rideId))) {
      throw new WsException('Acesso negado a esta corrida');
    }

    this.driverSockets.set(driverId, client.id);
    await client.join(`ride:${payload.rideId}`);

    this.server.to(`ride:${payload.rideId}`).emit('ride.accepted', {
      rideId: payload.rideId,
      driverId,
      estimatedArrivalMinutes: payload.estimatedArrivalMinutes ?? null,
      timestamp: new Date().toISOString(),
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // ride.arrived  ─  motorista chegou ao local de embarque
  // Broadcast: ride room → 'ride.driver_arrived'
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('ride.arrived')
  async handleDriverArrived(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { rideId: string },
  ) {
    await this.assertDentroDoLimite(client.data?.userId, 'ride.arrived', 10, 60);
    if (client.data?.role !== Role.DRIVER || !(await this.podeEntrarNaSalaDaCorrida(client, payload?.rideId))) {
      throw new WsException('Acesso negado a esta corrida');
    }
    this.server.to(`ride:${payload.rideId}`).emit('ride.driver_arrived', {
      rideId: payload.rideId,
      driverId: client.data?.userId,
      timestamp: new Date().toISOString(),
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // ride.complete  ─  corrida finalizada
  // Broadcast: ride room → 'ride.completed'  e encerra a sala
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('ride.complete')
  async handleRideComplete(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { rideId: string },
  ) {
    // TD-M13: valores financeiros (distanciaKm/duracaoMinutos/valorTotal) NÃO
    // vêm mais do cliente — o fechamento real é REST (CorridasService.finalizar,
    // que capa a distância — TD-A09) e emite `ride.completed` com os valores
    // corretos via RideEventsService. Aqui só notificamos que a corrida
    // terminou; e não expulsamos ninguém da sala à força (era um DoS de
    // tempo real: qualquer socket na sala derrubava a corrida ativa alheia).
    await this.assertDentroDoLimite(client.data?.userId, 'ride.complete', 10, 60);
    if (!(await this.podeEntrarNaSalaDaCorrida(client, payload?.rideId))) {
      throw new WsException('Acesso negado a esta corrida');
    }
    this.server.to(`ride:${payload.rideId}`).emit('ride.completed', {
      rideId: payload.rideId,
      timestamp: new Date().toISOString(),
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // ride.cancel  ─  corrida cancelada (driver ou passageiro)
  // Broadcast: ride room → 'ride.cancelled'  e encerra a sala
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('ride.cancel')
  async handleRideCancel(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: {
      rideId: string;
      motivo: string;
      cancelledBy: 'DRIVER' | 'PASSENGER';
    },
  ) {
    // TD-M13: só um participante da corrida emite; sem `socketsLeave` forçado
    // (era o vetor de DoS de tempo real). O cancelamento efetivo é REST.
    await this.assertDentroDoLimite(client.data?.userId, 'ride.cancel', 10, 60);
    if (!(await this.podeEntrarNaSalaDaCorrida(client, payload?.rideId))) {
      throw new WsException('Acesso negado a esta corrida');
    }
    // Certificação de produção (Gestão Operacional — 3ª passada): motivo não
    // é persistido por este handler (é só espelho de broadcast — a razão
    // real de cancelamento é um enum gravado via REST), mas um valor
    // arbitrariamente grande ainda seria propagado pra todos os sockets da
    // sala — cap defensivo contra abuso de tamanho de frame.
    const motivo = typeof payload?.motivo === 'string' ? payload.motivo.slice(0, 500) : null;
    this.server.to(`ride:${payload.rideId}`).emit('ride.cancelled', {
      rideId: payload.rideId,
      motivo,
      cancelledBy: payload.cancelledBy,
      timestamp: new Date().toISOString(),
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // Server-side helpers — injetados em outros services para emitir eventos
  // ─────────────────────────────────────────────────────────────────────

  /** Envia notificação para um passageiro específico via sala pessoal */
  notifyPassenger(
    passengerId: string,
    notification: {
      type: string;
      title: string;
      body: string;
      data?: Record<string, any>;
    },
  ) {
    this.server.to(`user:${passengerId}`).emit('passenger.notification', {
      ...notification,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Emite um evento qualquer só pra sala pessoal de um usuário — usado pela
   * Central de Notificações (NotificationsService.create) pra atualizar a
   * lista/badge do app em tempo real (Cenário 1: app aberto) sem precisar de
   * um gateway dedicado. Reaproveita a mesma sala `user:${id}` já usada por
   * notifyPassenger.
   */
  notifyUser(userId: string, event: string, data: any) {
    this.server.to(`user:${userId}`).emit(event, {
      ...data,
      timestamp: new Date().toISOString(),
    });
  }

  /** Emite evento para todos numa tenant (ex: novo motorista aprovado) */
  broadcastToTenant(tenantId: string, event: string, data: any) {
    this.server.to(`tenant:${tenantId}`).emit(event, {
      ...data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * TD-A11: emite só para a sala operacional da tenant — papéis de painel
   * (Matriz / franqueado), nunca motorista/passageiro. Usado para os eventos
   * de corrida (com GPS) que antes iam para a sala ampla `tenant:<id>`.
   */
  broadcastToTenantOps(tenantId: string, event: string, data: any) {
    this.server.to(`tenant:${tenantId}:ops`).emit(event, {
      ...data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Novo cadastro de motorista/passageiro (painel, app ou Central de
   * Atendimento): avisa as listagens abertas para recarregarem. Payload só
   * com ids — nenhum dado pessoal trafega no socket; a lista relê pela API,
   * que reaplica escopo de tenant e RBAC. Vai para a sala operacional da
   * franquia (papéis de painel) e para a sala da Matriz (que enxerga a rede
   * inteira, mesmo sem estar na sala daquele tenant). OPERACAO (franquia,
   * unidade própria ou White Label recém-cadastrada) chega sem tenantId — só a
   * Matriz recebe, e o painel acende o alerta do botão Franquias.
   */
  notificarNovoCadastro(tipo: TipoNovoCadastro, id: string, tenantId: string | null | undefined) {
    if (!this.server) return; // gateway ainda não inicializado (boot/testes)
    const payload = { tipo, id, tenantId: tenantId ?? null, timestamp: new Date().toISOString() };
    const salas = [SALA_MATRIZ_OPS, ...(tenantId ? [`tenant:${tenantId}:ops`] : [])];
    this.server.to(salas).emit('cadastro.novo', payload);
  }

  /**
   * Emite evento pra TODOS os clientes conectados, sem sala — usado para
   * registros de rede (tenant_id NULL, ex.: Geofence/StrategicPoint/UrbanEvent
   * criados pela Matriz), que qualquer franquia/app deve refletir.
   */
  broadcastGlobal(event: string, data: any) {
    this.server.emit(event, {
      ...data,
      timestamp: new Date().toISOString(),
    });
  }

  /** Emite evento para a sala de uma corrida (ex: atualização de status via REST) */
  broadcastToRide(rideId: string, event: string, data: any) {
    this.server.to(`ride:${rideId}`).emit(event, {
      ...data,
      timestamp: new Date().toISOString(),
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────────────────────────────

  private verifyToken(client: Socket): JwtPayload | null {
    const raw =
      (client.handshake.auth as any)?.token ??
      client.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '') ??
      // Painel: token só no cookie HttpOnly — o navegador o envia no handshake
      // da mesma origem (nginx faz proxy de /socket.io). Ver auth/session-cookies.ts.
      accessDoHandshake(client.handshake.headers?.cookie);

    if (!raw) return null;
    try {
      return this.jwtService.verify<JwtPayload>(raw, {
        secret: this.configService.get('JWT_SECRET'),
      });
    } catch {
      return null;
    }
  }
}
