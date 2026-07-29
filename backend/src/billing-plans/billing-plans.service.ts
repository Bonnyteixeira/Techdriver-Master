import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DriverBillingPlan, BillingType } from './entities/driver-billing-plan.entity';
import { DriverSubscription, SubscriptionStatus, SubscriptionPaymentMethod } from './entities/driver-subscription.entity';
import { DriverDailyPayment, DiariaStatus } from './entities/driver-daily-payment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

// ADMIN_ROLES (Matriz + funcional global) opera em qualquer tenant por design — franquia
// (TENANT_ADMIN/MANAGER/FRANCHISEE) só mexe/enxerga o próprio tenant.
export function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

// Não-master é sempre restrito ao próprio tenant — ignora tenantId vindo da query.
export function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  return ADMIN_ROLES.includes(requester.role) ? tenantId : (requester.tenantId ?? undefined);
}

export interface SubscriptionWithDetails {
  id: string;
  driverId: string;
  planId: string;
  startedAt: Date;
  expiresAt: Date | null;
  status: SubscriptionStatus;
  paymentMethod: SubscriptionPaymentMethod;
  installments: number;
  motoristaNome: string;
  tenantId: string;
  planoNome: string;
  planoValor: number;
  billingType: BillingType;
}

export interface DiariaComMotorista {
  id: string;
  tenantId: string;
  driverId: string;
  motoristaNome: string;
  referenceDate: string;
  value: number;
  status: DiariaStatus;
  paidAt: Date | null;
}

export interface DiariaStats {
  totalRecebido: number;
  totalPendenteValor: number;
  totalPendenteCount: number;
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

    @InjectRepository(DriverDailyPayment)
    private readonly diariaRepo: Repository<DriverDailyPayment>,

    @InjectRepository(Motorista)
    private readonly motoristaRepo: Repository<Motorista>,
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
        // Clamp defensivo: plan.value é digitado como % no wizard, sem limite superior
        // na validação do DTO (o mesmo campo serve de valor em R$ pra DAILY_FEE/
        // MONTHLY_SUBSCRIPTION, então não dá pra travar em @Max(100) lá). Sem isso, um
        // plano configurado por engano acima de 100% geraria valorMotorista negativo.
        const rate = Math.min(Math.max(Number(plan.value), 0), 100) / 100;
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
  async findSubscriptionsByTenant(requester: RequestingUser, tenantId?: string): Promise<SubscriptionWithDetails[]> {
    await this.atualizarInadimplentes();
    const scoped = scopedTenantId(requester, tenantId);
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
      .addSelect('sub.paymentMethod', 'paymentMethod')
      .addSelect('sub.installments', 'installments')
      .addSelect('mot.name', 'motoristaNome')
      .addSelect('mot.tenantId', 'tenantId')
      .addSelect('plan.name', 'planoNome')
      .addSelect('plan.value', 'planoValor')
      .addSelect('plan.billingType', 'billingType')
      .orderBy('sub.startedAt', 'DESC');
    if (scoped) q.andWhere('mot.tenant_id = :tenantId', { tenantId: scoped });
    return q.getRawMany();
  }

  async createPlan(dto: Partial<DriverBillingPlan>): Promise<DriverBillingPlan> {
    return this.planRepo.save(this.planRepo.create(dto));
  }

  async createSubscription(
    driverId: string,
    planId: string,
    requester: RequestingUser,
    expiresAt?: Date,
    paymentMethod: SubscriptionPaymentMethod = SubscriptionPaymentMethod.A_VISTA,
    installments = 1,
  ): Promise<DriverSubscription> {
    const motorista = await this.motoristaRepo.findOne({ where: { id: driverId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    assertTenantAccess(motorista.tenantId, requester);
    const sub = this.subscriptionRepo.create({
      driverId,
      planId,
      startedAt: new Date(),
      expiresAt: expiresAt ?? null,
      status: SubscriptionStatus.ATIVO,
      paymentMethod,
      installments: paymentMethod === SubscriptionPaymentMethod.PARCELADO ? installments : 1,
    });
    return this.subscriptionRepo.save(sub);
  }

  // ─── Diárias (DriverDailyPayment) ────────────────────────────────────────
  // Um motorista no modelo DAILY_FEE/HYBRID paga uma taxa fixa diária em vez de
  // comissão por corrida. Não há webhook/gateway automático pra isso ainda —
  // o registro é feito manualmente pela operação (ex.: confirmando um PIX
  // recebido fora do sistema), o mesmo padrão usado hoje para conciliação manual
  // em outras telas do Financeiro.
  async listDiarias(requester: RequestingUser, tenantId?: string, status?: DiariaStatus): Promise<DiariaComMotorista[]> {
    await this.atualizarDiariasAtrasadas(scopedTenantId(requester, tenantId));
    const scoped = scopedTenantId(requester, tenantId);
    const q = this.diariaRepo
      .createQueryBuilder('d')
      .innerJoin(Motorista, 'mot', 'mot.id = d.driver_id')
      .select('d.id', 'id')
      .addSelect('d.tenantId', 'tenantId')
      .addSelect('d.driverId', 'driverId')
      .addSelect('mot.name', 'motoristaNome')
      .addSelect('d.referenceDate', 'referenceDate')
      .addSelect('d.value', 'value')
      .addSelect('d.status', 'status')
      .addSelect('d.paidAt', 'paidAt')
      .orderBy('d.referenceDate', 'DESC');
    if (scoped) q.andWhere('d.tenant_id = :tenantId', { tenantId: scoped });
    if (status) q.andWhere('d.status = :status', { status });
    const rows = await q.getRawMany();
    return rows.map((r) => ({ ...r, value: Number(r.value) }));
  }

  async diariaStats(requester: RequestingUser, tenantId?: string): Promise<DiariaStats> {
    await this.atualizarDiariasAtrasadas(scopedTenantId(requester, tenantId));
    const scoped = scopedTenantId(requester, tenantId);
    const base = this.diariaRepo.createQueryBuilder('d');
    if (scoped) base.where('d.tenant_id = :tenantId', { tenantId: scoped });

    const [pagas, pendentes] = await Promise.all([
      base.clone().andWhere('d.status = :s', { s: DiariaStatus.PAGA }).select('COALESCE(SUM(d.value),0)', 'total').getRawOne(),
      base.clone().andWhere('d.status = :s', { s: DiariaStatus.PENDENTE }).select('COALESCE(SUM(d.value),0)', 'total').addSelect('COUNT(*)', 'count').getRawOne(),
    ]);

    return {
      totalRecebido: Number(pagas?.total ?? 0),
      totalPendenteValor: Number(pendentes?.total ?? 0),
      totalPendenteCount: Number(pendentes?.count ?? 0),
    };
  }

  async registrarDiaria(driverId: string, requester: RequestingUser, referenceDate?: string, value?: number, status: DiariaStatus = DiariaStatus.PENDENTE): Promise<DriverDailyPayment> {
    const motorista = await this.motoristaRepo.findOne({ where: { id: driverId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    assertTenantAccess(motorista.tenantId, requester);

    let valorFinal = value;
    if (valorFinal == null) {
      const plano = await this.findActivePlan(motorista.tenantId);
      if (!plano || (plano.billingType !== BillingType.DAILY_FEE && plano.billingType !== BillingType.HYBRID)) {
        throw new BadRequestException('Motorista não está em um plano de cobrança por diária (DAILY_FEE/HYBRID) — informe o valor manualmente.');
      }
      valorFinal = Number(plano.value);
    }

    const diaria = this.diariaRepo.create({
      tenantId: motorista.tenantId,
      driverId,
      referenceDate: referenceDate ?? new Date().toISOString().slice(0, 10),
      value: valorFinal,
      status,
      paidAt: status === DiariaStatus.PAGA ? new Date() : null,
    });
    try {
      return await this.diariaRepo.save(diaria);
    } catch (err: any) {
      if (err.code === '23505') throw new BadRequestException('Já existe uma diária registrada para este motorista nesta data.');
      throw err;
    }
  }

  async marcarDiariaPaga(id: string, requester: RequestingUser): Promise<DriverDailyPayment> {
    const diaria = await this.diariaRepo.findOne({ where: { id } });
    if (!diaria) throw new NotFoundException('Diária não encontrada');
    assertTenantAccess(diaria.tenantId, requester);
    diaria.status = DiariaStatus.PAGA;
    diaria.paidAt = new Date();
    return this.diariaRepo.save(diaria);
  }

  // Diária PENDENTE cuja data de referência já passou vira ATRASADA — calculado
  // sob demanda (sem cron dedicado ainda) sempre que a lista/estatística é
  // consultada, mesmo espírito de "sem dado de demonstração pré-calculado"
  // usado no resto do sistema.
  async atualizarDiariasAtrasadas(tenantId?: string): Promise<void> {
    const q = this.diariaRepo.createQueryBuilder()
      .update(DriverDailyPayment)
      .set({ status: DiariaStatus.ATRASADA })
      .where('status = :pendente', { pendente: DiariaStatus.PENDENTE })
      .andWhere('reference_date < CURRENT_DATE');
    if (tenantId) q.andWhere('tenant_id = :tenantId', { tenantId });
    await q.execute();
  }

  // Assinatura ATIVA cuja expiresAt já passou sem renovação vira INADIMPLENTE
  // — usado pelas Regras Operacionais (bloqueio "assinatura vencida").
  async atualizarInadimplentes(tenantId?: string): Promise<void> {
    const q = this.subscriptionRepo.createQueryBuilder()
      .update(DriverSubscription)
      .set({ status: SubscriptionStatus.INADIMPLENTE })
      .where('status = :ativo', { ativo: SubscriptionStatus.ATIVO })
      .andWhere('expires_at IS NOT NULL AND expires_at < NOW()');
    if (tenantId) {
      q.andWhere('driver_id IN (SELECT id FROM motoristas WHERE tenant_id = :tenantId)', { tenantId });
    }
    await q.execute();
  }

  // Renova por mais um ciclo mensal a partir da data de expiração atual (ou de
  // hoje, se já tiver vencido) — o plano ainda não guarda "duração" configurável
  // por ciclo, então o padrão é sempre mensal (mesmo ciclo usado pelo billingType
  // MONTHLY_SUBSCRIPTION).
  async renovarAssinatura(id: string, requester: RequestingUser, novaExpiresAt?: Date): Promise<DriverSubscription> {
    const sub = await this.subscriptionRepo.findOne({ where: { id } });
    if (!sub) throw new NotFoundException('Assinatura não encontrada');
    const motorista = await this.motoristaRepo.findOne({ where: { id: sub.driverId } });
    assertTenantAccess(motorista?.tenantId, requester);

    let proximaData = novaExpiresAt;
    if (!proximaData) {
      const base = sub.expiresAt && sub.expiresAt.getTime() > Date.now() ? new Date(sub.expiresAt) : new Date();
      base.setMonth(base.getMonth() + 1);
      proximaData = base;
    }
    sub.status = SubscriptionStatus.ATIVO;
    sub.expiresAt = proximaData;
    return this.subscriptionRepo.save(sub);
  }

  async cancelarAssinatura(id: string, requester: RequestingUser): Promise<DriverSubscription> {
    const sub = await this.subscriptionRepo.findOne({ where: { id } });
    if (!sub) throw new NotFoundException('Assinatura não encontrada');
    const motorista = await this.motoristaRepo.findOne({ where: { id: sub.driverId } });
    assertTenantAccess(motorista?.tenantId, requester);
    sub.status = SubscriptionStatus.CANCELADO;
    return this.subscriptionRepo.save(sub);
  }
}
