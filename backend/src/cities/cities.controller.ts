import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CitiesService } from './cities.service';
import { CreateCityDto } from './dto/create-city.dto';
import { UpdateCityDto } from './dto/update-city.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, MASTER_ROLES, Role } from '../roles/roles.enum';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CityStatus, CityType } from './entities/city.entity';
import { resolveTenantScope, assertTenantAccess, assertValidTenantIdParam, ScopedRequester } from '../common/utils/tenant-scope.util';

// RBAC Closure Audit (item 6 §10): a LISTAGEM administrativa (GET /cities com
// filtro de status/tipo/tenant e o GET /cities/:id) é dado de rede — nunca foi
// rota de app. Antes sem @Roles: DRIVER/PASSENGER enumeravam a topologia toda.
// GET /cities/state/:uf continua @AllowAnyAuthenticated: o app do passageiro
// (Central de Inteligência Urbana → mobile city-center.service) resolve o UUID
// da cidade escolhida no onboarding por essa rota.
//
// GATE IA & INSIGHTS (segurança) — a listagem em si ("dado de rede") ficou
// certa pra papéis Matriz, mas nunca foi de fato escopada por tenant pra
// TENANT_ADMIN/MANAGER/FRANCHISEE: `findAll` não tinha `?tenantId=` nenhum e
// `findOne` não chamava `assertTenantAccess` — qualquer franquia lia o
// catálogo INTEIRO da rede (city.tenantId de outra franquia, radiusKm,
// suspensionReason — o mesmo dado que RN-PM-001 trata como sensível o
// bastante pra exigir motivo+auditoria em toda transferência) e, via
// `frontend/ia-insights` → `listarCidades({ tenantId, status: 'INATIVA' })`,
// isso vazava direto pro painel "Comercial" de uma franquia como se fossem
// "oportunidades" da rede inteira. Corrigido com o mesmo par
// resolveTenantScope/assertTenantAccess usado em todo o resto da plataforma
// (contracts, juridico-documentos, corridas, motoristas, veiculos, passageiros).
const CITIES_READ_ROLES = [...ADMIN_ROLES, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Cities')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cities')
export class CitiesController {
  constructor(private readonly citiesService: CitiesService) {}

  @Get()
  @Roles(...CITIES_READ_ROLES)
  @ApiOperation({ summary: 'Listar cidades (GET /cities) — Matriz vê o tenant pedido (ou a rede); franquia só o próprio' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'state', required: false })
  @ApiQuery({ name: 'cityType', required: false, enum: CityType })
  @ApiQuery({ name: 'status', required: false, enum: CityStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser() user: ScopedRequester,
    @Query('tenantId') tenantId?: string,
    @Query('state') state?: string,
    @Query('cityType') cityType?: CityType,
    @Query('status') status?: CityStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    // GATE IA & INSIGHTS (segurança): tenantId malformado de um papel Matriz → 400, não 500.
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const scope = resolveTenantScope(user, tenantId);
    const result = await this.citiesService.findAll(state, cityType, status, +page, +limit, scope);
    return { success: true, ...result };
  }

  // Etapa 14 — mesmo padrão de escopo dos outros /stats: papéis Matriz
  // (ADMIN_ROLES) escolhem o tenant via ?tenantId= ou veem a rede; qualquer
  // outro papel fica travado no próprio tenant (query param ignorado). Antes
  // não tinha @Roles nem escopo — qualquer autenticado (até DRIVER/PASSENGER)
  // lia contagem de qualquer tenant ou a global.
  @Get('stats')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Estatísticas de cidades' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getStats(@CurrentUser() user: { role: Role; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scoped = MASTER_ROLES.includes(user.role) || user.role === Role.FINANCIAL_ADMIN || user.role === Role.SUPPORT_ADMIN || user.role === Role.AUDITOR_ADMIN
      ? (tenantId || undefined)
      : (user.tenantId ?? undefined);
    const data = await this.citiesService.getStats(scoped);
    return { success: true, data };
  }

  @Get('state/:uf')
  @AllowAnyAuthenticated() // app do passageiro resolve o UUID da cidade por aqui (mobile city-center.service)
  @ApiOperation({ summary: 'Listar cidades por estado (GET /cities/state/:uf)' })
  async findByState(@Param('uf') uf: string) {
    const data = await this.citiesService.findByState(uf);
    return { success: true, data };
  }

  @Get(':id')
  @Roles(...CITIES_READ_ROLES)
  @ApiOperation({ summary: 'Buscar cidade por ID (GET /cities/:id) — franquia só o próprio (IDOR)' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ScopedRequester) {
    const data = await this.citiesService.findOne(id);
    assertTenantAccess(data.tenantId, user);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Criar cidade (POST /cities)' })
  async create(@Body() dto: CreateCityDto) {
    const data = await this.citiesService.create(dto);
    return { success: true, message: 'Cidade criada com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar cidade' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCityDto) {
    const data = await this.citiesService.update(id, dto);
    return { success: true, message: 'Cidade atualizada', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Ativar cidade' })
  async activate(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.citiesService.activate(id);
    return { success: true, message: 'Cidade ativada', data };
  }

  @Patch(':id/deactivate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Desativar cidade (requer motivo)' })
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @Body('reason') reason: string) {
    const data = await this.citiesService.deactivate(id, reason);
    return { success: true, message: 'Cidade desativada', data };
  }

  @Patch(':id/transfer')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Transferir cidade para outro tenant (RN-PM-001)' })
  async transfer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('tenantId') tenantId: string,
    @Body('reason') reason: string,
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.citiesService.transfer(id, tenantId, reason, userId);
    return { success: true, message: 'Cidade transferida', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover cidade (soft delete — RN-035)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.citiesService.softDelete(id);
    return { success: true, message: 'Cidade removida' };
  }
}
