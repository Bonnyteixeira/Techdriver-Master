import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Location } from './entities/location.entity';
import { UpdateLocationDto } from './dto/update-location.dto';
import { MapsService, RouteResult } from './maps.service';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  role: Role;
  tenantId?: string | null;
}

// Não-master é sempre restrito ao próprio tenant — ignora tenantId da query quando
// vier de fora (mesmo padrão de wallets/corridas: MASTER_ADMIN/SUPER_ADMIN bypass global).
function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  return MASTER_ROLES.includes(requester.role) ? tenantId : (requester.tenantId ?? undefined);
}

@Injectable()
export class TrackingService {
  constructor(
    @InjectRepository(Location)
    private readonly repo: Repository<Location>,
    private readonly mapsService: MapsService,
  ) {}

  async updateLocation(dto: UpdateLocationDto): Promise<Location> {
    const location = this.repo.create({ ...dto, recordedAt: new Date(dto.recordedAt) });
    return this.repo.save(location);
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
}
