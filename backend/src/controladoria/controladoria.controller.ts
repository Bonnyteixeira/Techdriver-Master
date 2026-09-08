import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery, ApiOperation } from '@nestjs/swagger';
import { ControladoriaService } from './controladoria.service';
import { ControladoriaAggregationService, RegimeContabil } from './controladoria-aggregation.service';
import { CreateCentroCustoDto, UpdateCentroCustoDto } from './dto/centro-custo.dto';
import { CreateLancamentoControladoriaDto, UpdateLancamentoControladoriaDto } from './dto/lancamento.dto';
import { TipoLancamentoControladoria } from './entities/controladoria-lancamento.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope, assertValidTenantIdParam, ADMIN_ROLES } from '../common/utils/tenant-scope.util';

function parsePeriodo(ano?: string, mes?: string): { ano: number; mes: number } {
  const a = Number(ano); const m = Number(mes);
  if (!Number.isInteger(a) || !Number.isInteger(m) || a < 2000 || a > 2100 || m < 1 || m > 12) {
    throw new BadRequestException('Informe ano (2000-2100) e mês (1-12).');
  }
  return { ano: a, mes: m };
}
function parseRegime(regime?: string): RegimeContabil {
  return regime === 'caixa' ? 'caixa' : 'competencia';
}

const CONTROLADORIA_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

// Sem @RequireModule/ModuleAccessGuard de propósito: "controladoria" não é um
// dos módulos togglable do wizard de franquia (mesmo raciocínio já usado em
// Dashboard Corporativo/Gestão Operacional) — usar @RequireModule aqui
// bloquearia toda franquia que já passou pelo wizard, já que a chave nunca
// existiria em `Tenant.enabledModules`. Controle de acesso real fica só no
// @Roles() abaixo.
@ApiTags('Controladoria')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...CONTROLADORIA_ROLES)
@Controller('controladoria')
export class ControladoriaController {
  constructor(
    private readonly svc: ControladoriaService,
    private readonly agg: ControladoriaAggregationService,
  ) {}

  // ─── Motor financeiro (FASE 2 — agregação SQL no backend, bloqueadores C1/C2/C4) ───

  @Get('dre')
  @ApiOperation({ summary: 'DRE oficial (agregação SQL) — GET /controladoria/dre?ano=&mes=&regime=&tenantId=' })
  @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true })
  @ApiQuery({ name: 'regime', required: false, enum: ['competencia', 'caixa'] })
  @ApiQuery({ name: 'tenantId', required: false })
  async dre(@CurrentUser() user: any, @Query('ano') ano?: string, @Query('mes') mes?: string, @Query('regime') regime?: string, @Query('tenantId') tenantId?: string) {
    // GATE IA & INSIGHTS (segurança): tenantId malformado de um papel Matriz → 400, não 500.
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    const data = await this.agg.dre(user, tenantId, a, m, parseRegime(regime));
    return { success: true, data };
  }

  @Get('fluxo-caixa')
  @ApiOperation({ summary: 'Fluxo de caixa (regime de caixa, saldo inicial real) — GET /controladoria/fluxo-caixa' })
  @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true }) @ApiQuery({ name: 'tenantId', required: false })
  async fluxoCaixa(@CurrentUser() user: any, @Query('ano') ano?: string, @Query('mes') mes?: string, @Query('tenantId') tenantId?: string) {
    // GATE IA & INSIGHTS (segurança): tenantId malformado de um papel Matriz → 400, não 500.
    if (ADMIN_ROLES.includes(user.role)) assertValidTenantIdParam(tenantId);
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    const data = await this.agg.fluxoCaixa(user, tenantId, a, m);
    return { success: true, data };
  }

  @Get('indicadores')
  @ApiOperation({ summary: 'Indicadores (mesmo período/regime da DRE) — GET /controladoria/indicadores' })
  @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true })
  @ApiQuery({ name: 'regime', required: false }) @ApiQuery({ name: 'tenantId', required: false })
  async indicadores(@CurrentUser() user: any, @Query('ano') ano?: string, @Query('mes') mes?: string, @Query('regime') regime?: string, @Query('tenantId') tenantId?: string) {
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    const data = await this.agg.indicadores(user, tenantId, a, m, parseRegime(regime));
    return { success: true, data };
  }

  @Get('consolidacao')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Consolidação Matriz → Franquias com eliminações intercompany — GET /controladoria/consolidacao' })
  @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true }) @ApiQuery({ name: 'regime', required: false })
  async consolidacao(@CurrentUser() user: any, @Query('ano') ano?: string, @Query('mes') mes?: string, @Query('regime') regime?: string) {
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    const data = await this.agg.consolidacao(user, a, m, parseRegime(regime));
    return { success: true, data };
  }

  @Get('reconciliacao')
  @ApiOperation({ summary: 'Reconciliação DRE × origem (tolerância R$0,01) — GET /controladoria/reconciliacao' })
  @ApiQuery({ name: 'ano', required: true }) @ApiQuery({ name: 'mes', required: true })
  @ApiQuery({ name: 'regime', required: false }) @ApiQuery({ name: 'tenantId', required: false })
  async reconciliacao(@CurrentUser() user: any, @Query('ano') ano?: string, @Query('mes') mes?: string, @Query('regime') regime?: string, @Query('tenantId') tenantId?: string) {
    const { ano: a, mes: m } = parsePeriodo(ano, mes);
    const data = await this.agg.reconciliacao(user, tenantId, a, m, parseRegime(regime));
    return { success: true, data };
  }

  // ─── Configurações financeiras (bloqueador C3 — server-side, não localStorage) ───

  @Get('configuracoes')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Parâmetros fiscais/financeiros da Controladoria (de settings, por tenant)' })
  async getConfiguracoes(@CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.getConfiguracoes(user, tenantId);
    return { success: true, data };
  }

  @Put('configuracoes')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiOperation({ summary: 'Grava parâmetros fiscais/financeiros — persistido em settings, auditado' })
  async updateConfiguracoes(@Body() dto: Record<string, unknown>, @CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.updateConfiguracoes(user, tenantId, dto ?? {});
    return { success: true, message: 'Configurações salvas', data };
  }

  // ─── Períodos contábeis / fechamento (bloqueador C10) ───

  @Get('periodos')
  @ApiQuery({ name: 'tenantId', required: false })
  async listPeriodos(@CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listPeriodos(user, tenantId);
    return { success: true, data };
  }

  @Post('periodos/fechar')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Fecha um mês contábil — trava lançamentos retroativos' })
  async fecharPeriodo(@CurrentUser() user: any, @Body() body: { ano: number; mes: number; tenantId?: string | null }) {
    const { ano, mes } = parsePeriodo(String(body?.ano), String(body?.mes));
    // Papel de franquia: sempre o próprio tenant. Matriz: usa body.tenantId
    // (string = uma franquia; null/ausente = período consolidado da rede).
    const ehMatriz = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN].includes(user.role);
    const alvo: string | null = ehMatriz ? (body?.tenantId ?? null) : (user.tenantId ?? null);
    const data = await this.svc.fecharPeriodo(user, alvo, ano, mes);
    return { success: true, message: 'Período fechado', data };
  }

  @Post('periodos/:id/reabrir')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Reabre um mês fechado — exige motivo, auditado' })
  async reabrirPeriodo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any, @Body() body: { motivo: string }) {
    const data = await this.svc.reabrirPeriodo(user, id, body?.motivo);
    return { success: true, message: 'Período reaberto', data };
  }

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScope(user, tenantIdParam);
  }

  // ─── Centros de Custo ─────────────────────────────────────────────────

  @Get('centros-custo')
  @ApiQuery({ name: 'tenantId', required: false })
  async listCentrosCusto(@CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listCentrosCusto(user, tenantId);
    return { success: true, data };
  }

  @Post('centros-custo')
  @ApiQuery({ name: 'tenantId', required: false })
  async createCentroCusto(@Body() dto: CreateCentroCustoDto, @CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const escopo = this.resolveScope(user, tenantId) ?? user.tenantId;
    const data = await this.svc.createCentroCusto(escopo, dto, user);
    return { success: true, message: 'Centro de custo criado', data };
  }

  @Patch('centros-custo/:id')
  async updateCentroCusto(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCentroCustoDto, @CurrentUser() user: any) {
    const data = await this.svc.updateCentroCusto(id, dto, user);
    return { success: true, message: 'Centro de custo atualizado', data };
  }

  @Delete('centros-custo/:id')
  async removeCentroCusto(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    await this.svc.removeCentroCusto(id, user);
    return { success: true, message: 'Centro de custo removido' };
  }

  // ─── Lançamentos (Receitas Manuais / Despesas) ───────────────────────

  @Get('lancamentos')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'tipo', required: false, enum: TipoLancamentoControladoria })
  @ApiQuery({ name: 'from', required: false, description: 'AAAA-MM ou AAAA-MM-DD — filtra por data de referência' })
  @ApiQuery({ name: 'to', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async listLancamentos(
    @CurrentUser() user: any,
    @Query('tenantId') tenantId?: string,
    @Query('tipo') tipo?: TipoLancamentoControladoria,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const result = await this.svc.listLancamentos(user, tenantId, tipo, {
      from, to, page: page ? +page : undefined, limit: limit ? +limit : undefined,
    });
    return { success: true, data: result.data, meta: result.meta };
  }

  @Post('lancamentos')
  @ApiQuery({ name: 'tenantId', required: false })
  async createLancamento(@Body() dto: CreateLancamentoControladoriaDto, @CurrentUser() user: any, @Query('tenantId') tenantId?: string) {
    const escopo = this.resolveScope(user, tenantId) ?? user.tenantId;
    const data = await this.svc.createLancamento(escopo, dto, user);
    return { success: true, message: 'Lançamento criado', data };
  }

  @Patch('lancamentos/:id')
  async updateLancamento(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLancamentoControladoriaDto, @CurrentUser() user: any) {
    const data = await this.svc.updateLancamento(id, dto, user);
    return { success: true, message: 'Lançamento atualizado', data };
  }

  @Delete('lancamentos/:id')
  async removeLancamento(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    await this.svc.removeLancamento(id, user);
    return { success: true, message: 'Lançamento removido' };
  }
}
