import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverBillingPlan, BillingType } from './entities/driver-billing-plan.entity';
import { DriverSubscription, SubscriptionStatus } from './entities/driver-subscription.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';

export interface SubscriptionWithDetails {
  id: string;
  driverId: string;
  planId: string;
  startedAt: Date;
  expiresAt: Date | null;
  status: SubscriptionStatus;
  motoristaNome: string;
  tenantId: string;
  planoNome: string;
  planoValor: number;
  billingType: BillingType;
}

export interface CommissionResult {
  comissaoPlataforma: number;
  valorMotorista: number;
  billingType: BillingType | 'DEFAULT';
  rateApplied: number;
}

@Injectable()
export class BillingPlansService {
  constructor(
    @InjectRepository(DriverBillingPlan)
    private readonly planRepo: Repository<DriverBillingPlan>,

    @InjectRepository(DriverSubscription)
    private readonly subscriptionRepo: Repository<DriverSubscription>,
  ) {}

  async findActivePlan(tenantId: string): Promise<DriverBillingPlan | null> {
    return this.planRepo.findOne({ where: { tenantId, active: true } });
  }

  /**
   * Calcula divisão financeira com base no plano ativo do tenant.
   * RN-MON-001: fallback para 20% se nenhum plano ativo existir.
   * RN-MON-002: cada tenant tem sua própria estratégia.
   * RN-MON-007: isolamento total entre tenants.
   */
  async calculateCommission(tenantId: string, valorTotal: number): Promise<CommissionResult> {
    const plan = await this.findActivePlan(tenantId);

    if (!plan) {
      // RN-MON-001 fallback padrão
      const comissaoPlataforma = +(valorTotal * 0.2).toFixed(2);
      return {
        comissaoPlataforma,
        valorMotorista: +(valorTotal - comissaoPlataforma).toFixed(2),
        billingType: 'DEFAULT',
        rateApplied: 20,
      };
    }

    switch (plan.billingType) {
      case BillingType.COMMISSION:
      case BillingType.HYBRID: {
        const rate = Number(plan.value) / 100;
        const comissaoPlataforma = +(valorTotal * rate).toFixed(2);
        return {
          comissaoPlataforma,
          valorMotorista: +(valorTotal - comissaoPlataforma).toFixed(2),
          billingType: plan.billingType,
          rateApplied: Number(plan.value),
        };
      }
      case BillingType.DAILY_FEE:
      case BillingType.MONTHLY_SUBSCRIPTION:
        // Motorista retém 100% da corrida — receita vem da taxa/assinatura
        return {
          comissaoPlataforma: 0,
          valorMotorista: +valorTotal.toFixed(2),
          billingType: plan.billingType,
          rateApplied: 0,
        };
      default: {
        const comissaoPlataforma = +(valorTotal * 0.2).toFixed(2);
        return {
          comissaoPlataforma,
          valorMotorista: +(valorTotal - comissaoPlataforma).toFixed(2),
          billingType: 'DEFAULT',
          rateApplied: 20,
        };
      }
    }
  }

  // Tela "Assinaturas" do módulo Financeiro precisa listar todas as assinaturas
  // da rede (ou de uma franquia), não apenas por motorista — a entidade
  // DriverSubscription não tem tenantId próprio, então o filtro é feito via
  // join com o motorista dono da assinatura.
  async findSubscriptionsByTenant(tenantId?: string): Promise<SubscriptionWithDetails[]> {
    const q = this.subscriptionRepo
      .createQueryBuilder('sub')
      .innerJoin(Motorista, 'mot', 'mot.id = sub.driver_id')
      .innerJoin(DriverBillingPlan, 'plan', 'plan.id = sub.plan_id')
      .select('sub.id', 'id')
      .addSelect('sub.driverId', 'driverId')
      .addSelect('sub.planId', 'planId')
      .addSelect('sub.startedAt', 'startedAt')
      .addSelect('sub.expiresAt', 'expiresAt')
      .addSelect('sub.status', 'status')
      .addSelect('mot.name', 'motoristaNome')
      .addSelect('mot.tenantId', 'tenantId')
      .addSelect('plan.name', 'planoNome')
      .addSelect('plan.value', 'planoValor')
      .addSelect('plan.billingType', 'billingType')
      .orderBy('sub.startedAt', 'DESC');
    if (tenantId) q.andWhere('mot.tenant_id = :tenantId', { tenantId });
    return q.getRawMany();
  }

  async createPlan(dto: Partial<DriverBillingPlan>): Promise<DriverBillingPlan> {
    return this.planRepo.save(this.planRepo.create(dto));
  }

  async createSubscription(driverId: string, planId: string, expiresAt?: Date): Promise<DriverSubscription> {
    const sub = this.subscriptionRepo.create({
      driverId,
      planId,
      startedAt: new Date(),
      expiresAt: expiresAt ?? null,
      status: SubscriptionStatus.ATIVO,
    });
    return this.subscriptionRepo.save(sub);
  }
}
