import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RideEvent } from './entities/ride-event.entity';
import { EventsGateway } from '../events/events.gateway';

// Ponto único que satisfaz a regra de negócio do prompt do usuário: "Todo
// evento deve: Persistir no banco / Emitir websocket / Atualizar frontend /
// Atualizar mobile". Persistência (ride_events) e broadcast SEMPRE
// acontecem juntos, nunca um sem o outro — CorridasService e TrackingService
// chamam só isto, nunca gravam RideEvent nem emitem broadcastToRide/
// broadcastToTenant diretamente.
//
// Broadcast duplo — sala `ride:<id>` (quem já deu `ride.join`, hoje só o
// motorista/passageiro daquela corrida específica) E sala `tenant:<id>`
// (todo usuário logado do tenant entra automaticamente ao conectar, ver
// EventsGateway.handleConnection) — achado real da certificação: sem o
// segundo broadcast, o Painel Master (Corridas em Tempo Real, Central
// Operacional) nunca recebia NENHUM destes eventos — ele nunca chama
// `ride.join` pra uma corrida específica — e por isso dependia 100% de
// polling (setInterval) pra se atualizar. Mobile continua recebendo pela
// sala de corrida como sempre recebeu; nada mudou pra ele.
@Injectable()
export class RideEventsService {
  constructor(
    @InjectRepository(RideEvent)
    private readonly repo: Repository<RideEvent>,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async registrar(params: {
    rideId: string;
    tenantId: string;
    event: string;
    latitude?: number | null;
    longitude?: number | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<RideEvent> {
    const saved = await this.repo.save(
      this.repo.create({
        rideId: params.rideId,
        tenantId: params.tenantId,
        event: params.event,
        latitude: params.latitude ?? null,
        longitude: params.longitude ?? null,
        metadata: params.metadata ?? null,
      }),
    );

    const payload = {
      corridaId: params.rideId,
      tenantId: params.tenantId,
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
      ...params.metadata,
    };
    this.eventsGateway.broadcastToRide(params.rideId, params.event, payload);
    // TD-A11: o segundo broadcast (Painel Master / Central Operacional) agora
    // vai para a sala OPERACIONAL da tenant — só papéis de painel — em vez da
    // sala ampla `tenant:<id>`, onde todo motorista/passageiro logado recebia,
    // em tempo real, a geolocalização de TODAS as corridas da franquia.
    this.eventsGateway.broadcastToTenantOps(params.tenantId, params.event, payload);

    return saved;
  }

  async listByRide(rideId: string): Promise<RideEvent[]> {
    return this.repo.find({ where: { rideId }, order: { createdAt: 'ASC' } });
  }
}
