import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CustomServicesService, RequestingUser } from './custom-services.service';
import { CreateCustomServiceDto, UpdateCustomServiceDto, CreateCustomServiceCategoryDto, UpdateCustomServiceCategoryDto } from './dto/custom-service.dto';
import { CustomServiceStatus } from './entities/custom-service.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

const CUSTOM_SERVICES_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Serviços Personalizados')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...CUSTOM_SERVICES_ROLES)
@RequireModule('servicos-personalizados')
@Controller('custom-services')
export class CustomServicesController {
  constructor(private readonly svc: CustomServicesService) {}

  @Get('categories')
  @ApiQuery({ name: 'tenantId', required: false })
  async listCategories(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listCategories(user, tenantId);
    return { success: true, data };
  }

  @Post(':tenantId/categories')
  async createCategory(@Param('tenantId', ParseUUIDPipe) tenantId: string, @Body() dto: CreateCustomServiceCategoryDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.createCategory(tenantId, dto, user);
    return { success: true, message: 'Categoria criada com sucesso', data };
  }

  @Patch('categories/:id')
  async updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomServiceCategoryDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.updateCategory(id, dto, user);
    return { success: true, message: 'Categoria atualizada', data };
  }

  @Delete('categories/:id')
  async removeCategory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.removeCategory(id, user);
    return { success: true, message: 'Categoria removida' };
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Serviços da franquia com quantos motoristas aceitaram cada um' })
  async list(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listComAdesao(user, tenantId);
    return { success: true, data };
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard de Serviços Personalizados: receita, evolução, mais utilizados e adesão no período' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'de', required: false, description: 'AAAA-MM-DD (padrão: 29 dias antes de "ate")' })
  @ApiQuery({ name: 'ate', required: false, description: 'AAAA-MM-DD (padrão: hoje)' })
  async dashboard(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string, @Query('de') de?: string, @Query('ate') ate?: string) {
    const data = await this.svc.dashboard(user, tenantId || undefined, { de, ate });
    return { success: true, data };
  }

  @Get('resumo')
  @ApiOperation({ summary: 'Métricas consolidadas (Dashboard/Relatórios de Serviços Personalizados)' })
  @ApiQuery({ name: 'tenantId', required: false })
  async resumo(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.resumo(user, tenantId);
    return { success: true, data };
  }

  // Missão Enterprise Gold Final (achado J) — `GET /` (list) devolve TODOS os
  // serviços do tenant de uma vez, sem paginação; telas baseadas em
  // ServicoConfigShell (e a de Distribuição Financeira) usavam isso pra
  // montar um seletor "grade plana de botões" — 100k serviços renderizados
  // de uma vez travariam o navegador. Endpoint NOVO e aditivo — `list()` e
  // `GET /` continuam intactos para os demais consumidores (catálogo
  // principal, Dashboard, Relatórios, Analytics), que precisam do conjunto
  // completo pra agregação/KPI, não de um seletor paginado.
  @Get('search')
  @ApiOperation({ summary: 'Busca paginada por nome (seletor "Selecione o Serviço" nas telas de configuração por serviço)' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'q', required: false, description: 'Filtro por nome (ILIKE)' })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  async search(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const data = await this.svc.search(user, tenantId, { q, limit: limit ? Number(limit) : undefined, offset: offset ? Number(offset) : undefined });
    return { success: true, ...data };
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.get(id, user);
    return { success: true, data };
  }

  @Post(':tenantId')
  async create(@Param('tenantId', ParseUUIDPipe) tenantId: string, @Body() dto: CreateCustomServiceDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.create(tenantId, dto, user);
    return { success: true, message: 'Serviço criado com sucesso', data };
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomServiceDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.update(id, dto, user);
    return { success: true, message: 'Serviço atualizado', data };
  }

  @Patch(':id/status')
  async setStatus(@Param('id', ParseUUIDPipe) id: string, @Body('status') status: CustomServiceStatus, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.setStatus(id, status, user);
    return { success: true, message: 'Status atualizado', data };
  }

  @Post(':id/duplicate')
  async duplicate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.duplicate(id, user);
    return { success: true, message: 'Serviço duplicado', data };
  }

  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.svc.remove(id, user);
    return { success: true, message: 'Serviço removido' };
  }
}
