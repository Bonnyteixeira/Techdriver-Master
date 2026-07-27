import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DynamicFareRule, DynamicFareStatus } from './entities/dynamic-fare-rule.entity';
import { CreateDynamicFareRuleDto, UpdateDynamicFareRuleDto } from './dto/dynamic-fare-rule.dto';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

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

  // requester opcional: chamado internamente por update/remove/toggleActive/duplicate
  // sem requester (a checagem já é feita por eles logo em seguida sobre o mesmo registro).
  async findOne(id: string, requester?: RequestingUser): Promise<DynamicFareRule> {
    const rule = await this.repo.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('Regra de tarifa dinâmica não encontrada');
    if (requester) assertTenantAccess(rule.tenantId, requester);
    return rule;
  }

  async create(tenantId: string, dto: CreateDynamicFareRuleDto, requester: RequestingUser): Promise<DynamicFareRule> {
    assertTenantAccess(tenantId, requester);
    return this.repo.save(this.repo.create({ ...dto, tenantId }));
  }

  async update(id: string, dto: UpdateDynamicFareRuleDto, requester: RequestingUser): Promise<DynamicFareRule> {
    const rule = await this.findOne(id);
    assertTenantAccess(rule.tenantId, requester);
    await this.repo.update(id, { ...dto });
    return this.findOne(id);
  }

  async remove(id: string, requester: RequestingUser): Promise<void> {
    const rule = await this.findOne(id);
    assertTenantAccess(rule.tenantId, requester);
    await this.repo.delete(id);
  }

  async toggleActive(id: string, requester: RequestingUser): Promise<DynamicFareRule> {
    const rule = await this.findOne(id);
    assertTenantAccess(rule.tenantId, requester);
    const status = rule.status === DynamicFareStatus.ATIVO ? DynamicFareStatus.INATIVO : DynamicFareStatus.ATIVO;
    await this.repo.update(id, { status });
    return this.findOne(id);
  }

  async duplicate(id: string, requester: RequestingUser): Promise<DynamicFareRule> {
    const original = await this.findOne(id);
    assertTenantAccess(original.tenantId, requester);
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
