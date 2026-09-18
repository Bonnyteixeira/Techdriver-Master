import { Controller, Get, Post, Query, Body, UseGuards, ForbiddenException, BadRequestException, HttpCode } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, MASTER_ROLES, Role } from '../roles/roles.enum';
import { AnalyticsService } from './analytics.service';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsRollupSchedulerService } from './analytics-rollup-scheduler.service';
import { AnalyticsCacheService } from './analytics-cache.service';

interface AuthUser {
  role: Role;
  tenantId: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// RBAC-02 (RBAC Platform Review): antes SEM @Roles — qualquer usuário
// autenticado (incl. DRIVER/PASSENGER) lia receitaBruta/receitaLiquida/
// ticketMedio/receita por franquia/cidade da sua operação. Analytics é
// dashboard administrativo; restrito a papéis de gestão + funcionais da Matriz.
// SUPPORT_ADMIN fica de fora (suporte não precisa de faturamento).
const ANALYTICS_ROLES = [
  Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN,
  Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE,
];

@ApiTags('Analytics')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ANALYTICS_ROLES)
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly rollup: AnalyticsRollupService,
    private readonly rollupScheduler: AnalyticsRollupSchedulerService,
    private readonly cache: AnalyticsCacheService,
  ) {}

  // Gate 12.1 (FASE 5) — cache de leitura isolado por escopo já resolvido.
  // A chave carrega o tenantId/rede resolvido do JWT (nunca do cliente), então
  // resposta de um tenant jamais serve outro.
  private cacheKey(method: string, s: { tenantId?: string; isMaster: boolean }): string {
    return this.cache.buildKey({ tenantId: s.tenantId, isMaster: s.isMaster, method });
  }

  private scope(user: AuthUser, queryTenantId?: string): { tenantId?: string; isMaster: boolean } {
    const isAdmin = ADMIN_ROLES.includes(user.role);
    // Gate 10 (G10-10): um ?tenantId não-UUID chegaria como parâmetro `$1::uuid`
    // no SQL de agregação e viraria 500 (invalid input syntax for type uuid).
    if (queryTenantId && !UUID_RE.test(queryTenantId)) {
      throw new BadRequestException('tenantId inválido — deve ser um UUID');
    }
    // RBAC-06 (fail-CLOSED): papel de franquia sem tenantId não recebe a rede
    // inteira via fallback silencioso — é rejeitado.
    if (!isAdmin && !user.tenantId) {
      throw new ForbiddenException('Usuário sem operação vinculada não pode consultar analytics');
    }
    const tenantId = isAdmin ? (queryTenantId || undefined) : (user.tenantId ?? undefined);
    return { tenantId, isMaster: isAdmin && !tenantId };
  }

  @Get('executivo')
  @ApiQuery({ name: 'tenantId', required: false })
  async executivo(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const s = this.scope(user, queryTenantId);
    const data = await this.cache.wrap(this.cacheKey('executivo', s), () => this.analyticsService.getExecutivo(s.tenantId, s.isMaster));
    return { success: true, data };
  }

  @Get('operacional')
  @ApiQuery({ name: 'tenantId', required: false })
  async operacional(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const s = this.scope(user, queryTenantId);
    const data = await this.cache.wrap(this.cacheKey('operacional', s), () => this.analyticsService.getOperacional(s.tenantId));
    return { success: true, data };
  }

  @Get('financeiro')
  @ApiQuery({ name: 'tenantId', required: false })
  async financeiro(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const s = this.scope(user, queryTenantId);
    const data = await this.cache.wrap(this.cacheKey('financeiro', s), () => this.analyticsService.getFinanceiroReal(s.tenantId, s.isMaster));
    return { success: true, data };
  }

  @Get('corridas')
  @ApiQuery({ name: 'tenantId', required: false })
  async corridas(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const s = this.scope(user, queryTenantId);
    const data = await this.cache.wrap(this.cacheKey('corridas', s), () => this.analyticsService.getCorridasReal(s.tenantId));
    return { success: true, data };
  }

  @Get('motoristas')
  @ApiQuery({ name: 'tenantId', required: false })
  async motoristas(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.analyticsService.getMotoristas(tenantId);
    return { success: true, data };
  }

  @Get('passageiros')
  @ApiQuery({ name: 'tenantId', required: false })
  async passageiros(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.analyticsService.getPassageiros(tenantId);
    return { success: true, data };
  }

  // Franquias/Comparativos são exclusivos de Matriz — sem filtro de tenant.
  // Gate 10 (G10-01): antes devolviam 200 com payload vazio p/ papel de
  // franquia. O contrato agora é 403 explícito — nunca 200 — para não deixar
  // um cliente confundir "sem permissão" com "rede vazia".
  private assertMatriz(user: AuthUser): void {
    if (!ADMIN_ROLES.includes(user.role)) {
      throw new ForbiddenException('Recurso exclusivo da Matriz — franquias veem apenas a própria operação');
    }
  }

  @Get('franquias')
  async franquias(@CurrentUser() user: AuthUser) {
    this.assertMatriz(user);
    const data = await this.cache.wrap(this.cacheKey('franquias', { isMaster: true }), () => this.analyticsService.getFranquias());
    return { success: true, data };
  }

  @Get('comparativos')
  async comparativos(@CurrentUser() user: AuthUser) {
    this.assertMatriz(user);
    const data = await this.cache.wrap(this.cacheKey('comparativos', { isMaster: true }), () => this.analyticsService.getComparativos());
    return { success: true, data };
  }

  /* ══════════════════ Gate 11 — Rollup Engine (só Matriz) ══════════════════ */

  private assertMaster(user: AuthUser): void {
    if (!MASTER_ROLES.includes(user.role)) {
      throw new ForbiddenException('Operação de rollup restrita a papéis de Matriz');
    }
  }

  // Gate 12.1 — força o refresh dos snapshots (live + controladoria) agora.
  // Uso: operacional (pós-import de dados) e nos harnesses de auditoria. O
  // caminho normal é o job (30s / 5min).
  @Post('rollup/refresh-snapshots')
  @HttpCode(200)
  async refreshSnapshots(@CurrentUser() user: AuthUser) {
    this.assertMaster(user);
    await this.rollupScheduler.runLiveSnapshot();
    await this.rollupScheduler.runControladoriaSnapshot();
    return { success: true, data: { refreshed: true } };
  }

  // Observabilidade dos snapshots + lag da réplica (Gate 12.1).
  @Get('rollup/snapshots-status')
  async snapshotsStatus(@CurrentUser() user: AuthUser) {
    this.assertMaster(user);
    return { success: true, data: await this.rollupScheduler.snapshotsStatus() };
  }

  // Status de materialização — quantos dias já estão no rollup (observabilidade).
  @Get('rollup/status')
  @ApiQuery({ name: 'tenantId', required: false })
  async rollupStatus(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    this.assertMaster(user);
    if (queryTenantId && !UUID_RE.test(queryTenantId)) throw new BadRequestException('tenantId inválido');
    const [status, backfillEmAndamento] = await Promise.all([
      this.rollup.status(queryTenantId || undefined),
      this.rollupScheduler.backfillEmAndamento(),
    ]);
    return { success: true, data: { ...status, backfillEmAndamento } };
  }

  // Reconciliação forense: SUM(rollup) vs SUM(corridas/payments) para dia < hoje.
  // Diferença permitida: 0. Retorna 200 sempre; `ok:false` + divergências se falhar.
  @Get('rollup/reconciliacao')
  @Roles(...ADMIN_ROLES)
  @ApiQuery({ name: 'tenantId', required: false })
  async rollupReconciliacao(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    if (!ADMIN_ROLES.includes(user.role)) throw new ForbiddenException('Restrito à Matriz');
    if (queryTenantId && !UUID_RE.test(queryTenantId)) throw new BadRequestException('tenantId inválido');
    return { success: true, data: await this.rollup.reconciliar(queryTenantId || undefined) };
  }

  // Backfill manual (só Matriz) — recomputa dias fechados. Idempotente/retomável.
  // ASSÍNCRONO: enfileira um job BullMQ e retorna 202 na hora. O backfill de
  // anos de histórico em escala nacional leva minutos-a-horas; rodar síncrono
  // dentro do POST estourava o headers-timeout do cliente/proxy. Acompanhe por
  // GET /analytics/rollup/status (campos `ultimoDia` e `backfillEmAndamento`).
  @Post('rollup/backfill')
  @HttpCode(202)
  async rollupBackfill(@CurrentUser() user: AuthUser, @Body() body: { desde?: string; ate?: string }) {
    this.assertMaster(user);
    // Não basta o FORMATO (\d{4}-\d{2}-\d{2}) — "2026-13-99" passava e ia como
    // `$1::date` pro Postgres, virando 500. Exige data de calendário REAL
    // (round-trip por UTC pra não sofrer com fuso).
    const validarData = (v: string, campo: string): string => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new BadRequestException(`${campo}: AAAA-MM-DD`);
      const d = new Date(`${v}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
        throw new BadRequestException(`${campo}: data inválida`);
      }
      return v;
    };
    const desde = body?.desde ? validarData(body.desde, 'desde') : undefined;
    const ate = body?.ate ? validarData(body.ate, 'ate') : undefined;
    if (desde && ate && desde > ate) throw new BadRequestException('desde não pode ser depois de ate');
    const r = await this.rollupScheduler.enfileirarBackfill({ desde, ate });
    return { success: true, data: r };
  }
}
