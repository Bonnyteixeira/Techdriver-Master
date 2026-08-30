import { Controller, Get, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { AnalyticsService } from './analytics.service';

interface AuthUser {
  role: Role;
  tenantId: string | null;
}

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
  constructor(private readonly analyticsService: AnalyticsService) {}

  private scope(user: AuthUser, queryTenantId?: string): { tenantId?: string; isMaster: boolean } {
    const isAdmin = ADMIN_ROLES.includes(user.role);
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
    const { tenantId, isMaster } = this.scope(user, queryTenantId);
    const data = await this.analyticsService.getExecutivo(tenantId, isMaster);
    return { success: true, data };
  }

  @Get('operacional')
  @ApiQuery({ name: 'tenantId', required: false })
  async operacional(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.analyticsService.getOperacional(tenantId);
    return { success: true, data };
  }

  @Get('financeiro')
  @ApiQuery({ name: 'tenantId', required: false })
  async financeiro(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.analyticsService.getFinanceiroReal(tenantId);
    return { success: true, data };
  }

  @Get('corridas')
  @ApiQuery({ name: 'tenantId', required: false })
  async corridas(@CurrentUser() user: AuthUser, @Query('tenantId') queryTenantId?: string) {
    const { tenantId } = this.scope(user, queryTenantId);
    const data = await this.analyticsService.getCorridasReal(tenantId);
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
  @Get('franquias')
  async franquias(@CurrentUser() user: AuthUser) {
    const isAdmin = ADMIN_ROLES.includes(user.role);
    const data = isAdmin
      ? await this.analyticsService.getFranquias()
      : { franquiasAtivas: 0, receitaPorFranquia: [], corridasPorFranquia: [], motoristasPorFranquia: [], passageirosPorFranquia: [] };
    return { success: true, data };
  }

  @Get('comparativos')
  async comparativos(@CurrentUser() user: AuthUser) {
    const isAdmin = ADMIN_ROLES.includes(user.role);
    const data = isAdmin ? await this.analyticsService.getComparativos() : [];
    return { success: true, data };
  }
}
