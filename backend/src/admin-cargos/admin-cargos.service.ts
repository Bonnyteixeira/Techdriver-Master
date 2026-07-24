import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminCargo } from './entities/admin-cargo.entity';
import { CreateAdminCargoDto, UpdateAdminCargoDto } from './dto/admin-cargo.dto';

@Injectable()
export class AdminCargosService {
  constructor(
    @InjectRepository(AdminCargo)
    private readonly repo: Repository<AdminCargo>,
  ) {}

  async list(tenantId?: string): Promise<AdminCargo[]> {
    const q = this.repo.createQueryBuilder('c').orderBy('c.nome', 'ASC');
    if (tenantId) q.where('c.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async findOne(id: string): Promise<AdminCargo> {
    const cargo = await this.repo.findOne({ where: { id } });
    if (!cargo) throw new NotFoundException('Cargo não encontrado');
    return cargo;
  }

  async create(tenantId: string, dto: CreateAdminCargoDto): Promise<AdminCargo> {
    return this.repo.save(this.repo.create({ ...dto, tenantId }));
  }

  async update(id: string, dto: UpdateAdminCargoDto): Promise<AdminCargo> {
    await this.findOne(id);
    await this.repo.update(id, { ...dto });
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.repo.delete(id);
  }

  async duplicate(id: string): Promise<AdminCargo> {
    const original = await this.findOne(id);
    return this.repo.save(this.repo.create({
      ...original, id: undefined, nome: `${original.nome} • Cópia`, createdAt: undefined, updatedAt: undefined,
    }));
  }
}
