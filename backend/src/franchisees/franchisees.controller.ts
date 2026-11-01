import { Controller, ForbiddenException, Get, Patch, Post, Param, Query, Body, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { FranchiseesService } from './franchisees.service';
import { TenantsService } from '../tenants/tenants.service';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { ConfigureRoyaltyDto } from './dto/configure-royalty.dto';
import { CalculateRoyaltyDto } from './dto/calculate-royalty.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';

interface RequestingUser {
  role: Role;
  tenantId?: string | null;
}

@ApiTags('Franchisees — Royalties')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('franchisees')
export class FranchiseesController {
  constructor(
    private readonly franchiseesService: FranchiseesService,
    private readonly tenantsService: TenantsService,
    private readonly tenantReadiness: TenantReadinessService,
  ) {}

  // Portal do franqueado: TENANT_ADMIN é o admin operacional real de uma franquia
  // (criado pelo wizard) e FRANCHISEE é o papel legado/portal restrito — nenhum dos
  // dois opera globalmente, então ambos só podem ver o portal do próprio tenant.
  // FINANCIAL_ADMIN e master-level (MASTER_ADMIN/SUPER_ADMIN) operam globalmente por design.
  private assertPortalAccess(tenantId: string, user: RequestingUser): void {
    const restrito = user.role === Role.FRANCHISEE || user.role === Role.TENANT_ADMIN;
    if (restrito && tenantId !== user.tenantId) {
      throw new ForbiddenException('Acesso negado ao portal de outra franquia');
    }
  }

  // Prontidão pra ativação operacional — a franquia consulta o que ainda
  // falta configurar antes de pedir homologação.
  @Get(':tenantId/activation-readiness')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FRANCHISEE, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'O que falta pra franquia entrar em operação — GET /franchisees/:tenantId/activation-readiness' })
  async activationReadiness(@Param('tenantId', ParseUUIDPipe) tenantId: string, @CurrentUser() user: RequestingUser) {
    this.assertPortalAccess(tenantId, user);
    const data = await this.tenantsService.getActivationReadiness(tenantId);
    return { success: true, data };
  }

  // RN-036 — prontidão para PRODUÇÃO (o que o app exige para cadastro, login
  // e corrida): tarifa, pagamento, contrato/documentos/modalidade do motorista,
  // FCM. Mesmo escopo de acesso do checklist de ativação.
  @Get(':tenantId/production-readiness')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FRANCHISEE, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'RN-036 — itens de prontidão para o app (passageiro/motorista) — GET /franchisees/:tenantId/production-readiness' })
  async productionReadiness(@Param('tenantId', ParseUUIDPipe) tenantId: string, @CurrentUser() user: RequestingUser) {
    this.assertPortalAccess(tenantId, user);
    const data = await this.tenantReadiness.avaliar(tenantId);
    return { success: true, data };
  }

  // Franquia sinaliza que terminou a configuração e solicita homologação da
  // Matriz (PENDENTE → EM_ANALISE). Ativar de fato continua sendo exclusivo
  // da Matriz (PATCH /master/tenants/:id/activate).
  @Post(':tenantId/request-homologation')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FRANCHISEE, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Solicitar homologação da operação à Matriz — POST /franchisees/:tenantId/request-homologation' })
  async requestHomologation(@Param('tenantId', ParseUUIDPipe) tenantId: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    this.assertPortalAccess(tenantId, user);
    const data = await this.tenantsService.markUnderReview(tenantId, user.sub);
    return { success: true, message: 'Homologação solicitada — a Matriz vai analisar a operação.', data };
  }

  @Get('royalty/:tenantId')
  @Roles(Role.MASTER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Obter configuração de royalty da franquia — RN-MON-004' })
  async getRoyalty(@Param('tenantId', ParseUUIDPipe) tenantId: string) {
    const data = await this.franchiseesService.findByTenant(tenantId);
    return { success: true, data };
  }

  @Patch('royalty/:tenantId')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Configurar royalty da franquia — RN-MON-004 + RN-FRQ-004 (auditado)' })
  async configureRoyalty(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: ConfigureRoyaltyDto,
  ) {
    const data = await this.franchiseesService.configure(tenantId, userId, dto);
    return { success: true, message: 'Royalty configurado com sucesso', data };
  }

  @Post('royalty/:tenantId/calculate')
  @Roles(Role.MASTER_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Calcular royalty com base no faturamento — RN-MON-004' })
  async calculateRoyalty(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @Body() dto: CalculateRoyaltyDto,
  ) {
    const data = await this.franchiseesService.calculate(tenantId, dto.faturamento);
    return { success: true, data };
  }

  @Get(':tenantId/dashboard')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FRANCHISEE, Role.TENANT_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Dashboard resumido para o portal do franqueado' })
  async getPortalDashboard(@Param('tenantId', ParseUUIDPipe) tenantId: string, @CurrentUser() user: RequestingUser) {
    this.assertPortalAccess(tenantId, user);
    const data = await this.franchiseesService.getPortalDashboard(tenantId);
    return { success: true, data };
  }

  @Get(':tenantId/financial')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FRANCHISEE, Role.TENANT_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Resumo financeiro mensal para o portal do franqueado' })
  @ApiQuery({ name: 'month', required: false })
  @ApiQuery({ name: 'year', required: false })
  async getFinancialSummary(
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @CurrentUser() user: RequestingUser,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    this.assertPortalAccess(tenantId, user);
    const data = await this.franchiseesService.getFinancialSummary(
      tenantId,
      month ? +month : undefined,
      year ? +year : undefined,
    );
    return { success: true, data };
  }

  @Get(':tenantId/royalties')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FRANCHISEE, Role.TENANT_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Histórico de royalties do franqueado' })
  async getRoyaltyHistory(@Param('tenantId', ParseUUIDPipe) tenantId: string, @CurrentUser() user: RequestingUser) {
    this.assertPortalAccess(tenantId, user);
    const data = await this.franchiseesService.getRoyaltyHistory(tenantId);
    return { success: true, data };
  }
}
