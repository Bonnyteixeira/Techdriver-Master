import { Controller, Get, Post, Patch, Delete, Body, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DispatchService } from './dispatch.service';
import { UpdateMetodosDto, UpdateRaioDto, UpdateExcecoesDto, UpdateGeraisDto, UpsertCategoryRuleDto, CreateModelDto, UpdateModelDto } from './dto/dispatch.dto';
import { ServiceCategoriesService } from '../service-categories/service-categories.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';

// Configuração operacional (métodos de despacho, raio, exceções, modelos) — nunca
// exposta a DRIVER/PASSENGER, só gestão tenant-level/Matriz.
const DISPATCH_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Central de Despacho')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...DISPATCH_ROLES)
@RequireModule('central-despacho')
@Controller('dispatch')
export class DispatchController {
  constructor(
    private readonly svc: DispatchService,
    private readonly categoriesService: ServiceCategoriesService,
  ) {}

  // Matriz (ADMIN_ROLES) pode operar em nome de uma franquia específica passando
  // ?tenantId= (mesma convenção de rede.tenantId/RedeVisaoBar no frontend) ou omitir
  // para o escopo de rede inteira (tenantId null — sentinela "REDE" do mock antigo).
  // Papel de franquia fica sempre travado no próprio tenant do token.
  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScopeOrNull(user, tenantIdParam);
  }

  /* ─── Métodos de Distribuição ────────────────────────────────────────── */

  @Get('metodos')
  @ApiQuery({ name: 'tenantId', required: false })
  async getMetodos(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.getMetodos(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Patch('metodos')
  @ApiQuery({ name: 'tenantId', required: false })
  async updateMetodos(@CurrentUser() user: { role: Role; tenantId?: string | null; sub: string }, @Body() dto: UpdateMetodosDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.updateMetodos(this.resolveScope(user, tenantId), dto, user.sub, user.role);
    return { success: true, message: 'Configurações salvas', data };
  }

  /* ─── Raio de Atendimento ────────────────────────────────────────────── */

  @Get('raio')
  @ApiQuery({ name: 'tenantId', required: false })
  async getRaio(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.getRaio(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Patch('raio')
  @ApiQuery({ name: 'tenantId', required: false })
  async updateRaio(@CurrentUser() user: { role: string; tenantId?: string | null; sub: string }, @Body() dto: UpdateRaioDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.updateRaio(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Configurações salvas', data };
  }

  /* ─── Exceções Operacionais ──────────────────────────────────────────── */

  @Get('excecoes')
  @ApiQuery({ name: 'tenantId', required: false })
  async getExcecoes(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.getExcecoes(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Patch('excecoes')
  @ApiQuery({ name: 'tenantId', required: false })
  async updateExcecoes(@CurrentUser() user: { role: string; tenantId?: string | null; sub: string }, @Body() dto: UpdateExcecoesDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.updateExcecoes(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Configurações salvas', data };
  }

  /* ─── Configurações Gerais ───────────────────────────────────────────── */

  @Get('gerais')
  @ApiQuery({ name: 'tenantId', required: false })
  async getGerais(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.getGerais(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Patch('gerais')
  @ApiQuery({ name: 'tenantId', required: false })
  async updateGerais(@CurrentUser() user: { role: string; tenantId?: string | null; sub: string }, @Body() dto: UpdateGeraisDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.updateGerais(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Configurações salvas', data };
  }

  /* ─── Regras por Categoria ───────────────────────────────────────────── */

  @Get('categorias/regras')
  @ApiQuery({ name: 'tenantId', required: false })
  async listCategoryRules(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const scope = this.resolveScope(user, tenantId);
    const categorias = await this.categoriesService.findAll(scope ?? undefined);
    const data = await this.svc.listCategoryRules(scope, categorias.map((c) => ({ id: c.id, name: c.name })));
    return { success: true, data };
  }

  @Patch('categorias/regras')
  @ApiQuery({ name: 'tenantId', required: false })
  async upsertCategoryRule(@CurrentUser() user: { role: Role; tenantId?: string | null; sub: string }, @Body() dto: UpsertCategoryRuleDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.upsertCategoryRule(this.resolveScope(user, tenantId), dto, user.sub, user.role);
    return { success: true, message: 'Regra atualizada', data };
  }

  /* ─── Modelos Operacionais ───────────────────────────────────────────── */

  @Get('modelos')
  @ApiQuery({ name: 'tenantId', required: false })
  async listModels(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listModels(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post('modelos')
  @ApiQuery({ name: 'tenantId', required: false })
  async createModel(@CurrentUser() user: { role: string; tenantId?: string | null; sub: string }, @Body() dto: CreateModelDto, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.createModel(this.resolveScope(user, tenantId), dto, user.sub);
    return { success: true, message: 'Modelo criado com sucesso', data };
  }

  // Critério 5 do Gate Enterprise — antes só existiam create/delete/aplicar.
  @Patch('modelos/:id')
  async updateModel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateModelDto, @CurrentUser() user: { role: Role; tenantId?: string | null; sub: string }) {
    const data = await this.svc.updateModel(id, dto, user);
    return { success: true, message: 'Modelo atualizado', data };
  }

  @Delete('modelos/:id')
  async removeModel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { role: Role; tenantId?: string | null; sub: string }) {
    await this.svc.removeModel(id, user as any);
    return { success: true, message: 'Modelo removido' };
  }

  // Gate Enterprise — Critério 8 (IDOR crítico corrigido): antes só
  // repassava tenantId+id ao service, sem o requester completo — o service
  // aplicava QUALQUER modelo de QUALQUER tenant sem checar posse (ver
  // DispatchService.applyModel). Agora o requester completo (role+tenantId)
  // é passado, mesma checagem já usada em removeModel.
  @Post('modelos/:id/aplicar')
  @ApiQuery({ name: 'tenantId', required: false })
  async applyModel(@CurrentUser() user: { role: Role; tenantId?: string | null; sub: string }, @Param('id', ParseUUIDPipe) id: string, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.applyModel(this.resolveScope(user, tenantId), id, user.sub, user);
    return { success: true, message: 'Modelo aplicado com sucesso', data };
  }
}
