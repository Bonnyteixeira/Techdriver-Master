import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ServiceCategoriesService } from './service-categories.service';
import { CreateServiceCategoryDto } from './dto/create-service-category.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { ServiceType } from './entities/service-category.entity';
import type { RequestingUser } from './service-categories.service';

// Não-Matriz sempre lê só o próprio tenant — mesmo passando outro ?tenantId=.
function escoparLeitura(user: RequestingUser, tenantIdParam?: string): string | undefined {
  return MASTER_ROLES.includes(user.role) ? tenantIdParam : (user.tenantId ?? undefined);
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
  async findAll(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string, @Query('activeOnly') activeOnly?: string) {
    const data = await this.svc.findAll(escoparLeitura(user, tenantId), activeOnly === 'true');
    return { success: true, data };
  }

  @Get('by-type/:type')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.DRIVER, Role.PASSENGER)
  @ApiOperation({ summary: 'Categorias por tipo de serviço' })
  async byType(@Param('type') type: ServiceType, @CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.findByType(type, escoparLeitura(user, tenantId));
    return { success: true, data };
  }

  @Get(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Detalhes da categoria' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.findOneScoped(id, user);
    return { success: true, data };
  }

  @Get(':id/simulate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.DRIVER, Role.PASSENGER)
  @ApiOperation({ summary: 'Simular tarifa para esta categoria' })
  @ApiQuery({ name: 'km', required: true })
  @ApiQuery({ name: 'minutos', required: true })
  async simulate(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('km') km: string,
    @Query('minutos') minutos: string,
  ) {
    const cat = await this.svc.findOne(id);
    const data = this.svc.simulateFare(cat, parseFloat(km), parseFloat(minutos));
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

  // Franqueado pode excluir as categorias da PRÓPRIA franquia (autonomia
  // operacional); a Matriz pode excluir as de qualquer uma.
  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Remover categoria de serviço' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.remove(id, user);
    return { success: true, message: 'Categoria removida' };
  }
}
