import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BillingPlansService } from './billing-plans.service';
import { CreateBillingPlanDto } from './dto/create-billing-plan.dto';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { CreateDailyPaymentDto } from './dto/create-daily-payment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';
import { InjectRepository } from '@nestjs/typeorm';
import { DriverBillingPlan } from './entities/driver-billing-plan.entity';
import { DriverSubscription } from './entities/driver-subscription.entity';
import { DiariaStatus } from './entities/driver-daily-payment.entity';
import { Repository } from 'typeorm';

@ApiTags('Billing Plans')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('billing-plans')
export class BillingPlansController {
  constructor(
    private readonly svc: BillingPlansService,
    @InjectRepository(DriverBillingPlan) private readonly planRepo: Repository<DriverBillingPlan>,
    @InjectRepository(DriverSubscription) private readonly subRepo: Repository<DriverSubscription>,
  ) {}

  @Get('tenant/:tenantId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Listar planos de cobrança do tenant' })
  async findByTenant(@Param('tenantId') tenantId: string) {
    const data = await this.planRepo.find({ where: { tenantId }, order: { createdAt: 'DESC' } });
    return { success: true, data };
  }

  @Get('tenant/:tenantId/active')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Plano ativo do tenant' })
  async findActive(@Param('tenantId') tenantId: string) {
    const data = await this.svc.findActivePlan(tenantId);
    return { success: true, data };
  }

  @Post('tenant/:tenantId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Criar plano de cobrança' })
  async create(@Param('tenantId') tenantId: string, @Body() dto: CreateBillingPlanDto) {
    const data = await this.svc.createPlan({ ...dto, tenantId });
    return { success: true, message: 'Plano criado com sucesso', data };
  }

  @Patch(':planId/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Ativar plano (desativa os outros do mesmo tenant)' })
  async activate(@Param('planId') planId: string) {
    const plan = await this.planRepo.findOne({ where: { id: planId } });
    if (!plan) return { success: false, message: 'Plano não encontrado' };
    await this.planRepo.update({ tenantId: plan.tenantId }, { active: false });
    await this.planRepo.update(planId, { active: true });
    return { success: true, message: 'Plano ativado com sucesso' };
  }

  @Post('subscriptions')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Assinar plano para motorista' })
  async subscribe(@Body() dto: CreateSubscriptionDto) {
    const data = await this.svc.createSubscription(
      dto.driverId,
      dto.planId,
      dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      dto.paymentMethod,
      dto.installments,
    );
    return { success: true, message: 'Assinatura criada', data };
  }

  @Get('subscriptions')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Listar assinaturas em rede (multi-tenant), com dados do motorista e do plano' })
  @ApiQuery({ name: 'tenantId', required: false })
  async findSubscriptions(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.findSubscriptionsByTenant(tenantId);
    return { success: true, data };
  }

  @Get('subscriptions/driver/:driverId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Assinaturas do motorista' })
  async driverSubscriptions(@Param('driverId') driverId: string) {
    const data = await this.subRepo.find({ where: { driverId }, order: { startedAt: 'DESC' } });
    return { success: true, data };
  }

  @Post('tenant/:tenantId/simulate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Simular divisão financeira de corrida' })
  async simulate(@Param('tenantId') tenantId: string, @Body() body: { rideValue?: number; valorTotal?: number }) {
    const value = body.rideValue ?? body.valorTotal ?? 0;
    const data = await this.svc.calculateCommission(tenantId, value);
    return { success: true, data };
  }

  // ─── Diárias ──────────────────────────────────────────────────────────────

  @Get('diarias')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Listar pagamentos de diária (multi-tenant), com nome do motorista' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: DiariaStatus })
  async listDiarias(@Query('tenantId') tenantId?: string, @Query('status') status?: DiariaStatus) {
    const data = await this.svc.listDiarias(tenantId, status);
    return { success: true, data };
  }

  @Get('diarias/stats')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.FRANCHISEE)
  @ApiOperation({ summary: 'Totais de diárias recebidas/pendentes' })
  @ApiQuery({ name: 'tenantId', required: false })
  async diariaStats(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.diariaStats(tenantId);
    return { success: true, data };
  }

  @Post('diarias')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Registrar pagamento de diária (confirmação manual, ex.: PIX recebido)' })
  async registrarDiaria(@Body() dto: CreateDailyPaymentDto) {
    const data = await this.svc.registrarDiaria(dto.driverId, dto.referenceDate, dto.value, dto.status);
    return { success: true, message: 'Diária registrada com sucesso', data };
  }

  @Patch('diarias/:id/pagar')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FINANCIAL_ADMIN)
  @ApiOperation({ summary: 'Confirmar pagamento de uma diária pendente' })
  async pagarDiaria(@Param('id') id: string) {
    const data = await this.svc.marcarDiariaPaga(id);
    return { success: true, message: 'Diária confirmada como paga', data };
  }
}
