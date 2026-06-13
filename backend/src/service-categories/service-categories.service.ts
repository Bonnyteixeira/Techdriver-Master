import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ServiceCategory, ServiceType } from './entities/service-category.entity';
import { CreateServiceCategoryDto } from './dto/create-service-category.dto';

@Injectable()
export class ServiceCategoriesService {
  constructor(
    @InjectRepository(ServiceCategory)
    private readonly repo: Repository<ServiceCategory>,
  ) {}

  async findAll(tenantId?: string, activeOnly = false): Promise<ServiceCategory[]> {
    const where: any = {};
    if (tenantId) where.tenantId = tenantId;
    if (activeOnly) where.active = true;
    return this.repo.find({ where, order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<ServiceCategory> {
    const cat = await this.repo.findOne({ where: { id } });
    if (!cat) throw new NotFoundException('Categoria de serviço não encontrada');
    return cat;
  }

  async findByType(serviceType: ServiceType, tenantId?: string): Promise<ServiceCategory[]> {
    const where: any = { serviceType, active: true };
    if (tenantId) where.tenantId = tenantId;
    return this.repo.find({ where });
  }

  async create(dto: CreateServiceCategoryDto): Promise<ServiceCategory> {
    const cat = this.repo.create(dto);
    return this.repo.save(cat);
  }

  async update(id: string, dto: Partial<CreateServiceCategoryDto>): Promise<ServiceCategory> {
    await this.findOne(id);
    await this.repo.update(id, dto as any);
    return this.findOne(id);
  }

  async toggleActive(id: string): Promise<ServiceCategory> {
    const cat = await this.findOne(id);
    await this.repo.update(id, { active: !cat.active });
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.repo.delete(id);
  }

  simulateFare(category: ServiceCategory, km: number, minutes: number): { fare: number; breakdown: object } {
    const calculated =
      Number(category.baseFare) +
      km * Number(category.pricePerKm) +
      minutes * Number(category.pricePerMinute);
    const fare = Math.max(calculated, Number(category.minimumFare));
    return {
      fare: Math.round(fare * 100) / 100,
      breakdown: {
        baseFare: Number(category.baseFare),
        distanceCharge: Math.round(km * Number(category.pricePerKm) * 100) / 100,
        timeCharge: Math.round(minutes * Number(category.pricePerMinute) * 100) / 100,
        minimumApplied: calculated < Number(category.minimumFare),
      },
    };
  }
}
