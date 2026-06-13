import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PricingRulesService } from './pricing-rules.service';
import { UpsertPricingRuleDto } from './dto/upsert-pricing-rule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Pricing Rules')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('pricing-rules')
export class PricingRulesController {
  constructor(private readonly svc: PricingRulesService) {}

  @Get(':tenantId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Regra de tarifação ativa do tenant' })
  async findActive(@Param('tenantId') tenantId: string) {
    const data = await this.svc.findActive(tenantId);
    return { success: true, data };
  }

  @Post(':tenantId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Criar ou atualizar regra de tarifação do tenant' })
  async upsert(@Param('tenantId') tenantId: string, @Body() dto: UpsertPricingRuleDto) {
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
  ) {
    const fare = await this.svc.calculateFare(tenantId, parseFloat(km) || 0, parseFloat(minutos) || 0);
    return { success: true, data: { estimatedFare: fare } };
  }
}
