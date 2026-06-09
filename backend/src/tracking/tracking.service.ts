import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Location } from './entities/location.entity';
import { UpdateLocationDto } from './dto/update-location.dto';

@Injectable()
export class TrackingService {
  constructor(
    @InjectRepository(Location)
    private readonly repo: Repository<Location>,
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
}
