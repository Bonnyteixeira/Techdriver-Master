import { Controller, Get, Put, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PaymentRoutingRulesService, RoteamentoFinanceiro } from './payment-routing-rules.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

const GATEWAY_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN];

@ApiTags('Payment Providers — Roteamento Financeiro')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...GATEWAY_MGMT_ROLES)
@Controller('payment-providers/routing')
export class PaymentRoutingRulesController {
  constructor(private readonly svc: PaymentRoutingRulesService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    if (ADMIN_ROLES.includes(user.role as any)) return tenantIdParam || null;
    return user.tenantId ?? null;
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async get(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.get(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Put()
  @ApiQuery({ name: 'tenantId', required: false })
  async update(@CurrentUser() user: { role: string; tenantId?: string | null }, @Body() patch: Partial<RoteamentoFinanceiro>, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.update(this.resolveScope(user, tenantId), patch);
    return { success: true, data };
  }
}
