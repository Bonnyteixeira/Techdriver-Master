import { Injectable, BadRequestException, ForbiddenException, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DriverBillingPlan, BillingType } from './entities/driver-billing-plan.entity';
import { DriverSubscription, SubscriptionStatus, SubscriptionPaymentMethod, MeioMensalidade, paymentMethodLegado } from './entities/driver-subscription.entity';
import { DriverDailyPayment, DiariaStatus } from './entities/driver-daily-payment.entity';
import { DriverSubscriptionInstallment, ParcelaStatus } from './entities/driver-subscription-installment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

// MEN-08 / RN-080 — ciclo da mensalidade e calendário das parcelas.
export const CICLO_MENSALIDADE_DIAS = 30;
export const PRIMEIRO_VENCIMENTO_DIAS = 3;
// Parcela vencida há mais que isto põe a assinatura em INADIMPLENTE.
export const TOLERANCIA_INADIMPLENCIA_DIAS = 5;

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

// TD-M03 (Remediação Go-Live): FAIL-CLOSED. Antes, um papel de franquia com
// `tenantId` nulo/ausente no JWT (usuário mal-provisionado / drift de papel)
// recebia `undefined` aqui, e os chamadores faziam `if (scoped) q.where(...)`
// → sem filtro → REDE INTEIRA (extratos financeiros, GPS, avaliações, listas).
// Agora delega para `resolveTenantScope`, que lança `ForbiddenException` nesse
// caso — mesma assinatura, chamadores inalterados. ADMIN_ROLES (Matriz +
// funcional global) continua podendo escolher o tenant / operar em escopo de
// rede. Consumido por controladoria, liquidacao, operational-dashboard,
// withdrawals (list/stats).
export function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  return resolveTenantScope(requester, tenantId, { adminRoles: ADMIN_ROLES });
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

    // MEN-08 — opcional só para os testes antigos que montam o service sem ele;
    // no app o BillingPlansModule sempre registra a entidade.
    @Optional() @InjectRepository(DriverSubscriptionInstallment)
    private readonly parcelaRepo?: Repository<DriverSubscriptionInstallment>,
  ) {}

  /**
   * MEN-08 — parcelas de um ciclo da mensalidade, calculadas no servidor:
   * valor do plano dividido em centavos (o resto vai na 1ª parcela, a soma
   * bate exatamente com o plano) e vencimentos escalonados dentro do ciclo de
   * 30 dias — 1º em PRIMEIRO_VENCIMENTO_DIAS, os demais a cada 30/n dias
   * (RN-080).
   */
  static calcularParcelas(valorPlano: number, n: number, inicio: Date): { numero: number; valor: number; vencimento: string }[] {
    const totalCentavos = Math.round(Number(valorPlano) * 100);
    const base = Math.floor(totalCentavos / n);
    const resto = totalCentavos - base * n;
    const passo = Math.floor(CICLO_MENSALIDADE_DIAS / n);
    return Array.from({ length: n }, (_, i) => {
      const venc = new Date(inicio.getTime());
      venc.setUTCDate(venc.getUTCDate() + PRIMEIRO_VENCIMENTO_DIAS + i * passo);
      return { numero: i + 1, valor: (base + (i === 0 ? resto : 0)) / 100, vencimento: venc.toISOString().slice(0, 10) };
    });
  }

  /** MEN-08 — cria as parcelas do ciclo (idempotente pelo UNIQUE subscription+ciclo+numero). */
  async criarParcelasDoCiclo(sub: DriverSubscription, plan: DriverBillingPlan, tenantId: string, ciclo: number, inicio: Date): Promise<DriverSubscriptionInstallment[]> {
    if (!this.parcelaRepo || !sub.meio) return [];
    if (plan.billingType !== BillingType.MONTHLY_SUBSCRIPTION && plan.billingType !== BillingType.HYBRID) return [];
    const existentes = await this.parcelaRepo.find({ where: { subscriptionId: sub.id, ciclo } });
    if (existentes.length > 0) return existentes;
    const linhas = BillingPlansService.calcularParcelas(Number(plan.value), Math.max(1, sub.installments ?? 1), inicio)
      .map((p) => this.parcelaRepo!.create({
        tenantId, subscriptionId: sub.id, driverId: sub.driverId, ciclo, numero: p.numero,
        totalParcelas: Math.max(1, sub.installments ?? 1), meio: sub.meio!, valor: p.valor, vencimento: p.vencimento,
        status: ParcelaStatus.PENDENTE,
      }));
    return this.parcelaRepo.save(linhas);
  }

  async findActivePlan(tenantId: string): Promise<DriverBillingPlan | null> {
    // "Plano Principal" da franquia — default do cálculo de comissão quando o
    // motorista não tem plano próprio. `active` só marca este (o wizard e
    // PATCH /activate garantem no máximo um por tenant).
    return this.planRepo.findOne({ where: { tenantId, active: true }, order: { createdAt: 'ASC' } });
  }

  // Plano da MODALIDADE escolhida pelo motorista (Etapa 09 do autocadastro,
  // gravada em `motorista.billingPlanId`). É esta que rege a comissão das
  // corridas dele — não o plano principal da franquia.
  async findPlanForDriver(driverId: string): Promise<DriverBillingPlan | null> {
    const motorista = await this.motoristaRepo.findOne({ where: { id: driverId } });
    if (!motorista?.billingPlanId) return null;
    // T-01 — o plano tem de ser da franquia do motorista (um billingPlanId de
    // outro tenant nunca rege a comissão dele).
    return this.planRepo.findOne({ where: { id: motorista.billingPlanId, tenantId: motorista.tenantId } });
  }

  /**
   * Percentual da plataforma/franquia sobre cada corrida, pelo plano.
   * COMMISSION: `value` é o percentual.
   * HYBRID (diária reduzida + porcentagem reduzida — wizard de franquia):
   * `value` é a parte FIXA (cobrada pelo fluxo de diárias) e `secondaryValue`
   * é a PORCENTAGEM. Antes o cálculo lia `value` como percentual — um híbrido
   * R$ 200 + 7,5% virava 100% de comissão e o motorista recebia zero. Plano
   * híbrido legado sem `secondaryValue` (criado antes do wizard gravar os dois
   * campos) mantém o comportamento anterior. Clamp 0..100 em ambos.
   */
  static percentualDoPlano(plan: DriverBillingPlan): number {
    const bruto = plan.billingType === BillingType.HYBRID && plan.secondaryValue != null
      ? Number(plan.secondaryValue)
      : Number(plan.value);
    return Math.min(Math.max(Number.isFinite(bruto) ? bruto : 0, 0), 100);
  }

  private applyCommission(plan: DriverBillingPlan | null, valorTotal: number): CommissionResult {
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
        // Clamp defensivo (percentualDoPlano): o DTO não trava @Max(100) porque o
        // mesmo campo serve de valor em R$ pra DAILY_FEE/MONTHLY_SUBSCRIPTION —
        // sem o clamp, um plano acima de 100% geraria valorMotorista negativo.
        const percentual = BillingPlansService.percentualDoPlano(plan);
        const comissaoPlataforma = +(valorTotal * (percentual / 100)).toFixed(2);
        return {
          comissaoPlataforma,
          valorMotorista: +(valorTotal - comissaoPlataforma).toFixed(2),
          billingType: plan.billingType,
          rateApplied: percentual,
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

  /**
   * Divisão financeira pelo plano PRINCIPAL do tenant (fallback / simulação).
   * RN-MON-001: fallback para 20% se nenhum plano principal existir.
   * RN-MON-002: cada tenant tem sua própria estratégia.
   * RN-MON-007: isolamento total entre tenants.
   */
  async calculateCommission(tenantId: string, valorTotal: number): Promise<CommissionResult> {
    return this.applyCommission(await this.findActivePlan(tenantId), valorTotal);
  }

  /**
   * Divisão financeira de uma corrida pela modalidade que o MOTORISTA escolheu
   * (motorista.billingPlanId). Cai pro plano principal do tenant e, na
   * ausência dele, pro padrão de 20%.
   */
  async calculateCommissionForDriver(
    tenantId: string,
    driverId: string | null | undefined,
    valorTotal: number,
  ): Promise<CommissionResult> {
    let plan: DriverBillingPlan | null = null;
    if (driverId) plan = await this.findPlanForDriver(driverId);
    if (!plan) plan = await this.findActivePlan(tenantId);
    return this.applyCommission(plan, valorTotal);
  }

  /**
   * RN-065 (Etapa 6) — comissão da corrida NO FECHAMENTO, pela modalidade do
   * motorista, exigindo pagamento EM DIA para os 100%:
   *  • Diária (DAILY_FEE) e a parte fixa do Híbrido: diária PAGA para a data
   *    do início da viagem no fuso do tenant (mesma regra do despacho, DIA-02);
   *  • Assinatura (MONTHLY_SUBSCRIPTION): assinatura ATIVA, não vencida e sem
   *    parcela atrasada há mais de TOLERANCIA_INADIMPLENCIA_DIAS (MEN-04 baixa
   *    só por webhook/consulta — é esse status que vale aqui);
   *  • fora disso — e também sem plano nenhum — vale o percentual da franquia
   *    da Regra Operacional (Gestão Operacional › Repasses, cascata
   *    tenant→categoria→global, padrão 20%), recebido em `percentualSemPlanoEmDia`.
   * Substitui no fechamento o fallback fixo de 20% de applyCommission (que
   * segue só para estimativas — o valor da pré-autorização é recalculado aqui).
   */
  async calcularComissaoNoFechamento(args: {
    tenantId: string; driverId: string | null | undefined; valor: number; referencia: Date; percentualSemPlanoEmDia: number;
  }): Promise<CommissionResult & { emDia: boolean; motivo: 'PLANO' | 'SEM_PLANO' | 'DIARIA_NAO_PAGA' | 'ASSINATURA_EM_ATRASO' }> {
    let plan: DriverBillingPlan | null = null;
    if (args.driverId) plan = await this.findPlanForDriver(args.driverId);
    if (!plan) plan = await this.findActivePlan(args.tenantId);

    const pelaRegra = (motivo: 'SEM_PLANO' | 'DIARIA_NAO_PAGA' | 'ASSINATURA_EM_ATRASO') => {
      const pct = Math.min(Math.max(Number(args.percentualSemPlanoEmDia) || 0, 0), 100);
      const comissaoPlataforma = +(args.valor * (pct / 100)).toFixed(2);
      return {
        comissaoPlataforma, valorMotorista: +(args.valor - comissaoPlataforma).toFixed(2),
        billingType: 'DEFAULT' as const, rateApplied: pct, emDia: false, motivo,
      };
    };
    if (!plan) return pelaRegra('SEM_PLANO');

    if (plan.billingType === BillingType.DAILY_FEE || plan.billingType === BillingType.HYBRID) {
      if (!args.driverId || !(await this.diariaPagaNaData(args.tenantId, args.driverId, args.referencia))) return pelaRegra('DIARIA_NAO_PAGA');
    }
    if (plan.billingType === BillingType.MONTHLY_SUBSCRIPTION) {
      if (!args.driverId || !(await this.assinaturaEmDia(args.driverId, args.referencia))) return pelaRegra('ASSINATURA_EM_ATRASO');
    }
    return { ...this.applyCommission(plan, args.valor), emDia: true, motivo: 'PLANO' };
  }

  /** RN-065 — diária PAGA para a data de `referencia` no fuso do tenant (calculado no Postgres). */
  async diariaPagaNaData(tenantId: string, driverId: string, referencia: Date): Promise<boolean> {
    const linhas: unknown[] = await this.diariaRepo.manager.query(
      `SELECT 1 FROM driver_daily_payments
        WHERE tenant_id = $1 AND driver_id = $2 AND status = 'PAGA'
          AND reference_date = ($3::timestamptz AT TIME ZONE COALESCE(
                (SELECT timezone FROM tenant_locales WHERE tenant_id = $1 LIMIT 1), 'America/Sao_Paulo'))::date
        LIMIT 1`,
      [tenantId, driverId, referencia],
    );
    return Array.isArray(linhas) && linhas.length > 0;
  }

  /** RN-065 — assinatura ATIVA, não vencida em `referencia` e sem parcela atrasada além da tolerância. */
  async assinaturaEmDia(driverId: string, referencia: Date): Promise<boolean> {
    const sub = await this.subscriptionRepo.findOne({ where: { driverId, status: SubscriptionStatus.ATIVO } });
    if (!sub) return false;
    if (sub.expiresAt && new Date(sub.expiresAt).getTime() < referencia.getTime()) return false;
    if (!this.parcelaRepo) return true;
    const limite = new Date(referencia.getTime() - TOLERANCIA_INADIMPLENCIA_DIAS * 86_400_000).toISOString().slice(0, 10);
    const atrasada = await this.parcelaRepo.createQueryBuilder('p')
      .where('p.subscription_id = :id', { id: sub.id })
      .andWhere('p.status IN (:...st)', { st: [ParcelaStatus.PENDENTE, ParcelaStatus.ATRASADA] })
      .andWhere('p.vencimento < :limite', { limite })
      .getCount();
    return atrasada === 0;
  }

  // Gate de Correção (Achado 3, módulo Serviços Personalizados) — split
  // Motorista×Franquia HERDADO do modelo operacional, pra quando um serviço
  // personalizado está configurado com `herdarSplitPadrao` (tela
  // Distribuição Financeira). Mesma lógica que o frontend já simulava
  // client-side (`resolverModeloFranquia`/`splitHerdado` em
  // servicos-personalizados/pages/distribuicao-financeira) — agora espelhada
  // no backend pra valer no dinheiro real, não só no simulador da tela.
  // Regra de negócio absoluta: a Matriz nunca participa dessa receita — por
  // isso o retorno só tem motoristaPct/franquiaPct, nunca um terceiro campo.
  async resolveSplitHerdadoServico(
    tenantId: string,
    driverId?: string | null,
  ): Promise<{ motoristaPct: number; franquiaPct: number }> {
    let plan: DriverBillingPlan | null = null;
    if (driverId) plan = await this.findPlanForDriver(driverId);
    if (!plan) plan = await this.findActivePlan(tenantId);
    if (!plan) return { motoristaPct: 100, franquiaPct: 0 };

    if (plan.billingType === BillingType.DAILY_FEE || plan.billingType === BillingType.MONTHLY_SUBSCRIPTION) {
      return { motoristaPct: 100, franquiaPct: 0 };
    }
    // COMMISSION / HYBRID — mesmo percentual (e clamp) de applyCommission().
    const franquiaPct = BillingPlansService.percentualDoPlano(plan);
    return { motoristaPct: +(100 - franquiaPct).toFixed(4), franquiaPct: +franquiaPct.toFixed(4) };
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

  // Certificação de produção (achado real — múltiplos planos "active"): a
  // coluna tem `default: true` — criar um segundo/terceiro plano SEM
  // desativar os anteriores deixava mais de um "active" pro mesmo tenant.
  // findActivePlan() (ordem createdAt ASC) sempre resolvia pro mais antigo,
  // ignorando silenciosamente o plano mais novo — um operador que acabou de
  // configurar uma comissão diferente continuava sendo cobrado pela regra
  // velha sem perceber. Reproduzível de verdade pelo próprio wizard de
  // onboarding de franquia (master.service.ts) quando mais de um billingPlan
  // é enviado. Agora: criar um plano ATIVO desativa atomicamente os demais do
  // mesmo tenant (mesma transação) — mesma regra que activate() já aplicava
  // pra reativar um plano existente, agora também na criação. Índice único
  // parcial no banco (migration 1700000118000) é a última linha de defesa.
  async createPlan(dto: Partial<DriverBillingPlan> & { tenantId: string }): Promise<DriverBillingPlan> {
    const active = dto.active ?? true; // preserva o default histórico da coluna
    return this.planRepo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(DriverBillingPlan);
      if (active) {
        await repo.update({ tenantId: dto.tenantId }, { active: false });
      }
      return repo.save(repo.create({ ...dto, active }));
    });
  }

  /**
   * MEN-07 — o parcelamento da mensalidade é o que a franquia configurou no
   * plano (`paymentConfig`, gravado pelo wizard), validado no servidor:
   *  • COMMISSION/DAILY_FEE não têm mensalidade → nunca parcelam;
   *  • o meio tem de estar ligado em `paymentConfig.meios` (plano legado sem
   *    `meios` não valida o meio, mas também não parcela);
   *  • BOLETO até `boletoMaxParcelas`, CREDITO até `creditoMaxParcelas`
   *    (fallback `maxParcelas`); PIX e DEBITO só à vista.
   */
  static validarMeioEParcelas(plan: DriverBillingPlan, meio: MeioMensalidade | null, parcelas: number): void {
    if (!Number.isInteger(parcelas) || parcelas < 1) throw new BadRequestException('Número de parcelas inválido.');
    const temMensalidade = plan.billingType === BillingType.MONTHLY_SUBSCRIPTION || plan.billingType === BillingType.HYBRID;
    if (!temMensalidade) {
      if (parcelas > 1) throw new BadRequestException('Planos de comissão e de diária não têm mensalidade parcelável.');
      return;
    }
    const cfg = (plan.paymentConfig ?? {}) as {
      meios?: Partial<Record<'boleto' | 'pix' | 'credito' | 'debito', boolean>>;
      boletoMaxParcelas?: string | number; creditoMaxParcelas?: string | number; maxParcelas?: string | number;
    };
    const limite = (v: unknown): number => {
      const n = Number(v);
      return Number.isInteger(n) && n >= 1 ? n : 1;
    };
    if (!cfg.meios) {
      if (parcelas > 1) throw new BadRequestException('Este plano não tem parcelamento configurado pela franquia.');
      return;
    }
    if (!meio) throw new BadRequestException('Informe o meio de pagamento da mensalidade.');
    const chave = { BOLETO: 'boleto', PIX: 'pix', CREDITO: 'credito', DEBITO: 'debito' }[meio] as 'boleto' | 'pix' | 'credito' | 'debito';
    if (!cfg.meios[chave]) throw new BadRequestException(`O plano não aceita mensalidade por ${meio}.`);
    const max = meio === MeioMensalidade.BOLETO ? limite(cfg.boletoMaxParcelas)
      : meio === MeioMensalidade.CREDITO ? limite(cfg.creditoMaxParcelas ?? cfg.maxParcelas) : 1;
    if (parcelas > max) {
      throw new BadRequestException(max === 1
        ? `Mensalidade por ${meio} é só à vista neste plano.`
        : `Mensalidade por ${meio} em até ${max}x neste plano.`);
    }
  }

  async createSubscription(
    driverId: string,
    planId: string,
    requester: RequestingUser,
    expiresAt?: Date,
    paymentMethod: SubscriptionPaymentMethod = SubscriptionPaymentMethod.A_VISTA,
    installments = 1,
    meioInformado?: MeioMensalidade | null,
  ): Promise<DriverSubscription> {
    const motorista = await this.motoristaRepo.findOne({ where: { id: driverId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    assertTenantAccess(motorista.tenantId, requester);
    // Certificação de produção (achado real — RN-MON-007 isolamento total entre
    // tenants): nada validava que `planId` pertencesse ao MESMO tenant do
    // motorista — `DriverBillingPlan.tenantId` é sempre obrigatório (não existe
    // plano "de rede"), então um planId de outro tenant é sempre inválido. Sem
    // esta checagem, um TENANT_ADMIN/MANAGER (@Roles em POST
    // /billing-plans/subscriptions) conseguia, pra um motorista do próprio
    // tenant, assinar um plano de OUTRA franquia — findSubscriptionsByTenant()
    // então vazava nome/valor/tipo do plano estrangeiro em texto puro pra quem
    // listasse as assinaturas do próprio tenant.
    const plan = await this.planRepo.findOne({ where: { id: planId } });
    if (!plan) throw new NotFoundException('Plano de cobrança não encontrado');
    if (plan.tenantId !== motorista.tenantId) {
      throw new ForbiddenException('Plano de cobrança não pertence ao mesmo tenant do motorista');
    }
    // MEN-06 — meio separado do parcelamento. Chamador legado que só manda
    // `paymentMethod` CREDITO/DEBITO continua tendo o meio registrado.
    const meio = meioInformado
      ?? (paymentMethod === SubscriptionPaymentMethod.CREDITO ? MeioMensalidade.CREDITO
        : paymentMethod === SubscriptionPaymentMethod.DEBITO ? MeioMensalidade.DEBITO : null);
    const parcelas = meioInformado != null || paymentMethod === SubscriptionPaymentMethod.PARCELADO ? installments : 1;
    BillingPlansService.validarMeioEParcelas(plan, meio, parcelas);
    const sub = this.subscriptionRepo.create({
      driverId,
      planId,
      startedAt: new Date(),
      expiresAt: expiresAt ?? null,
      status: SubscriptionStatus.ATIVO,
      meio,
      installments: parcelas,
      paymentMethod: paymentMethodLegado(meio, parcelas),
    });
    const salva = await this.subscriptionRepo.save(sub);
    // MEN-08 — parcelas do 1º ciclo; a cobrança de cada uma (boleto/Pix pelo
    // roteador) é gerada pelo CobrancasMotoristaService.
    await this.criarParcelasDoCiclo(salva, plan, motorista.tenantId, 1, salva.startedAt ?? new Date());
    return salva;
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
      // RN-065 — o valor da diária é o do plano do MOTORISTA (a modalidade que
      // ele escolheu, a mesma que rege a comissão); o plano principal da
      // franquia só na falta dele. Antes usava sempre o plano principal.
      const plano = (await this.findPlanForDriver(driverId)) ?? (await this.findActivePlan(motorista.tenantId));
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

    // MEN-08 / RN-080 — parcela vencida e não paga vira ATRASADA; vencida há
    // mais de TOLERANCIA_INADIMPLENCIA_DIAS põe a assinatura em INADIMPLENTE.
    // A volta para ATIVO acontece na baixa da última parcela em atraso
    // (CobrancasMotoristaService, só por webhook assinado/consulta — MEN-04).
    if (!this.parcelaRepo) return;
    const atraso = this.parcelaRepo.createQueryBuilder()
      .update(DriverSubscriptionInstallment)
      .set({ status: ParcelaStatus.ATRASADA })
      .where('status = :pendente', { pendente: ParcelaStatus.PENDENTE })
      .andWhere('vencimento < CURRENT_DATE');
    if (tenantId) atraso.andWhere('tenant_id = :tenantId', { tenantId });
    await atraso.execute();

    const inad = this.subscriptionRepo.createQueryBuilder()
      .update(DriverSubscription)
      .set({ status: SubscriptionStatus.INADIMPLENTE })
      .where('status = :ativo', { ativo: SubscriptionStatus.ATIVO })
      .andWhere(`id IN (SELECT subscription_id FROM driver_subscription_installments
                         WHERE status = :atrasada AND vencimento < CURRENT_DATE - CAST(:tolerancia AS int)
                         ${tenantId ? 'AND tenant_id = :tenantId' : ''})`,
      { atrasada: ParcelaStatus.ATRASADA, tolerancia: TOLERANCIA_INADIMPLENCIA_DIAS, ...(tenantId ? { tenantId } : {}) });
    await inad.execute();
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
    const inicioCiclo = sub.expiresAt && sub.expiresAt.getTime() > Date.now() ? new Date(sub.expiresAt) : new Date();
    sub.status = SubscriptionStatus.ATIVO;
    sub.expiresAt = proximaData;
    const salva = await this.subscriptionRepo.save(sub);
    // MEN-08 — parcelas do novo ciclo (ciclo seguinte ao último gerado).
    if (this.parcelaRepo && motorista) {
      const plan = await this.planRepo.findOne({ where: { id: sub.planId, tenantId: motorista.tenantId } });
      const ultimo = await this.parcelaRepo.findOne({ where: { subscriptionId: sub.id }, order: { ciclo: 'DESC' } });
      if (plan) await this.criarParcelasDoCiclo(salva, plan, motorista.tenantId, (ultimo?.ciclo ?? 0) + 1, inicioCiclo);
    }
    return salva;
  }

  async cancelarAssinatura(id: string, requester: RequestingUser): Promise<DriverSubscription> {
    const sub = await this.subscriptionRepo.findOne({ where: { id } });
    if (!sub) throw new NotFoundException('Assinatura não encontrada');
    const motorista = await this.motoristaRepo.findOne({ where: { id: sub.driverId } });
    assertTenantAccess(motorista?.tenantId, requester);
    sub.status = SubscriptionStatus.CANCELADO;
    const salva = await this.subscriptionRepo.save(sub);
    // MEN-08 — parcelas em aberto deixam de ser cobradas (a cobrança viva no
    // gateway é cancelada pelo CobrancasMotoristaService ao ver CANCELADA).
    if (this.parcelaRepo) {
      await this.parcelaRepo.update(
        { subscriptionId: sub.id, status: In([ParcelaStatus.PENDENTE, ParcelaStatus.ATRASADA]) },
        { status: ParcelaStatus.CANCELADA },
      );
    }
    return salva;
  }
}
