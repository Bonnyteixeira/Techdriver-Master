import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ServiceCategory, ServiceType } from './entities/service-category.entity';
import { CreateServiceCategoryDto } from './dto/create-service-category.dto';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  role: Role;
  tenantId?: string | null;
}

// Governança TechDriver: a Matriz (MASTER/SUPER) pode configurar as categorias
// de QUALQUER franquia — informando o tenant alvo. O franqueado (TENANT_ADMIN/
// MANAGER) só opera as do PRÓPRIO tenant e nunca escolhe o tenant pelo corpo
// da requisição. Antes desta checagem o controller não escopava nada: um
// TENANT_ADMIN da Franquia A criava/editava/excluía categorias da Franquia B
// só mandando o id dela.
function resolveTenantAlvo(requester: RequestingUser, tenantIdInformado?: string | null): string {
  if (MASTER_ROLES.includes(requester.role)) {
    const alvo = tenantIdInformado ?? requester.tenantId ?? undefined;
    if (!alvo) {
      throw new BadRequestException(
        'Selecione a franquia na barra "Visualização da Rede" antes de criar a categoria — categorias e preços são configuração de cada unidade, não da rede.',
      );
    }
    return alvo;
  }
  if (!requester.tenantId) throw new ForbiddenException('Usuário sem tenant não pode configurar categorias.');
  return requester.tenantId;
}

function assertTenantAccess(recursoTenantId: string | null | undefined, requester: RequestingUser): void {
  if (MASTER_ROLES.includes(requester.role)) return;
  if (!recursoTenantId || recursoTenantId !== requester.tenantId) {
    throw new ForbiddenException('Acesso negado a categoria de outra franquia');
  }
}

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

  async findOneScoped(id: string, requester: RequestingUser): Promise<ServiceCategory> {
    const cat = await this.findOne(id);
    assertTenantAccess(cat.tenantId, requester);
    return cat;
  }

  async findByType(serviceType: ServiceType, tenantId?: string): Promise<ServiceCategory[]> {
    const where: any = { serviceType, active: true };
    if (tenantId) where.tenantId = tenantId;
    return this.repo.find({ where });
  }

  async create(dto: CreateServiceCategoryDto, requester?: RequestingUser): Promise<ServiceCategory> {
    // Sem requester = chamada interna/legada (mantém compat). Com requester
    // (todo o fluxo HTTP), o tenant é resolvido pela governança, nunca pelo
    // `dto.tenantId` cru vindo do cliente.
    const tenantId = requester ? resolveTenantAlvo(requester, dto.tenantId) : dto.tenantId;
    const cat = this.repo.create({ ...dto, tenantId });
    return this.repo.save(cat);
  }

  async update(id: string, dto: Partial<CreateServiceCategoryDto>, requester?: RequestingUser): Promise<ServiceCategory> {
    const atual = await this.findOne(id);
    if (requester) assertTenantAccess(atual.tenantId, requester);
    // `tenantId` nunca muda por update — mover uma categoria de franquia seria
    // um efeito colateral perigoso e não é um caso de uso real.
    const { tenantId: _ignora, ...campos } = dto;
    await this.repo.update(id, campos as any);
    return this.findOne(id);
  }

  async toggleActive(id: string, requester?: RequestingUser): Promise<ServiceCategory> {
    const cat = await this.findOne(id);
    if (requester) assertTenantAccess(cat.tenantId, requester);
    await this.repo.update(id, { active: !cat.active });
    return this.findOne(id);
  }

  async remove(id: string, requester?: RequestingUser): Promise<void> {
    const cat = await this.findOne(id);
    if (requester) assertTenantAccess(cat.tenantId, requester);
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
