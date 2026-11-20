import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Controller, Get, Query, UseGuards, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import {
  DashboardService, PeriodoEvolucao, GranularidadeCorridas, GranularidadeReceita, ModoRanking,
} from './dashboard.service';

interface AuthUser {
  role: Role;
  tenantId: string | null;
}

// RBAC-02 (RBAC Platform Review): antes SEM @Roles — DRIVER/PASSENGER liam
// receita/ranking de franquias/evolução da rede. Dashboard Corporativo é
// ferramenta de gestão; franquias usam com visão da própria operação, Matriz
// com visão da rede. Mesmo conjunto de Analytics.
const DASHBOARD_ROLES = [
  Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN,
  Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE,
];

@ApiTags('Dashboard Corporativo')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('dashboard-corporativo')
@Roles(...DASHBOARD_ROLES)
@Controller('dashboard-corporativo')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  private scope(user: AuthUser, queryTenantId?: string): { tenantId?: string; isMaster: boolean } {
    const isAdmin = ADMIN_ROLES.includes(user.role);
    // RBAC-06 (fail-CLOSED): papel de franquia sem tenantId → rejeitado, nunca
    // a rede inteira via fallback.
    if (!isAdmin && !user.tenantId) {
      throw new ForbiddenException('Usuário sem operação vinculada não pode consultar o dashboard');
    }
    const tenantId = isAdmin ? (queryTenantId || undefined) : (user.tenantId ?? undefined);
    return { tenantId, isMaster: isAdmin && !tenantId };
  }

  // Sprint Final de Hardening — coage um valor de granularidade fora do
  // conjunto conhecido para o default, em vez de deixar cair silenciosamente
  // num ramo inesperado do switch do service (o front só manda valores
  // válidos, mas um cliente/probe pode mandar lixo).
  private static coerce<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
    return (allowed as readonly string[]).includes(value ?? '') ? (value as T) : fallback;
  }

  @Get('executivo')
  @ApiQuery({ name: 'tenantId', required: false })
  async executivo(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId, isMaster } = this.scope(user, queryTenantId);
    const data = await this.dashboardService.getExecutivo(tenantId, isMaster);
    return { success: true, data };
  }

  @Get('evolucao')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'periodo', required: false, enum: ['7D', '30D', '90D', '12M'] })
  async evolucao(
    @CurrentUser() user: AuthUser,
    @Query('tenantId') queryTenantId?: string,
    @Query('periodo') periodo?: string,
  ) {
    const { tenantId, isMaster } = this.scope(user, queryTenantId);
    const p = DashboardController.coerce<PeriodoEvolucao>(periodo, ['7D', '30D', '90D', '12M'] as const, '7D');
    const data = await this.dashboardService.getEvolucaoRede(tenantId, isMaster, p);
    return { success: true, data };
  }

  @Get('corridas')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'granularidade', required: false, enum: ['HORA', 'DIA', 'SEMANA', 'MES'] })
  async corridas(
    @CurrentUser() user: AuthUser,
    @Query('tenantId') queryTenantId?: string,
    @Query('granularidade') granularidade?: string,
  ) {
    const { tenantId } = this.scope(user, queryTenantId);
    const g = DashboardController.coerce<GranularidadeCorridas>(granularidade, ['HORA', 'DIA', 'SEMANA', 'MES'] as const, 'DIA');
    const data = await this.dashboardService.getCorridasPorGranularidade(tenantId, g);
    return { success: true, data };
  }

  @Get('receita')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'granularidade', required: false, enum: ['DIARIA', 'SEMANAL', 'MENSAL'] })
  async receita(
    @CurrentUser() user: AuthUser,
    @Query('tenantId') queryTenantId?: string,
    @Query('granularidade') granularidade?: string,
  ) {
    const { tenantId } = this.scope(user, queryTenantId);
    const g = DashboardController.coerce<GranularidadeReceita>(granularidade, ['DIARIA', 'SEMANAL', 'MENSAL'] as const, 'DIARIA');
    const data = await this.dashboardService.getReceitaPorGranularidade(tenantId, g);
    return { success: true, data };
  }

  @Get('categorias')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'periodo', required: false, enum: ['7D', '30D', '90D', '12M'] })
  @ApiQuery({ name: 'cidade', required: false, description: 'Cidade da franquia dona da corrida' })
  @ApiQuery({ name: 'modelo', required: false, enum: ['PROPRIA', 'FRANQUIA', 'WHITE_LABEL'] })
  async categorias(
    @CurrentUser() user: AuthUser,
    @Query('tenantId') queryTenantId?: string,
    @Query('periodo') periodo?: string,
    @Query('cidade') cidade?: string,
    @Query('modelo') modelo?: string,
  ) {
    const { tenantId } = this.scope(user, queryTenantId);
    const p = DashboardController.coerce<PeriodoEvolucao>(periodo, ['7D', '30D', '90D', '12M'] as const, '7D');
    const m = DashboardController.coerce<'PROPRIA' | 'FRANQUIA' | 'WHITE_LABEL' | ''>(
      modelo, ['PROPRIA', 'FRANQUIA', 'WHITE_LABEL'] as const, '',
    );
    const data = await this.dashboardService.getCategoriasMaisUtilizadas(tenantId, {
      periodo: p,
      cidade: cidade?.trim() || undefined,
      modelo: m || undefined,
    });
    return { success: true, data };
  }

  // Só faz sentido para visão global — franquia isolada não tem "ranking" contra
  // si mesma. Retorna lista vazia (não erro) para não-Matriz, espelhando o
  // comportamento que a tela já tinha (aba escondida via SomenteMatrizAviso).
  @Get('ranking-franquias')
  @ApiQuery({ name: 'modo', required: false, enum: ['RECEITA', 'CRESCIMENTO', 'CORRIDAS', 'MOTORISTAS'] })
  async rankingFranquias(@CurrentUser() user: AuthUser, @Query('modo') modo: ModoRanking = 'RECEITA') {
    const isAdmin = ADMIN_ROLES.includes(user.role);
    const data = isAdmin ? await this.dashboardService.getRankingFranquias(modo) : [];
    return { success: true, data };
  }

  @Get('crescimento')
  @ApiQuery({ name: 'tenantId', required: false })
  async crescimento(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.dashboardService.getCrescimentoRede(tenantId);
    return { success: true, data };
  }

  @Get('resumo-financeiro')
  @ApiQuery({ name: 'tenantId', required: false })
  async resumoFinanceiro(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.dashboardService.getResumoFinanceiro(tenantId);
    return { success: true, data };
  }

  @Get('alertas')
  @ApiQuery({ name: 'tenantId', required: false })
  async alertas(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId, isMaster } = this.scope(user, queryTenantId);
    const ranking = isMaster ? await this.dashboardService.getRankingFranquias('RECEITA') : undefined;
    const data = await this.dashboardService.getAlertas(tenantId, isMaster, ranking);
    return { success: true, data };
  }

  // Filtro de período do card "Atividades Recentes" (Dashboard Corporativo) —
  // mesmo padrão de validação de data já usado no heatmap de Mapa de Calor.
  private static parseDataFiltro(value: string | undefined, campo: string): Date | undefined {
    if (!value) return undefined;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(`${campo} inválida — informe uma data no formato ISO 8601.`);
    }
    return parsed;
  }

  @Get('atividades')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'dataInicial', required: false, description: 'ISO 8601 — filtra atividades a partir desta data' })
  @ApiQuery({ name: 'dataFinal', required: false, description: 'ISO 8601 — filtra atividades até esta data' })
  async atividades(
    @CurrentUser() user: AuthUser,
    @Query('tenantId') queryTenantId?: string,
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
  ) {
    const { tenantId, isMaster } = this.scope(user, queryTenantId);
    const inicio = DashboardController.parseDataFiltro(dataInicial, 'dataInicial');
    const fim = DashboardController.parseDataFiltro(dataFinal, 'dataFinal');
    const data = await this.dashboardService.getAtividades(tenantId, isMaster, inicio, fim);
    return { success: true, data };
  }
}
