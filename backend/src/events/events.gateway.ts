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
import { Logger } from '@nestjs/common';
import { getAllowedOrigins } from '../common/utils/cors-origins.util';
import { MetricsService } from '../observability/metrics.service';

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  tenantId?: string;
}

// P7/P9 (hardening): CORS aberto (`*`) combinado com `credentials: true` era
// um achado de segurança real (doc/SECURITY.md §22) — agora usa a mesma
// allowlist do CORS HTTP.
@WebSocketGateway({
  cors: { origin: getAllowedOrigins(), credentials: true },
  namespace: '/events',
  transports: ['websocket', 'polling'],
})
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
  ) {}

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

    // Tenant room (receives broadcast to all users in tenant)
    if (payload.tenantId) {
      await client.join(`tenant:${payload.tenantId}`);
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
  // driver.location.update  ─  motorista envia posição em tempo real
  // Payload: { rideId, lat, lng, heading?, speed? }
  // Broadcast: ride room → 'driver.location'
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('driver.location.update')
  handleLocationUpdate(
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

    // Passageiro entra na sala da corrida para receber atualizações
    await client.join(`ride:${payload.rideId}`);

    this.server.to(`tenant:${tenantId}`).emit('ride.requested', {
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
  handleDriverArrived(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { rideId: string },
  ) {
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
  handleRideComplete(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: {
      rideId: string;
      distanciaKm: number;
      duracaoMinutos: number;
      valorTotal: number;
    },
  ) {
    this.server.to(`ride:${payload.rideId}`).emit('ride.completed', {
      ...payload,
      timestamp: new Date().toISOString(),
    });
    // Remove todos da sala após finalizar
    this.server.in(`ride:${payload.rideId}`).socketsLeave(`ride:${payload.rideId}`);
  }

  // ─────────────────────────────────────────────────────────────────────
  // ride.cancel  ─  corrida cancelada (driver ou passageiro)
  // Broadcast: ride room → 'ride.cancelled'  e encerra a sala
  // ─────────────────────────────────────────────────────────────────────

  @SubscribeMessage('ride.cancel')
  handleRideCancel(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: {
      rideId: string;
      motivo: string;
      cancelledBy: 'DRIVER' | 'PASSENGER';
    },
  ) {
    this.server.to(`ride:${payload.rideId}`).emit('ride.cancelled', {
      ...payload,
      timestamp: new Date().toISOString(),
    });
    this.server.in(`ride:${payload.rideId}`).socketsLeave(`ride:${payload.rideId}`);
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
      client.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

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
