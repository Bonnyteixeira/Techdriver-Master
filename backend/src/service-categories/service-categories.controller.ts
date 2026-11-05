import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ServiceCategoriesService } from './service-categories.service';
import { CreateServiceCategoryDto } from './dto/create-service-category.dto';
import { SimulateServiceCategoryDto } from './dto/simulate-service-category.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { ServiceType } from './entities/service-category.entity';
import type { RequestingUser } from './service-categories.service';
import { PAPEIS_APP, categoriaPublica, parseServiceTypes } from './categoria-publica';

// Não-Matriz sempre lê só o próprio tenant — mesmo passando outro ?tenantId=.
// RBAC Closure Audit (item 3 §10): helper único fail-CLOSED (403 se papel de
// franquia sem tenant vinculado, em vez de cair no escopo de rede).
function escoparLeitura(user: RequestingUser, tenantIdParam?: string): string | undefined {
  return resolveTenantScope(user, tenantIdParam, { adminRoles: MASTER_ROLES });
}

@ApiTags('Service Categories')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('categorias')
@Controller('service-categories')
export class ServiceCategoriesController {
  constructor(private readonly svc: ServiceCategoriesService) {}

  @Get()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE, Role.PASSENGER, Role.DRIVER)
  @ApiOperation({ summary: 'Listar categorias de serviço' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'activeOnly', required: false, type: Boolean })
  @ApiQuery({ name: 'archived', required: false, type: Boolean, description: 'Somente categorias arquivadas (soft-deleted)' })
  @ApiQuery({ name: 'serviceType', required: false, description: 'Filtra por tipo de serviço (lista separada por vírgula, ex.: PASSENGER,MOTOTAXI)' })
  async findAll(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('activeOnly') activeOnly?: string,
    @Query('archived') archived?: string,
    @Query('serviceType') serviceType?: string,
  ) {
    let data = await this.svc.findAll(escoparLeitura(user, tenantId), activeOnly === 'true', archived === 'true');
    // F2-06 — o app de corrida pede só os tipos que o fluxo atende (DELIVERY/
    // SCHEDULED não aparecem na tela de categorias da corrida imediata).
    const tipos = parseServiceTypes(serviceType);
    if (tipos) data = data.filter((c) => tipos.includes(c.serviceType));
    // P2-08 — passageiro/motorista nunca recebem a fórmula de preço da franquia.
    if (PAPEIS_APP.has(user?.role as string)) return { success: true, data: data.map(categoriaPublica) };
    return { success: true, data };
  }

  @Get('by-type/:type')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.DRIVER, Role.PASSENGER)
  @ApiOperation({ summary: 'Categorias por tipo de serviço' })
  async byType(@Param('type') type: ServiceType, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.findByType(type, escoparLeitura(user, tenantId));
    if (PAPEIS_APP.has(user?.role as string)) return { success: true, data: data.map(categoriaPublica) };
    return { success: true, data };
  }

  // CAT-04 — simula uma categoria AINDA NÃO SALVA (tela de criação / edição
  // antes de salvar). Mesmo motor de tarifa da corrida real.
  @Post('simulate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Simular tarifa de uma categoria não persistida (motor real)' })
  async simulatePayload(@Body() dto: SimulateServiceCategoryDto, @CurrentUser() user: RequestingUser) {
    const { km, minutos, serviceOptionIds, ...categoria } = dto;
    const data = await this.svc.simularPayload(categoria, km, minutos, serviceOptionIds, user);
    return { success: true, data };
  }

  @Get(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Detalhes da categoria' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.findOneScoped(id, user);
    return { success: true, data };
  }

  // CAT-05 — escopado por tenant (era findOne cru, aberto a qualquer papel).
  @Get(':id/simulate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Simular tarifa para esta categoria (motor real)' })
  @ApiQuery({ name: 'km', required: true })
  @ApiQuery({ name: 'minutos', required: true })
  @ApiQuery({ name: 'serviceOptionIds', required: false })
  async simulate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestingUser,
    @Query('km') km: string,
    @Query('minutos') minutos: string,
    @Query('serviceOptionIds') serviceOptionIds?: string,
  ) {
    const ids = serviceOptionIds ? serviceOptionIds.split(',').filter(Boolean) : undefined;
    const data = await this.svc.simularCategoria(id, parseFloat(km), parseFloat(minutos), ids, user);
    return { success: true, data };
  }

  // Matriz cria informando ?tenantId= (ou no corpo) da franquia alvo; o
  // franqueado cria só no próprio tenant (o tenant do corpo é ignorado pra ele).
  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Criar categoria de serviço' })
  async create(@Body() dto: CreateServiceCategoryDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.create(dto, user);
    return { success: true, message: 'Categoria criada com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Atualizar categoria' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<CreateServiceCategoryDto>, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.update(id, dto, user);
    return { success: true, data };
  }

  @Patch(':id/toggle-active')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Ativar/desativar categoria' })
  async toggleActive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.toggleActive(id, user);
    return { success: true, data };
  }

  // CAT-02 — restaurar categoria soft-deleted.
  @Patch(':id/restore')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Restaurar categoria excluída' })
  async restore(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.restore(id, user);
    return { success: true, message: 'Categoria restaurada', data };
  }

  // CAT-02 — "exclusão" é sempre SOFT (deleted_at + active=false), nunca física.
  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Excluir (soft) categoria de serviço' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const { dependencias } = await this.svc.remove(id, user);
    return {
      success: true,
      message: dependencias.total > 0
        ? 'Categoria desativada e arquivada. O histórico de corridas e vínculos foi preservado.'
        : 'Categoria arquivada.',
      dependencias,
    };
  }
}
