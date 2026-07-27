import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Veiculo, VeiculoStatus, VeiculoCategoria } from './entities/veiculo.entity';
import { CreateVeiculoDto } from './dto/create-veiculo.dto';
import { UpdateVeiculoDto } from './dto/update-veiculo.dto';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  role: Role;
  tenantId?: string | null;
}

function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  return MASTER_ROLES.includes(requester.role) ? tenantId : (requester.tenantId ?? undefined);
}

@Injectable()
export class VeiculosService {
  constructor(
    @InjectRepository(Veiculo)
    private readonly veiculosRepository: Repository<Veiculo>,
  ) {}

  async findAll(requester: RequestingUser, tenantIdParam?: string, motoristaId?: string, categoria?: VeiculoCategoria, status?: VeiculoStatus, page = 1, limit = 20) {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const query = this.veiculosRepository
      .createQueryBuilder('v')
      .where('v.deleted_at IS NULL');

    if (tenantId) query.andWhere('v.tenant_id = :tenantId', { tenantId });
    if (motoristaId) query.andWhere('v.motorista_id = :motoristaId', { motoristaId });
    if (categoria) query.andWhere('v.categoria = :categoria', { categoria });
    if (status) query.andWhere('v.status = :status', { status });

    const total = await query.getCount();
    const data = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('v.created_at', 'DESC')
      .getMany();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // requester opcional: usado internamente por update/block/activate/etc. sem
  // requester (a checagem de tenant já é feita por eles, mesmo padrão de HrService).
  async findOne(id: string, requester?: RequestingUser): Promise<Veiculo> {
    const veiculo = await this.veiculosRepository.findOne({ where: { id } });
    if (!veiculo) throw new NotFoundException('Veículo não encontrado');
    if (requester && !MASTER_ROLES.includes(requester.role) && veiculo.tenantId !== requester.tenantId) {
      throw new ForbiddenException('Acesso negado a veículo de outro tenant');
    }
    return veiculo;
  }

  async create(dto: CreateVeiculoDto): Promise<Veiculo> {
    const existing = await this.veiculosRepository.findOne({ where: { placa: dto.placa } });
    if (existing) throw new ConflictException('Placa já cadastrada');

    const veiculo = this.veiculosRepository.create(dto);
    return this.veiculosRepository.save(veiculo);
  }

  async update(id: string, dto: UpdateVeiculoDto, requester: RequestingUser): Promise<Veiculo> {
    await this.findOne(id, requester);
    await this.veiculosRepository.update(id, dto);
    return this.findOne(id);
  }

  async softDelete(id: string): Promise<void> {
    await this.findOne(id);
    await this.veiculosRepository.softDelete(id);
  }

  async activate(id: string, requester: RequestingUser): Promise<Veiculo> {
    await this.findOne(id, requester);
    await this.veiculosRepository.update(id, { status: VeiculoStatus.ATIVO, blockReason: null });
    return this.findOne(id);
  }

  async block(id: string, reason: string, requester: RequestingUser): Promise<Veiculo> {
    await this.findOne(id, requester);
    await this.veiculosRepository.update(id, { status: VeiculoStatus.BLOQUEADO, blockReason: reason });
    return this.findOne(id);
  }

  async setManutencao(id: string, requester: RequestingUser): Promise<Veiculo> {
    await this.findOne(id, requester);
    await this.veiculosRepository.update(id, { status: VeiculoStatus.EM_MANUTENCAO });
    return this.findOne(id);
  }

  async vincularMotorista(id: string, motoristaId: string, requester: RequestingUser): Promise<Veiculo> {
    await this.findOne(id, requester);
    await this.veiculosRepository.update(id, { motoristaId });
    return this.findOne(id);
  }

  async getStats(requester: RequestingUser, tenantIdParam?: string) {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const query = this.veiculosRepository
      .createQueryBuilder('v')
      .where('v.deleted_at IS NULL');

    if (tenantId) query.andWhere('v.tenant_id = :tenantId', { tenantId });

    const [total, ativos, manutencao, bloqueados] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('v.status = :s', { s: VeiculoStatus.ATIVO }).getCount(),
      query.clone().andWhere('v.status = :s', { s: VeiculoStatus.EM_MANUTENCAO }).getCount(),
      query.clone().andWhere('v.status = :s', { s: VeiculoStatus.BLOQUEADO }).getCount(),
    ]);

    return { total, ativos, manutencao, bloqueados };
  }
}
