import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { AnalyticsService } from './analytics.service';

interface AuthUser {
  role: Role;
  tenantId: string | null;
}

// Mesmo padrão de escopo do dashboard-corporativo: aberto a qualquer usuário
// autenticado, tenantId resolvido a partir do JWT (papéis não-Matriz não
// conseguem inspecionar outro tenant via query param).
@ApiTags('Analytics')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  private scope(user: AuthUser, queryTenantId?: string): { tenantId?: string; isMaster: boolean } {
    const isAdmin = ADMIN_ROLES.includes(user.role);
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
