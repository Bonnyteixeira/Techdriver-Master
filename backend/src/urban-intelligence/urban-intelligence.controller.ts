import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UrbanIntelligenceService } from './urban-intelligence.service';
import { CreateStrategicPointDto, UpdateStrategicPointDto } from './dto/strategic-point.dto';
import { CreateUrbanEventDto, UpdateUrbanEventDto } from './dto/urban-event.dto';
import { CreateCriticalRouteDto, UpdateCriticalRouteDto } from './dto/critical-route.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { assertValidTenantIdParam, ADMIN_ROLES } from '../common/utils/tenant-scope.util';

const URBAN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];
type ReqUser = { role: string; tenantId?: string | null };

@ApiTags('Central de Inteligência Urbana')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...URBAN_ROLES)
@RequireModule('central-inteligencia-urbana')
@Controller('urban-intelligence')
export class UrbanIntelligenceController {
  constructor(private readonly svc: UrbanIntelligenceService) {}

  /* ─── Endpoints compostos ────────────────────────────────────────────── */

  @Get('dashboard')
  @ApiQuery({ name: 'tenantId', required: false })
  async getDashboard(@CurrentUser() user: ReqUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.getDashboard(user, tenantId);
    return { success: true, data };
  }

  @Get('weather')
  @ApiQuery({ name: 'cidadeId', required: true })
  async getWeather(@Query('cidadeId', ParseUUIDPipe) cidadeId: string) {
    const data = await this.svc.getWeather(cidadeId);
    return { success: true, data };
  }

  // Certificação de produção — cada chamada custa 1 requisição Google
  // Directions API POR rota crítica ativa (ver comentário em
  // UrbanIntelligenceService.getMobilidade). Throttle limita o pior caso de
  // polling agressivo; o cache de 5min no service cobre o resto.
  @Get('mobilidade')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiQuery({ name: 'cidadeId', required: true })
  @ApiQuery({ name: 'tenantId', required: false })
  async getMobilidade(@CurrentUser() user: ReqUser, @Query('cidadeId', ParseUUIDPipe) cidadeId: string, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.getMobilidade(cidadeId, user, tenantId);
    return { success: true, data };
  }

  // Leitura aberta também a DRIVER/PASSENGER — consumida pela seção "Regiões
  // da Cidade" da Central da Cidade (app passageiro).
  @Get('zonas-movimento')
  @Roles(...URBAN_ROLES, Role.DRIVER, Role.PASSENGER)
  @ApiQuery({ name: 'tenantId', required: false })
  async getZonasComMovimento(@CurrentUser() user: ReqUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.getZonasComMovimento(user, tenantId);
    return { success: true, data };
  }

  @Get('insights')
  @ApiQuery({ name: 'tenantId', required: false })
  async getInsights(@CurrentUser() user: ReqUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.getInsights(user, tenantId);
    return { success: true, data };
  }

  /* ─── Pontos Estratégicos ────────────────────────────────────────────── */

  // Leitura aberta também a DRIVER/PASSENGER — consumida pela tela "Central da
  // Cidade" do app. ModuleAccessGuard já libera esses papéis por padrão (ver
  // module-access.guard.ts), então só o RolesGuard precisa do override aqui.
  @Get('strategic-points')
  @Roles(...URBAN_ROLES, Role.DRIVER, Role.PASSENGER)
  @ApiQuery({ name: 'tenantId', required: false })
  async listStrategicPoints(@CurrentUser() user: ReqUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.listStrategicPoints(user, tenantId);
    return { success: true, data };
  }

  @Get('strategic-points/:id')
  @Roles(...URBAN_ROLES, Role.DRIVER, Role.PASSENGER)
  async getStrategicPoint(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ReqUser) {
    const data = await this.svc.getStrategicPoint(id, user);
    return { success: true, data };
  }

  @Post('strategic-points')
  async createStrategicPoint(@Body() dto: CreateStrategicPointDto, @CurrentUser() user: ReqUser, @CurrentUser('sub') userId: string) {
    const data = await this.svc.createStrategicPoint(dto, user, userId);
    return { success: true, message: 'Ponto estratégico criado com sucesso', data };
  }

  @Patch('strategic-points/:id')
  async updateStrategicPoint(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStrategicPointDto,
    @CurrentUser() user: ReqUser,
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.updateStrategicPoint(id, dto, user, userId);
    return { success: true, message: 'Ponto estratégico atualizado', data };
  }

  @Delete('strategic-points/:id')
  async removeStrategicPoint(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ReqUser, @CurrentUser('sub') userId: string) {
    await this.svc.removeStrategicPoint(id, user, userId);
    return { success: true, message: 'Ponto estratégico removido' };
  }

  /* ─── Eventos Urbanos ────────────────────────────────────────────────── */

  @Get('urban-events')
  @Roles(...URBAN_ROLES, Role.DRIVER, Role.PASSENGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'ativo', required: false })
  async listUrbanEvents(@CurrentUser() user: ReqUser, @Query('tenantId') tenantId?: string, @Query('ativo') ativo?: string) {
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.listUrbanEvents(user, tenantId, ativo === 'true');
    return { success: true, data };
  }

  @Get('urban-events/:id')
  @Roles(...URBAN_ROLES, Role.DRIVER, Role.PASSENGER)
  async getUrbanEvent(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ReqUser) {
    const data = await this.svc.getUrbanEvent(id, user);
    return { success: true, data };
  }

  @Post('urban-events')
  async createUrbanEvent(@Body() dto: CreateUrbanEventDto, @CurrentUser() user: ReqUser, @CurrentUser('sub') userId: string) {
    const data = await this.svc.createUrbanEvent(dto, user, userId);
    return { success: true, message: 'Evento urbano criado com sucesso', data };
  }

  @Patch('urban-events/:id')
  async updateUrbanEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUrbanEventDto,
    @CurrentUser() user: ReqUser,
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.updateUrbanEvent(id, dto, user, userId);
    return { success: true, message: 'Evento urbano atualizado', data };
  }

  @Delete('urban-events/:id')
  async removeUrbanEvent(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ReqUser, @CurrentUser('sub') userId: string) {
    await this.svc.removeUrbanEvent(id, user, userId);
    return { success: true, message: 'Evento urbano removido' };
  }

  /* ─── Rotas Críticas ─────────────────────────────────────────────────── */

  @Get('critical-routes')
  @ApiQuery({ name: 'cidadeId', required: false })
  @ApiQuery({ name: 'tenantId', required: false })
  async listCriticalRoutes(@CurrentUser() user: ReqUser, @Query('cidadeId') cidadeId?: string, @Query('tenantId') tenantId?: string) {
    // cidade_id/tenant_id são colunas uuid — um valor mal formado (de qualquer
    // papel, não só Matriz, já que cidadeId não tem escopo por tenant) cai
    // direto num erro de cast do Postgres sem isto (mesmo defeito de
    // classificação de erro já corrigido em heatmap/corridas/cities via
    // assertValidTenantIdParam — reaproveitado aqui só pelo formato UUID).
    assertValidTenantIdParam(cidadeId);
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.listCriticalRoutes(user, tenantId, cidadeId);
    return { success: true, data };
  }

  @Post('critical-routes')
  async createCriticalRoute(@Body() dto: CreateCriticalRouteDto, @CurrentUser() user: ReqUser, @CurrentUser('sub') userId: string) {
    const data = await this.svc.createCriticalRoute(dto, user, userId);
    return { success: true, message: 'Rota crítica criada com sucesso', data };
  }

  @Patch('critical-routes/:id')
  async updateCriticalRoute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCriticalRouteDto,
    @CurrentUser() user: ReqUser,
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.updateCriticalRoute(id, dto, user, userId);
    return { success: true, message: 'Rota crítica atualizada', data };
  }

  @Delete('critical-routes/:id')
  async removeCriticalRoute(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ReqUser, @CurrentUser('sub') userId: string) {
    await this.svc.removeCriticalRoute(id, user, userId);
    return { success: true, message: 'Rota crítica removida' };
  }
}
