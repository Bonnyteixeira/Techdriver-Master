import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import {
  DashboardService, PeriodoEvolucao, GranularidadeCorridas, GranularidadeReceita, ModoRanking,
} from './dashboard.service';

interface AuthUser {
  role: Role;
  tenantId: string | null;
}

// Aberto a qualquer usuário autenticado (sem RolesGuard de classe) — franquias
// também usam o Dashboard Corporativo, só que com a visão restrita à própria
// operação. Papéis de Matriz (ADMIN_ROLES) podem opcionalmente passar ?tenantId=
// para inspecionar uma franquia específica, ou omitir para ver a rede inteira.
// Qualquer outro papel tem o tenantId travado no próprio (query param ignorado)
// para não vazar dado de outro tenant.
@ApiTags('Dashboard Corporativo')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('dashboard-corporativo')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  private scope(user: AuthUser, queryTenantId?: string): { tenantId?: string; isMaster: boolean } {
    const isAdmin = ADMIN_ROLES.includes(user.role);
    const tenantId = isAdmin ? (queryTenantId || undefined) : (user.tenantId ?? undefined);
    return { tenantId, isMaster: isAdmin && !tenantId };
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
    @Query('periodo') periodo: PeriodoEvolucao = '7D',
  ) {
    const { tenantId, isMaster } = this.scope(user, queryTenantId);
    const data = await this.dashboardService.getEvolucaoRede(tenantId, isMaster, periodo);
    return { success: true, data };
  }

  @Get('corridas')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'granularidade', required: false, enum: ['HORA', 'DIA', 'SEMANA', 'MES'] })
  async corridas(
    @CurrentUser() user: AuthUser,
    @Query('tenantId') queryTenantId?: string,
    @Query('granularidade') granularidade: GranularidadeCorridas = 'DIA',
  ) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.dashboardService.getCorridasPorGranularidade(tenantId, granularidade);
    return { success: true, data };
  }

  @Get('receita')
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'granularidade', required: false, enum: ['DIARIA', 'SEMANAL', 'MENSAL'] })
  async receita(
    @CurrentUser() user: AuthUser,
    @Query('tenantId') queryTenantId?: string,
    @Query('granularidade') granularidade: GranularidadeReceita = 'DIARIA',
  ) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.dashboardService.getReceitaPorGranularidade(tenantId, granularidade);
    return { success: true, data };
  }

  @Get('categorias')
  @ApiQuery({ name: 'tenantId', required: false })
  async categorias(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.dashboardService.getCategoriasMaisUtilizadas(tenantId);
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

  @Get('atividades')
  @ApiQuery({ name: 'tenantId', required: false })
  async atividades(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId, isMaster } = this.scope(user, queryTenantId);
    const data = await this.dashboardService.getAtividades(tenantId, isMaster);
    return { success: true, data };
  }
}
