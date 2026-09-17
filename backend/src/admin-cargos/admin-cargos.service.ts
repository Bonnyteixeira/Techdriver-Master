import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminCargo } from './entities/admin-cargo.entity';
import { User } from '../users/entities/user.entity';
import { CreateAdminCargoDto, UpdateAdminCargoDto } from './dto/admin-cargo.dto';

@Injectable()
export class AdminCargosService {
  constructor(
    @InjectRepository(AdminCargo)
    private readonly repo: Repository<AdminCargo>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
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
    const { id: _ignoredId, tenantId: _ignoredTenantId, ...safeDto } = dto as UpdateAdminCargoDto & { id?: unknown; tenantId?: unknown };
    await this.repo.update(id, safeDto);
    return this.findOne(id);
  }

  // Achado real (Auditoria Enterprise Platinum): não havia FK nem checagem
  // nenhuma entre users.cargo_id e admin_cargos — excluir um cargo em uso
  // deixava usuários com cargoId apontando para um registro inexistente
  // (reproduzido ao vivo). O frontend já esperava esse bloqueio (mensagem
  // de erro pronta pra isso, nunca disparada de verdade); agora dispara.
  async remove(id: string): Promise<void> {
    await this.findOne(id);
    const emUso = await this.usersRepo.count({ where: { cargoId: id } });
    if (emUso > 0) {
      throw new ConflictException(`Não é possível excluir: ${emUso} usuário(s) ainda usam este cargo.`);
    }
    await this.repo.delete(id);
  }

  async duplicate(id: string): Promise<AdminCargo> {
    const original = await this.findOne(id);
    return this.repo.save(this.repo.create({
      ...original, id: undefined, nome: `${original.nome} • Cópia`, createdAt: undefined, updatedAt: undefined,
    }));
  }
}
