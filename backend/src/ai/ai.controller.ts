import { Controller, Post, Get, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { AssessRiskDto } from './dto/assess-risk.dto';
import { DynamicPricingDto } from './dto/dynamic-pricing.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('AI — Inteligência Artificial')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  // doc/14 §Score de Risco / §Detecção de Fraudes — RN-IA-001 a RN-IA-005
  @Post('risk/assess')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Avaliar score de risco de uma entidade — doc/14 §Detecção de Fraudes' })
  async assessRisk(
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: AssessRiskDto,
  ) {
    const data = await this.aiService.assessRisk({ tenantId, ...dto });
    return { success: true, data };
  }

  // doc/14 §Precificação Inteligente — multiplica tarifas por oferta/demanda
  @Post('pricing/multiplier')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Calcular multiplicador de surto por oferta/demanda — doc/14 §Precificação Inteligente' })
  async getDynamicMultiplier(
    @CurrentUser('tenantId') tenantId: string,
    @Body() dto: DynamicPricingDto,
  ) {
    const data = await this.aiService.getDynamicMultiplier({ tenantId, ...dto });
    return { success: true, data };
  }

  // Relatórios inteligentes — resumo consolidado com recomendações automáticas
  @Get('insights')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Dashboard de insights inteligentes com recomendações — doc/14 §Relatórios' })
  async getInsights(@CurrentUser('tenantId') tenantId: string) {
    const data = await this.aiService.getInsights(tenantId);
    return { success: true, data };
  }

  // RN-IA-001 + RN-IA-002: histórico auditável de todas as análises
  @Get('logs')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Histórico de análises de IA (auditável) — RN-IA-001/002' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async getLogs(
    @CurrentUser('tenantId') tenantId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.aiService.getLogs(tenantId, +page, +limit);
    return { success: true, ...result };
  }
}
