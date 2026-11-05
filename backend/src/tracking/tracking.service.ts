import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Location } from './entities/location.entity';
import { UpdateLocationDto } from './dto/update-location.dto';
import { MapsService, RouteResult } from './maps.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { haversineKm } from '../common/utils/haversine.util';
import { RideEventsService } from '../ride-events/ride-events.service';
import { EventsGateway } from '../events/events.gateway';
import { GeofenceRulesService } from '../geofences/geofence-rules.service';

// Card 02 — Corrida Aceita / Estado 08 — Chegada ao Destino. Mesma técnica de
// estimativa em linha reta (haversine) já usada em CorridasService, agora
// também comparando contra o destino (não só a origem).
const ARRIVAL_ZONE_KM = 0.1; // 100m
const READY_FOR_ARRIVAL_KM = 0.05; // 50m

// P0-17 / F5-10 — status em que o ping do motorista pertence à corrida dele
// (trajeto até o embarque e a viagem). O envio em segundo plano não sabe qual
// corrida está ativa; o servidor resolve pelo motorista do JWT.
const STATUS_CORRIDA_COM_TRILHA = [
  CorridaStatus.MOTORISTA_ACEITO, CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU, CorridaStatus.EM_ANDAMENTO,
];

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

// Não-master é sempre restrito ao próprio tenant — ignora tenantId da query quando
// vier de fora (mesmo padrão de wallets/corridas: MASTER_ADMIN/SUPER_ADMIN bypass global).
function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  // TD-M03: fail-CLOSED — franquia sem tenant vinculado → 403 (segurança
  // física: estas leituras expõem GPS de motoristas em tempo real).
  return resolveTenantScope(requester, tenantId, { adminRoles: MASTER_ROLES });
}

@Injectable()
export class TrackingService {
  constructor(
    @InjectRepository(Location)
    private readonly repo: Repository<Location>,
    @InjectRepository(Corrida)
    private readonly corridasRepository: Repository<Corrida>,
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    private readonly mapsService: MapsService,
    private readonly rideEventsService: RideEventsService,
    private readonly eventsGateway: EventsGateway,
    // COMP-F1-03 — opcional: testes unitários antigos montam o serviço sem ele.
    @Optional() private readonly geofenceRules?: GeofenceRulesService,
  ) {}

  // Hardening M-08 (CRÍTICO): driverId/tenantId do corpo NUNCA são autoritativos.
  // Pra um DRIVER, o motorista é resolvido pelo JWT — e o ping é sempre gravado
  // com o id/tenant reais dele. Antes, um DRIVER gravava ping GPS com driverId
  // e tenantId arbitrários (spoof de posição de concorrente + escrita
  // cross-tenant + disparo de transições em corridas alheias), confirmado ao vivo.
  // Pra MASTER/SUPER (uso administrativo/simulação), o driverId do corpo é
  // aceito, mas o tenant vem sempre do cadastro real do motorista, não do corpo.
  async updateLocation(dto: UpdateLocationDto, requester?: RequestingUser): Promise<Location> {
    let rideId = dto.rideId;
    let driverId: string;
    let tenantId: string;

    if (!requester || !MASTER_ROLES.includes(requester.role)) {
      if (!requester?.sub) throw new ForbiddenException('Sessão inválida');
      const motorista = await this.motoristasRepository.findOne({ where: { userId: requester.sub } });
      if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
      driverId = motorista.id;
      tenantId = motorista.tenantId;
      // rideId só é aceito se a corrida for realmente deste motorista.
      if (rideId) {
        const corrida = await this.corridasRepository.findOne({ where: { id: rideId } });
        if (!corrida || corrida.motoristaId !== driverId) rideId = undefined;
      }
      // P0-17 — sem rideId (tarefa de GPS em segundo plano): o ping vai para a
      // corrida ao vivo deste motorista, se houver — a trilha não tem buracos
      // quando o app sai da tela.
      if (!rideId) {
        const ativa = await this.corridasRepository.findOne({
          where: { motoristaId: driverId, tenantId, status: In(STATUS_CORRIDA_COM_TRILHA) },
          select: { id: true },
        }).catch(() => null); // falha aqui nunca derruba o ping em si
        rideId = ativa?.id;
      }
    } else {
      if (!dto.driverId) throw new BadRequestException('driverId é obrigatório para registrar localização em nome de um motorista');
      const motorista = await this.motoristasRepository.findOne({ where: { id: dto.driverId } });
      if (!motorista) throw new NotFoundException('Motorista não encontrado');
      driverId = motorista.id;
      tenantId = motorista.tenantId; // tenant real, nunca o do corpo
    }

    const location = this.repo.create({
      ...dto, driverId, tenantId, rideId, recordedAt: new Date(dto.recordedAt),
    });
    const saved = await this.repo.save(location);
    // P0-18 — o ping que persiste a trilha é o MESMO que alimenta o mapa do
    // passageiro: `driver.location` na sala `ride:<id>` (só participantes
    // entram nela, ver EventsGateway.podeEntrarNaSalaDaCorrida). REST e não
    // WS no app porque o envio em segundo plano (TaskManager) é HTTP.
    if (rideId) this.retransmitirParaCorrida(saved);
    // Aguardado (não fire-and-forget) pra ficar determinístico — mas erro
    // aqui nunca derruba o ping de localização em si (mesma filosofia de
    // "falha isolada não derruba" já usada nos pollings do app mobile).
    // As detecções de zona buscam a corrida por motoristaId = driverId (o id
    // real resolvido acima) — um motorista só consegue mover a PRÓPRIA corrida.
    await this.detectarZonaDeChegada(driverId, dto.latitude, dto.longitude).catch(() => {});
    await this.detectarZonaDeParada(driverId, dto.latitude, dto.longitude).catch(() => {});
    await this.detectarZonaDeDestino(driverId, dto.latitude, dto.longitude).catch(() => {});
    return saved;
  }

  private retransmitirParaCorrida(l: Location): void {
    try {
      this.eventsGateway.broadcastToRide(l.rideId, 'driver.location', {
        driverId: l.driverId,
        rideId: l.rideId,
        lat: l.latitude,
        lng: l.longitude,
        heading: l.heading ?? null,
        speed: l.speed ?? null,
        recordedAt: l.recordedAt instanceof Date ? l.recordedAt.toISOString() : l.recordedAt,
      });
    } catch {
      // gateway ainda não inicializado (boot/testes) — o ping já foi gravado.
    }
  }

  // Card 02 — Corrida Aceita. `driverId` aqui é Motorista.id (mesmo campo já
  // usado em getDriverPositions/getDriversOnline). Só persiste — nenhuma
  // tela consome ainda; broadcast de 100m é preparação real pro Card 03, não
  // exibido em lugar nenhum hoje.
  private async detectarZonaDeChegada(driverId: string, lat: number, lng: number): Promise<void> {
    const corrida = await this.corridasRepository.findOne({
      where: { motoristaId: driverId, status: In([CorridaStatus.MOTORISTA_ACEITO, CorridaStatus.MOTORISTA_A_CAMINHO]) },
    });
    if (!corrida || corrida.origemLat == null || corrida.origemLng == null) return;
    if (corrida.readyForArrivalAt != null) return; // já cruzou os dois limiares — nada a fazer

    const distanciaKm = haversineKm(lat, lng, Number(corrida.origemLat), Number(corrida.origemLng));

    if (corrida.arrivalZoneEnteredAt == null && distanciaKm <= ARRIVAL_ZONE_KM) {
      await this.corridasRepository.update(corrida.id, { arrivalZoneEnteredAt: new Date() });
      // Antes ia direto pro EventsGateway, pulando RideEventsService — era a
      // única das transições do ciclo que não ficava persistida/auditada em
      // ride_events (todas as outras, inclusive RIDE_FINISHING logo abaixo,
      // já passavam por aqui). `registrar()` já persiste E emite (mesmo
      // padrão), então isto substitui o broadcast direto, não soma a ele.
      await this.rideEventsService.registrar({
        rideId: corrida.id, tenantId: corrida.tenantId, event: 'driver.near_pickup',
        latitude: lat, longitude: lng, metadata: { driverId, distanciaKm },
      });
    }
    if (distanciaKm <= READY_FOR_ARRIVAL_KM) {
      await this.corridasRepository.update(corrida.id, { readyForArrivalAt: new Date() });
    }
  }

  // Estado 08 — Chegada ao Destino. Mesmo mecanismo do embarque acima, mas
  // só roda durante EM_ANDAMENTO e compara contra destinoLat/Lng. Aos 100m
  // prepara a finalização (RIDE_FINISHING, real — diferente de
  // driver.near_pickup, que é só preparação sem tela nenhuma consumindo);
  // aos 50m marca destinoReadyAt, que o app usa pra abrir automaticamente o
  // Card "Finalizar Corrida".
  private async detectarZonaDeDestino(driverId: string, lat: number, lng: number): Promise<void> {
    const corrida = await this.corridasRepository.findOne({
      where: { motoristaId: driverId, status: CorridaStatus.EM_ANDAMENTO },
    });
    if (!corrida || corrida.destinoLat == null || corrida.destinoLng == null) return;
    if (corrida.destinoReadyAt != null) return;

    const distanciaKm = haversineKm(lat, lng, Number(corrida.destinoLat), Number(corrida.destinoLng));

    if (corrida.destinoZoneEnteredAt == null && distanciaKm <= ARRIVAL_ZONE_KM) {
      await this.corridasRepository.update(corrida.id, { destinoZoneEnteredAt: new Date() });
      await this.rideEventsService.registrar({
        rideId: corrida.id, tenantId: corrida.tenantId, event: 'RIDE_FINISHING',
        latitude: lat, longitude: lng, metadata: { distanciaKm },
      });
    }
    if (distanciaKm <= READY_FOR_ARRIVAL_KM) {
      await this.corridasRepository.update(corrida.id, { destinoReadyAt: new Date() });
    }
  }

  // Dinâmica de paradas — mesmo mecanismo de detectarZonaDeChegada/Destino,
  // mas mira a PRIMEIRA parada ainda não visitada (`chegadaAt == null`, ver
  // CorridasService.chegarNaParada). Só informativo (emite `driver.near_stop`
  // via RideEventsService, que já persiste + notifica ride/tenant) — a
  // transição real (`chegadaAt` em si) continua manual via
  // PATCH /:id/paradas/:index/chegar, mesmo princípio do "CHEGUEI" no embarque.
  private async detectarZonaDeParada(driverId: string, lat: number, lng: number): Promise<void> {
    const corrida = await this.corridasRepository.findOne({
      where: { motoristaId: driverId, status: CorridaStatus.EM_ANDAMENTO },
    });
    if (!corrida?.paradas?.length) return;

    const paradaIndex = corrida.paradas.findIndex((p) => !p.chegadaAt);
    if (paradaIndex === -1) return; // todas já visitadas
    const parada = corrida.paradas[paradaIndex];
    if (parada.lat == null || parada.lng == null) return;

    if (parada.zonaEnteradaAt) return; // já emitido pra esta parada — não repete a cada ping

    const distanciaKm = haversineKm(lat, lng, Number(parada.lat), Number(parada.lng));
    if (distanciaKm <= ARRIVAL_ZONE_KM) {
      const paradas = [...corrida.paradas];
      paradas[paradaIndex] = { ...parada, zonaEnteradaAt: new Date().toISOString() };
      await this.corridasRepository.update(corrida.id, { paradas });
      await this.rideEventsService.registrar({
        rideId: corrida.id, tenantId: corrida.tenantId, event: 'driver.near_stop',
        latitude: lat, longitude: lng, metadata: { driverId, distanciaKm, paradaIndex },
      });
    }
  }

  async getLatestByRide(rideId: string, requester: RequestingUser): Promise<Location> {
    const tenantId = scopedTenantId(requester);
    const location = await this.repo.findOne({
      where: tenantId ? { rideId, tenantId } : { rideId },
      order: { recordedAt: 'DESC' },
    });
    if (!location) throw new NotFoundException('Localização não encontrada para esta corrida');
    return location;
  }

  async getLatestByDriver(driverId: string, requester: RequestingUser): Promise<Location> {
    const tenantId = scopedTenantId(requester);
    const location = await this.repo.findOne({
      where: tenantId ? { driverId, tenantId } : { driverId },
      order: { recordedAt: 'DESC' },
    });
    if (!location) throw new NotFoundException('Localização não encontrada para este motorista');
    return location;
  }

  async getHistoryByRide(rideId: string, requester: RequestingUser, limit = 100): Promise<Location[]> {
    const tenantId = scopedTenantId(requester);
    return this.repo.find({
      where: tenantId ? { rideId, tenantId } : { rideId },
      order: { recordedAt: 'ASC' },
      take: limit,
    });
  }

  async getDriversOnline(requester: RequestingUser, tenantIdParam?: string): Promise<{ driverId: string; lat: number; lng: number; recordedAt: Date }[]> {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const cutoff = new Date(Date.now() - 5 * 60 * 1000); // last 5 min
    const q = this.repo.createQueryBuilder('l')
      .distinctOn(['l.driver_id'])
      .select('l.driver_id', 'driverId')
      .addSelect('l.latitude', 'lat')
      .addSelect('l.longitude', 'lng')
      .addSelect('l.recorded_at', 'recordedAt')
      // "Online" = motorista ATIVO com ping válido nos últimos 5 min. Sem o
      // INNER JOIN, motorista suspenso/bloqueado com o app aberto contava como
      // online no Dashboard (regra de negócio: online = ativo + sessão válida).
      .innerJoin('motoristas', 'm', "m.id = l.driver_id AND m.status = 'ATIVO' AND m.deleted_at IS NULL")
      .where('l.recorded_at >= :cutoff', { cutoff })
      .orderBy('l.driver_id')
      .addOrderBy('l.recorded_at', 'DESC');
    if (tenantId) q.andWhere('l.tenant_id = :tenantId', { tenantId });
    return q.getRawMany();
  }

  // Última posição conhecida de cada motorista com ping nas últimas 24h (não só
  // os "online agora" de getDriversOnline — usado pelos mapas ao vivo, que
  // também mostram motoristas recém-offline com a última posição real em vez
  // de simplesmente sumir do mapa). `onlineSinceMinutes` é uma aproximação
  // (não faz detecção de gap): tempo desde o ping mais antigo dentro de uma
  // janela de 6h pra trás, só calculado pra quem está dentro do corte de
  // "online agora" (5 min) — motoristas fora do corte voltam com null.
  async getDriverPositions(requester: RequestingUser, tenantIdParam?: string): Promise<{ driverId: string; lat: number; lng: number; recordedAt: Date; onlineSinceMinutes: number | null }[]> {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const onlineCutoff = new Date(Date.now() - 5 * 60 * 1000);
    const positionsLookback = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const sinceLookback = new Date(Date.now() - 6 * 60 * 60 * 1000);

    const latestQ = this.repo.createQueryBuilder('l')
      .distinctOn(['l.driver_id'])
      .select('l.driver_id', 'driverId')
      .addSelect('l.latitude', 'lat')
      .addSelect('l.longitude', 'lng')
      .addSelect('l.recorded_at', 'recordedAt')
      .where('l.recorded_at >= :positionsLookback', { positionsLookback })
      .orderBy('l.driver_id')
      .addOrderBy('l.recorded_at', 'DESC');
    if (tenantId) latestQ.andWhere('l.tenant_id = :tenantId', { tenantId });
    const latest: { driverId: string; lat: number; lng: number; recordedAt: Date }[] = await latestQ.getRawMany();

    const sinceQ = this.repo.createQueryBuilder('l')
      .select('l.driver_id', 'driverId')
      .addSelect('MIN(l.recorded_at)', 'since')
      .where('l.recorded_at >= :sinceLookback', { sinceLookback })
      .groupBy('l.driver_id');
    if (tenantId) sinceQ.andWhere('l.tenant_id = :tenantId', { tenantId });
    const since: { driverId: string; since: Date }[] = await sinceQ.getRawMany();
    const sinceByDriver = new Map(since.map((s) => [s.driverId, new Date(s.since)]));

    const now = Date.now();
    return latest.map((l) => {
      const isOnline = new Date(l.recordedAt) >= onlineCutoff;
      const onlineSince = isOnline ? sinceByDriver.get(l.driverId) : undefined;
      return {
        ...l,
        onlineSinceMinutes: onlineSince ? Math.round((now - onlineSince.getTime()) / 60000) : null,
      };
    });
  }

  async calculateRoute(
    originLat: number, originLng: number,
    destLat: number, destLng: number,
  ): Promise<RouteResult> {
    return this.mapsService.getRoute(originLat, originLng, destLat, destLng);
  }

  async geocodeAddress(address: string) {
    return this.mapsService.geocode(address);
  }

  async reverseGeocode(lat: number, lng: number) {
    return this.mapsService.reverseGeocode(lat, lng);
  }

  async getSpeedLimit(lat: number, lng: number): Promise<{ speedLimitKmh: number | null }> {
    const speedLimitKmh = await this.mapsService.getSpeedLimitKmh(lat, lng);
    return { speedLimitKmh };
  }

  async getNearbyGasStations(lat: number, lng: number, radiusMeters?: number) {
    return this.mapsService.getNearbyGasStations(lat, lng, radiusMeters);
  }

  // COMP-F1-03 — busca restrita à área de atendimento do tenant do usuário
  // (JWT). Falha ao ler as cercas nunca derruba a busca: cai no viés antigo.
  async placesAutocomplete(input: string, sessionToken: string, lat?: number, lng?: number, tenantId?: string | null) {
    const restricao = tenantId && this.geofenceRules
      ? await this.geofenceRules.retanguloDaCobertura(tenantId).catch(() => null)
      : null;
    return this.mapsService.placesAutocomplete(input, sessionToken, lat, lng, restricao);
  }

  async placeDetails(placeId: string, sessionToken: string) {
    return this.mapsService.placeDetails(placeId, sessionToken);
  }
}
