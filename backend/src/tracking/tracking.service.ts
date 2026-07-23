import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Location } from './entities/location.entity';
import { UpdateLocationDto } from './dto/update-location.dto';
import { MapsService, RouteResult } from './maps.service';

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

  async getLatestByRide(rideId: string): Promise<Location> {
    const location = await this.repo.findOne({
      where: { rideId },
      order: { recordedAt: 'DESC' },
    });
    if (!location) throw new NotFoundException('Localização não encontrada para esta corrida');
    return location;
  }

  async getLatestByDriver(driverId: string): Promise<Location> {
    const location = await this.repo.findOne({
      where: { driverId },
      order: { recordedAt: 'DESC' },
    });
    if (!location) throw new NotFoundException('Localização não encontrada para este motorista');
    return location;
  }

  async getHistoryByRide(rideId: string, limit = 100): Promise<Location[]> {
    return this.repo.find({
      where: { rideId },
      order: { recordedAt: 'ASC' },
      take: limit,
    });
  }

  async getDriversOnline(tenantId?: string): Promise<{ driverId: string; lat: number; lng: number; recordedAt: Date }[]> {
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

  async calculateRoute(
    originLat: number, originLng: number,
    destLat: number, destLng: number,
  ): Promise<RouteResult> {
    return this.mapsService.getRoute(originLat, originLng, destLat, destLng);
  }
}
