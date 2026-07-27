import { Controller, ForbiddenException, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PricingRulesService } from './pricing-rules.service';
import { UpsertPricingRuleDto } from './dto/upsert-pricing-rule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

interface RequestingUser {
  role: Role;
  tenantId?: string | null;
}

@ApiTags('Pricing Rules')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('pricing-rules')
export class PricingRulesController {
  constructor(private readonly svc: PricingRulesService) {}

  // Não-master é sempre restrito ao próprio tenant — mesmo que passe outro :tenantId na
  // URL (achado real de auditoria: TENANT_ADMIN/MANAGER conseguiam ler/sobrescrever a
  // tarifa de outra franquia só trocando o parâmetro).
  private assertTenantAccess(tenantId: string, user: RequestingUser): void {
    if (!MASTER_ROLES.includes(user.role) && tenantId !== user.tenantId) {
      throw new ForbiddenException('Acesso negado à tarifa de outro tenant');
    }
  }

  @Get(':tenantId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Regra de tarifação ativa do tenant' })
  async findActive(@Param('tenantId') tenantId: string, @CurrentUser() user: RequestingUser) {
    this.assertTenantAccess(tenantId, user);
    const data = await this.svc.findActive(tenantId);
    return { success: true, data };
  }

  @Post(':tenantId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Criar ou atualizar regra de tarifação do tenant' })
  async upsert(@Param('tenantId') tenantId: string, @Body() dto: UpsertPricingRuleDto, @CurrentUser() user: RequestingUser) {
    this.assertTenantAccess(tenantId, user);
    const data = await this.svc.upsert(tenantId, dto);
    return { success: true, message: 'Regra de tarifação atualizada', data };
  }

  @Get(':tenantId/simulate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Simular valor de corrida com a tarifa atual' })
  async simulate(
    @Param('tenantId') tenantId: string,
    @Query('km') km: string,
    @Query('minutos') minutos: string,
    @CurrentUser() user: RequestingUser,
  ) {
    this.assertTenantAccess(tenantId, user);
    const fare = await this.svc.calculateFare(tenantId, parseFloat(km) || 0, parseFloat(minutos) || 0);
    return { success: true, data: { estimatedFare: fare } };
  }
}
