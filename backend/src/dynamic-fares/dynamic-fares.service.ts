import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DynamicFareRule, DynamicFareStatus } from './entities/dynamic-fare-rule.entity';
import { CreateDynamicFareRuleDto, UpdateDynamicFareRuleDto } from './dto/dynamic-fare-rule.dto';

@Injectable()
export class DynamicFaresService {
  constructor(
    @InjectRepository(DynamicFareRule)
    private readonly repo: Repository<DynamicFareRule>,
  ) {}

  async list(tenantId?: string): Promise<DynamicFareRule[]> {
    const q = this.repo.createQueryBuilder('r').orderBy('r.created_at', 'DESC');
    if (tenantId) q.where('r.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  async findOne(id: string): Promise<DynamicFareRule> {
    const rule = await this.repo.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('Regra de tarifa dinâmica não encontrada');
    return rule;
  }

  async create(tenantId: string, dto: CreateDynamicFareRuleDto): Promise<DynamicFareRule> {
    return this.repo.save(this.repo.create({ ...dto, tenantId }));
  }

  async update(id: string, dto: UpdateDynamicFareRuleDto): Promise<DynamicFareRule> {
    await this.findOne(id);
    await this.repo.update(id, { ...dto });
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.repo.delete(id);
  }

  async toggleActive(id: string): Promise<DynamicFareRule> {
    const rule = await this.findOne(id);
    const status = rule.status === DynamicFareStatus.ATIVO ? DynamicFareStatus.INATIVO : DynamicFareStatus.ATIVO;
    await this.repo.update(id, { status });
    return this.findOne(id);
  }

  async duplicate(id: string): Promise<DynamicFareRule> {
    const original = await this.findOne(id);
    return this.repo.save(this.repo.create({
      ...original,
      id: undefined,
      nome: `${original.nome} • Cópia`,
      status: DynamicFareStatus.INATIVO,
      createdAt: undefined,
      updatedAt: undefined,
    }));
  }
}
