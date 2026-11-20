import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { OperationalDashboardService } from './operational-dashboard.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequestingUser } from '../billing-plans/billing-plans.service';
import { Role } from '../roles/roles.enum';

const GESTAO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.FRANCHISEE];

@ApiTags('Gestão Operacional — Dashboard')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('gestao-operacional')
@Roles(...GESTAO_ROLES)
@Controller('operational-dashboard')
export class OperationalDashboardController {
  constructor(private readonly svc: OperationalDashboardService) {}

  @Get('indicadores')
  @ApiQuery({ name: 'tenantId', required: false })
  async indicadores(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.indicadores(user, tenantId);
    return { success: true, data };
  }

  @Get('series')
  @ApiQuery({ name: 'tenantId', required: false })
  async series(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.series(user, tenantId);
    return { success: true, data };
  }
}
