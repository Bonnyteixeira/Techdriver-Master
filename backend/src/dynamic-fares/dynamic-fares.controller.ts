import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Ip, UseGuards, BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DynamicFaresService, RequestingUser } from './dynamic-fares.service';
import { CreateDynamicFareRuleDto, UpdateDynamicFareRuleDto, DynamicFareTenantConfigDto } from './dto/dynamic-fare-rule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { resolveTenantScope, assertValidTenantIdParam, MASTER_ROLES } from '../common/utils/tenant-scope.util';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

// Gate Enterprise Tarifas Dinâmicas — mesmo conjunto de `marketing` e
// `dispatch` (config comercial per-tenant, do Franqueado): Matriz plena +
// papéis de franquia. AUDITOR_ADMIN/FINANCIAL_ADMIN/SUPPORT_ADMIN de fora —
// auditor acompanha alteração de preço pela trilha imutável /audit-logs
// (Critério 8), nunca por acesso de escrita ao módulo.
const DYNAMIC_FARES_ROLES = [
  Role.MASTER_ADMIN, Role.SUPER_ADMIN,
  Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE,
];

@ApiTags('Tarifas Dinâmicas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...DYNAMIC_FARES_ROLES)
@RequireModule('tarifas-dinamicas')
@Controller('dynamic-fares')
export class DynamicFaresController {
  constructor(private readonly svc: DynamicFaresService) {}

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'limit', required: false, description: 'máx. 100 (Achado 4 — keyset pagination)' })
  @ApiQuery({ name: 'cursor', required: false, description: 'nextCursor da página anterior' })
  async list(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    // Parameter pollution: ?tenantId=A&tenantId=B chega como "A,B" (qs junta) —
    // sem este guard virava `tenant_id = 'A,B'` → 500 (invalid uuid). Só papéis
    // Matriz usam o parâmetro; pra franquia ele é ignorado adiante.
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const cur = typeof cursor === 'string' ? cursor : undefined;
    const lim = limit != null ? Math.max(1, Math.min(100, parseInt(String(limit), 10) || 100)) : undefined;
    // Preço/tarifa é do Franqueado: só papéis Matriz escolhem o tenant via
    // ?tenantId=; papel de franquia é travado no próprio tenant (fail-closed).
    const { items, nextCursor } = await this.svc.list(
      resolveTenantScope(user, tenantId, { adminRoles: MASTER_ROLES }),
      { limit: lim, cursor: cur },
    );
    // `data` mantém o array (compat com consumidores que fazem data.data.map);
    // paginação vai em `meta`.
    return { success: true, data: items, meta: { nextCursor, count: items.length } };
  }

  // Achado 5 — modo de combinação de regras do tenant (SOMA | PRIORIDADE).
  @Get('config')
  @ApiQuery({ name: 'tenantId', required: false })
  async getConfig(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const scoped = resolveTenantScope(user, tenantId, { adminRoles: MASTER_ROLES });
    if (!scoped) throw new BadRequestException('Selecione a operação (tenantId).');
    return { success: true, data: await this.svc.getConfig(scoped) };
  }

  @Patch('config')
  @ApiQuery({ name: 'tenantId', required: false })
  async setConfig(
    @CurrentUser() user: RequestingUser,
    @Body() dto: DynamicFareTenantConfigDto,
    @Query('tenantId') tenantId?: string,
    @Ip() ip?: string,
  ) {
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const scoped = resolveTenantScope(user, tenantId, { adminRoles: MASTER_ROLES });
    if (!scoped) throw new BadRequestException('Selecione a operação (tenantId).');
    return { success: true, message: 'Modo de combinação atualizado', data: await this.svc.setConfig(scoped, dto.modoCombinacao, { ...user, ip }) };
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.findOne(id, user);
    return { success: true, data };
  }

  @Post()
  @ApiQuery({ name: 'tenantId', required: false })
  async create(
    @CurrentUser() user: RequestingUser,
    @Body() dto: CreateDynamicFareRuleDto,
    @Query('tenantId') tenantId?: string,
    @Ip() ip?: string,
  ) {
    // Mesmo padrão de governança do list(): papel de franquia é sempre travado
    // no próprio tenant do JWT (o ?tenantId= / dto.tenantId é ignorado); só a
    // Matriz escolhe o tenant alvo. Antes isto era `@Post(':tenantId')` e um
    // tenant vazio na URL (ex.: sessão sem tenant) caía em 404 silencioso.
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId ?? dto.tenantId);
    const scoped = resolveTenantScope(user, tenantId ?? dto.tenantId, { adminRoles: MASTER_ROLES });
    if (!scoped) {
      throw new BadRequestException('Selecione a operação (tenantId) para a qual a regra dinâmica será criada.');
    }
    const data = await this.svc.create(scoped, dto, { ...user, ip });
    return { success: true, message: 'Regra criada com sucesso', data };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDynamicFareRuleDto,
    @CurrentUser() user: RequestingUser,
    @Ip() ip?: string,
  ) {
    const data = await this.svc.update(id, dto, { ...user, ip });
    return { success: true, message: 'Regra atualizada com sucesso', data };
  }

  @Patch(':id/toggle-active')
  async toggleActive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser, @Ip() ip?: string) {
    const data = await this.svc.toggleActive(id, { ...user, ip });
    return { success: true, message: 'Status atualizado', data };
  }

  @Post(':id/duplicate')
  async duplicate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser, @Ip() ip?: string) {
    const data = await this.svc.duplicate(id, { ...user, ip });
    return { success: true, message: 'Regra duplicada com sucesso', data };
  }

  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser, @Ip() ip?: string) {
    await this.svc.remove(id, { ...user, ip });
    return { success: true, message: 'Regra removida' };
  }
}
