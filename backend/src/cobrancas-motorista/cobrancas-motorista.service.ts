import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { DriverSubscriptionInstallment, ParcelaStatus } from '../billing-plans/entities/driver-subscription-installment.entity';
import { DriverSubscription, MeioMensalidade, SubscriptionStatus } from '../billing-plans/entities/driver-subscription.entity';
import { DriverBillingPlan, BillingType } from '../billing-plans/entities/driver-billing-plan.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { PaymentsService, EfeitoPagamento } from '../payments/payments.service';
import { Payment, PaymentMethod, PaymentStatus, ReferenciaPagamento } from '../payments/entities/payment.entity';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { ContextoNegocio, MetodoPagamento } from '../payment-providers/entities/payment-routing-rule.entity';
import { BillingPlansService, TOLERANCIA_INADIMPLENCIA_DIAS } from '../billing-plans/billing-plans.service';
import { DriverDailyPayment, DiariaStatus } from '../billing-plans/entities/driver-daily-payment.entity';
import { DiariaElegibilidadeService } from '../billing-plans/diaria-elegibilidade.service';
import { EventsGateway } from '../events/events.gateway';
import { Role } from '../roles/roles.enum';

// Nova tentativa de gerar a cobrança de uma parcela depois de um erro de
// configuração (ex.: franquia ainda sem regra MENSALIDADE/BOLETO).
const RETENTATIVA_MS = 60 * 60_000;

/** Parcela como o app do motorista e o painel a enxergam (MEN-05/MEN-10). */
export interface ParcelaVisao {
  id: string;
  ciclo: number;
  numero: number;
  totalParcelas: number;
  meio: MeioMensalidade;
  valor: number;
  custoBoleto: number;
  valorTotal: number;
  vencimento: string;
  status: ParcelaStatus;
  paidAt: Date | null;
  boletoUrl: string | null;
  boletoLinhaDigitavel: string | null;
  pixPayload: string | null;
  pixQrCode: string | null;
  /** Por que a cobrança ainda não foi gerada (ex.: nenhum gateway configurado). */
  pendencia: string | null;
}

/** Diária de hoje como o app do motorista a vê (DIA-01). */
export interface DiariaVisao {
  referenceDate: string;
  /** A modalidade do motorista cobra diária (DAILY_FEE/HYBRID — mesma regra do DIA-02). */
  exigeDiaria: boolean;
  valor: number | null;
  status: DiariaStatus | null;
  pagamentoStatus: PaymentStatus | null;
  liberacaoAutomatica: boolean;
  pixPayload: string | null;
  pixQrCode: string | null;
  pixExpiraEm: Date | null;
}

export function liberacaoAutomatica(plan: Pick<DriverBillingPlan, 'paymentConfig'> | null | undefined): boolean {
  return (plan?.paymentConfig as { liberacaoAutomatica?: boolean } | null)?.liberacaoAutomatica === true;
}

// ─────────────────────────────────────────────────────────────────────────────
//  Cobranças do motorista pelo Motor de Roteamento (Etapa 2):
//   • MEN-03 / MEN-08 — a cobrança de cada parcela da mensalidade (boleto ou
//     Pix, contexto MENSALIDADE) é gerada pelo roteador com o valor calculado
//     no servidor: parcela do plano + custo do boleto do gateway quando o plano
//     repassa (`paymentConfig.boletoRepasseCustos`, valor cadastrado no painel);
//   • MEN-04 — baixa só pelo efeito do webhook assinado ou da consulta ao
//     gateway (PaymentsService.aplicarSituacaoGateway → aplicarEfeitos).
//  Cartão de crédito/débito do motorista: sem cadastro de cartão do motorista
//  no app ainda — a parcela existe (visível), a cobrança fica ⏸ (pendência).
// ─────────────────────────────────────────────────────────────────────────────
@Injectable()
export class CobrancasMotoristaService {
  private readonly logger = new Logger(CobrancasMotoristaService.name);

  constructor(
    @InjectRepository(DriverSubscriptionInstallment) private readonly parcelaRepo: Repository<DriverSubscriptionInstallment>,
    @InjectRepository(DriverSubscription) private readonly subRepo: Repository<DriverSubscription>,
    @InjectRepository(DriverBillingPlan) private readonly planRepo: Repository<DriverBillingPlan>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    private readonly paymentsService: PaymentsService,
    private readonly router: PaymentRouterService,
    @InjectRepository(DriverDailyPayment) private readonly diariaRepo: Repository<DriverDailyPayment>,
    private readonly billingPlans: BillingPlansService,
    private readonly elegibilidade: DiariaElegibilidadeService,
    private readonly events: EventsGateway,
  ) {}

  /** Motorista do usuário do JWT (sempre pelo `sub`, nunca por id vindo do cliente). */
  async motoristaDoUsuario(userId: string): Promise<Motorista> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Perfil de motorista não encontrado');
    return motorista;
  }

  // ─── DIA-01 — diária por Pix com liberação automática ──────────────────
  /** Plano que rege a diária do motorista (o dele; senão o principal da franquia — mesma regra do DIA-02). */
  private async planoDaDiaria(motorista: Motorista): Promise<DriverBillingPlan | null> {
    return (await this.billingPlans.findPlanForDriver(motorista.id)) ?? (await this.billingPlans.findActivePlan(motorista.tenantId));
  }

  /** Diária de hoje (fuso do tenant) como o app a vê. */
  async diariaDeHoje(userId: string): Promise<DiariaVisao> {
    const motorista = await this.motoristaDoUsuario(userId);
    const plan = await this.planoDaDiaria(motorista);
    const referenceDate = await this.elegibilidade.hoje(motorista.tenantId);
    const exige = plan?.billingType === BillingType.DAILY_FEE || plan?.billingType === BillingType.HYBRID;
    const diaria = await this.diariaRepo.findOne({ where: { driverId: motorista.id, tenantId: motorista.tenantId, referenceDate } });
    const payment = diaria ? (await this.paymentsService.findPorReferencia(ReferenciaPagamento.DIARIA, [diaria.id]))[0] ?? null : null;
    return this.visaoDiaria(referenceDate, exige, plan, diaria, payment);
  }

  /**
   * DIA-01 — gera (ou devolve a viva) a cobrança Pix da diária de HOJE pelo
   * roteador (MENSALIDADE/PIX). Valor = `plan.value` do servidor; uma diária
   * por motorista por dia (UNIQUE driver_id+reference_date).
   */
  async gerarPixDiaria(userId: string): Promise<DiariaVisao> {
    const motorista = await this.motoristaDoUsuario(userId);
    const plan = await this.planoDaDiaria(motorista);
    if (!plan || (plan.billingType !== BillingType.DAILY_FEE && plan.billingType !== BillingType.HYBRID)) {
      throw new BadRequestException('A sua modalidade não cobra diária.');
    }
    const valor = Number(plan.value);
    if (!(valor > 0)) throw new BadRequestException('A franquia ainda não definiu o valor da diária.');
    const referenceDate = await this.elegibilidade.hoje(motorista.tenantId);
    const onde = { driverId: motorista.id, tenantId: motorista.tenantId, referenceDate };
    let diaria = await this.diariaRepo.findOne({ where: onde });
    if (!diaria) {
      try {
        diaria = await this.diariaRepo.save(this.diariaRepo.create({ ...onde, value: valor, status: DiariaStatus.PENDENTE, paidAt: null }));
      } catch (err: any) {
        if (err?.code !== '23505') throw err;
        diaria = (await this.diariaRepo.findOne({ where: onde }))!;
      }
    }
    if (diaria.status === DiariaStatus.PAGA) return this.diariaDeHoje(userId);
    const payment = await this.paymentsService.cobrarMotorista({
      referenciaTipo: ReferenciaPagamento.DIARIA, referenciaId: diaria.id, tenantId: motorista.tenantId, driverId: motorista.id,
      valor: Number(diaria.value), metodo: PaymentMethod.PIX, vencimento: new Date(),
      descricao: `Diária ${referenceDate}`,
      cliente: { name: motorista.name, document: motorista.cpf ?? undefined, email: motorista.email ?? undefined },
    });
    return this.visaoDiaria(referenceDate, true, plan, diaria, payment);
  }

  private visaoDiaria(
    referenceDate: string, exige: boolean, plan: DriverBillingPlan | null, diaria: DriverDailyPayment | null, payment: Payment | null,
  ): DiariaVisao {
    const viva = !!payment && payment.status === PaymentStatus.PENDENTE;
    return {
      referenceDate,
      exigeDiaria: exige,
      valor: diaria ? Number(diaria.value) : exige && plan ? Number(plan.value) : null,
      status: diaria?.status ?? null,
      pagamentoStatus: payment?.status ?? null,
      liberacaoAutomatica: liberacaoAutomatica(plan),
      pixPayload: viva ? payment!.pixPayload ?? null : null,
      pixQrCode: viva ? payment!.pixQrCode ?? null : null,
      pixExpiraEm: viva ? payment!.pixExpiraEm ?? null : null,
    };
  }

  /**
   * DIA-01 — Pix da diária confirmado pelo gateway (webhook assinado ou
   * consulta). Com `liberacaoAutomatica=true` a diária vira PAGA na hora (o
   * DIA-02 libera o motorista) e o app recebe o evento WS, sem ação humana;
   * com `false` fica aguardando a aprovação manual no painel (o pagamento já
   * aparece APROVADO para a franquia conferir).
   */
  private async aplicarEfeitoDiaria(ef: EfeitoPagamento): Promise<void> {
    if (ef.status !== PaymentStatus.APROVADO) return;
    const diaria = await this.diariaRepo.findOne({ where: { id: ef.referenciaId! } });
    if (!diaria) return;
    const motorista = await this.motoristaRepo.findOne({ where: { id: diaria.driverId, tenantId: diaria.tenantId } });
    if (!motorista) return;
    const automatica = liberacaoAutomatica(await this.planoDaDiaria(motorista));
    let liberado = false;
    if (automatica) {
      const claim = await this.diariaRepo.update(
        { id: diaria.id, status: In([DiariaStatus.PENDENTE, DiariaStatus.ATRASADA]) },
        { status: DiariaStatus.PAGA, paidAt: new Date() },
      );
      if (!claim.affected) return; // reentrega: já liberado antes
      liberado = true;
    }
    if (motorista.userId) {
      this.events.notifyUser(motorista.userId, 'driver.diaria.confirmada', {
        diariaId: diaria.id, referenceDate: diaria.referenceDate, liberado,
        mensagem: liberado
          ? 'Diária confirmada, você está liberado para receber corridas.'
          : 'Pix da diária recebido. A franquia vai liberar você em instantes.',
      });
    }
  }

  /**
   * MEN-08 — gera (ou devolve a viva) a cobrança da parcela. Idempotente: a
   * referência (MENSALIDADE, parcela.id) é UNIQUE em `payments`.
   */
  async gerarCobrancaParcela(parcelaId: string): Promise<DriverSubscriptionInstallment> {
    const parcela = await this.parcelaRepo.findOne({ where: { id: parcelaId } });
    if (!parcela) throw new NotFoundException('Parcela não encontrada');
    if (![ParcelaStatus.PENDENTE, ParcelaStatus.ATRASADA].includes(parcela.status)) return parcela;
    if (parcela.meio !== MeioMensalidade.BOLETO && parcela.meio !== MeioMensalidade.PIX) {
      throw new BadRequestException('Mensalidade no cartão ainda não é cobrada pelo app — fale com a sua franquia.');
    }
    const sub = await this.subRepo.findOne({ where: { id: parcela.subscriptionId } });
    const plan = sub ? await this.planRepo.findOne({ where: { id: sub.planId, tenantId: parcela.tenantId } }) : null;
    const motorista = await this.motoristaRepo.findOne({ where: { id: parcela.driverId, tenantId: parcela.tenantId } });
    if (!sub || !plan || !motorista) throw new NotFoundException('Assinatura da parcela não encontrada');

    const metodo = parcela.meio === MeioMensalidade.BOLETO ? PaymentMethod.BOLETO : PaymentMethod.PIX;
    try {
      const custo = metodo === PaymentMethod.BOLETO ? await this.custoBoletoRepassado(parcela.tenantId, plan) : 0;
      const valorTotal = Number((Number(parcela.valor) + custo).toFixed(2));
      const payment = await this.paymentsService.cobrarMotorista({
        referenciaTipo: ReferenciaPagamento.MENSALIDADE, referenciaId: parcela.id,
        tenantId: parcela.tenantId, driverId: parcela.driverId, valor: valorTotal, metodo,
        vencimento: new Date(`${parcela.vencimento}T12:00:00Z`),
        descricao: `Mensalidade ${plan.name} — parcela ${parcela.numero}/${parcela.totalParcelas}`,
        cliente: { name: motorista.name, document: motorista.cpf ?? undefined, email: motorista.email ?? undefined },
      });
      await this.parcelaRepo.update(parcela.id, { paymentId: payment.id, custoBoleto: custo, ultimoErro: null, proximaTentativaEm: null });
    } catch (err) {
      await this.parcelaRepo.update(parcela.id, {
        ultimoErro: String((err as Error).message).slice(0, 500),
        proximaTentativaEm: new Date(Date.now() + RETENTATIVA_MS),
      });
      throw err;
    }
    return (await this.parcelaRepo.findOne({ where: { id: parcela.id } }))!;
  }

  /**
   * MEN-08 — custo do boleto somado à parcela só quando o plano repassa, e
   * sempre o valor do servidor: `custo_boleto` do 1º gateway da cadeia
   * MENSALIDADE/BOLETO (cadastrado no painel).
   */
  async custoBoletoRepassado(tenantId: string, plan: DriverBillingPlan): Promise<number> {
    const repassa = (plan.paymentConfig as { boletoRepasseCustos?: boolean } | null)?.boletoRepasseCustos === true;
    if (!repassa) return 0;
    const cadeia = await this.router.resolverCadeiaObrigatoria(tenantId, ContextoNegocio.MENSALIDADE, MetodoPagamento.BOLETO, 'boleto');
    const custo = Number(cadeia[0]?.tenantPaymentProvider.custoBoleto ?? 0);
    return Number.isFinite(custo) && custo > 0 ? Number(custo.toFixed(2)) : 0;
  }

  /** Worker: gera a cobrança das parcelas em aberto que ainda não têm (lote). */
  async gerarCobrancasPendentes(lote = 20): Promise<number> {
    const agora = new Date();
    const parcelas = await this.parcelaRepo.find({
      where: [
        { status: In([ParcelaStatus.PENDENTE, ParcelaStatus.ATRASADA]), paymentId: IsNull(), meio: In([MeioMensalidade.BOLETO, MeioMensalidade.PIX]), proximaTentativaEm: IsNull() },
        { status: In([ParcelaStatus.PENDENTE, ParcelaStatus.ATRASADA]), paymentId: IsNull(), meio: In([MeioMensalidade.BOLETO, MeioMensalidade.PIX]), proximaTentativaEm: LessThanOrEqual(agora) },
      ],
      order: { vencimento: 'ASC' },
      take: lote,
    });
    let n = 0;
    for (const p of parcelas) {
      try {
        await this.gerarCobrancaParcela(p.id);
        n++;
      } catch (err) {
        this.logger.warn(`Cobrança da parcela ${p.id} (motorista ${p.driverId}) não gerada: ${(err as Error).message}`);
      }
    }
    return n;
  }

  // ─── MEN-11 — "Meu Plano e Pagamentos": modalidade do motorista ─────────
  /**
   * Modalidades que a franquia configurou (as linhas de `driver_billing_plans`
   * do tenant — o wizard só cria as modalidades ativadas, mesma fonte do
   * autocadastro) + a atual + a assinatura vigente. Valores, meios e parcelas
   * vêm do servidor, nunca do build do app.
   */
  async meuPlano(userId: string) {
    const motorista = await this.motoristaDoUsuario(userId);
    const planos = await this.planRepo.find({ where: { tenantId: motorista.tenantId }, order: { createdAt: 'ASC' } });
    const atual = await this.planoDaDiaria(motorista);
    const assinatura = await this.subRepo.findOne({
      where: { driverId: motorista.id, status: In([SubscriptionStatus.ATIVO, SubscriptionStatus.INADIMPLENTE]) },
      order: { startedAt: 'DESC' },
    });
    return {
      planoAtualId: atual?.id ?? null,
      modalidades: planos.map((p) => ({
        id: p.id, nome: p.name, billingType: p.billingType, valor: Number(p.value),
        percentual: p.billingType === BillingType.HYBRID && p.secondaryValue != null ? Number(p.secondaryValue)
          : p.billingType === BillingType.COMMISSION ? Number(p.value) : null,
        meios: CobrancasMotoristaService.meiosDoPlano(p),
        liberacaoAutomatica: liberacaoAutomatica(p),
      })),
      assinatura: assinatura
        ? { id: assinatura.id, planId: assinatura.planId, meio: assinatura.meio, parcelas: assinatura.installments, status: assinatura.status, expiresAt: assinatura.expiresAt }
        : null,
    };
  }

  /** Meios × parcelas máximas da mensalidade configurados pela franquia (só MONTHLY/HYBRID). */
  static meiosDoPlano(p: DriverBillingPlan): { meio: MeioMensalidade; maxParcelas: number }[] {
    if (!CobrancasMotoristaService.planoTemMensalidade(p)) return [];
    const cfg = (p.paymentConfig ?? {}) as {
      meios?: Partial<Record<'boleto' | 'pix' | 'credito' | 'debito', boolean>>;
      boletoMaxParcelas?: unknown; creditoMaxParcelas?: unknown; maxParcelas?: unknown;
    };
    if (!cfg.meios) return [];
    const n = (v: unknown) => { const x = Number(v); return Number.isInteger(x) && x >= 1 ? x : 1; };
    const out: { meio: MeioMensalidade; maxParcelas: number }[] = [];
    if (cfg.meios.boleto) out.push({ meio: MeioMensalidade.BOLETO, maxParcelas: n(cfg.boletoMaxParcelas) });
    if (cfg.meios.pix) out.push({ meio: MeioMensalidade.PIX, maxParcelas: 1 });
    if (cfg.meios.credito) out.push({ meio: MeioMensalidade.CREDITO, maxParcelas: n(cfg.creditoMaxParcelas ?? cfg.maxParcelas) });
    if (cfg.meios.debito) out.push({ meio: MeioMensalidade.DEBITO, maxParcelas: 1 });
    return out;
  }

  /**
   * MEN-11 (a) — o motorista troca a própria modalidade. Plano tem de ser da
   * franquia dele; com mensalidade, meio e parcelas são validados contra o
   * plano (MEN-07) e a assinatura anterior em aberto é encerrada.
   */
  async trocarModalidade(userId: string, planId: string, meio?: MeioMensalidade, parcelas?: number) {
    const motorista = await this.motoristaDoUsuario(userId);
    const plan = await this.planRepo.findOne({ where: { id: planId, tenantId: motorista.tenantId } });
    if (!plan) throw new NotFoundException('Modalidade não encontrada nesta cidade');
    const requester = { sub: userId, role: Role.DRIVER, tenantId: motorista.tenantId };
    if (CobrancasMotoristaService.planoTemMensalidade(plan)) {
      BillingPlansService.validarMeioEParcelas(plan, meio ?? null, parcelas ?? 1);
    }
    await this.motoristaRepo.update({ id: motorista.id, tenantId: motorista.tenantId }, { billingPlanId: plan.id });
    const abertas = await this.subRepo.find({ where: { driverId: motorista.id, status: In([SubscriptionStatus.ATIVO, SubscriptionStatus.INADIMPLENTE]) } });
    for (const a of abertas) {
      if (a.planId !== plan.id || CobrancasMotoristaService.planoTemMensalidade(plan)) await this.billingPlans.cancelarAssinatura(a.id, requester);
    }
    if (CobrancasMotoristaService.planoTemMensalidade(plan)) {
      await this.billingPlans.createSubscription(motorista.id, plan.id, requester, undefined, undefined, parcelas ?? 1, meio ?? null);
    }
    return this.meuPlano(userId);
  }

  /** MEN-05/MEN-10 — o próprio motorista gera (ou reabre) a cobrança de UMA parcela dele. */
  async gerarCobrancaParcelaDoMotorista(userId: string, parcelaId: string): Promise<ParcelaVisao> {
    const motorista = await this.motoristaDoUsuario(userId);
    const parcela = await this.parcelaRepo.findOne({ where: { id: parcelaId, driverId: motorista.id, tenantId: motorista.tenantId } });
    if (!parcela) throw new NotFoundException('Parcela não encontrada');
    await this.gerarCobrancaParcela(parcela.id);
    const visao = await this.parcelasDoMotorista(motorista.id, motorista.tenantId);
    return visao.find((v) => v.id === parcela.id)!;
  }

  /** Visão das parcelas de um motorista, com os dados da cobrança (boleto/Pix). */
  async parcelasDoMotorista(driverId: string, tenantId: string): Promise<ParcelaVisao[]> {
    const parcelas = await this.parcelaRepo.find({ where: { driverId, tenantId }, order: { ciclo: 'DESC', numero: 'ASC' }, take: 48 });
    const pagamentos = await this.paymentsService.findPorReferencia(ReferenciaPagamento.MENSALIDADE, parcelas.map((p) => p.id));
    const porParcela = new Map<string, Payment>(pagamentos.map((p) => [p.referenciaId as string, p]));
    return parcelas.map((p) => {
      const pg = porParcela.get(p.id);
      const viva = pg && [PaymentStatus.PENDENTE, PaymentStatus.APROVADO].includes(pg.status);
      return {
        id: p.id, ciclo: p.ciclo, numero: p.numero, totalParcelas: p.totalParcelas, meio: p.meio,
        valor: Number(p.valor), custoBoleto: Number(p.custoBoleto ?? 0),
        valorTotal: Number((Number(p.valor) + Number(p.custoBoleto ?? 0)).toFixed(2)),
        vencimento: p.vencimento, status: p.status, paidAt: p.paidAt,
        boletoUrl: viva ? pg.boletoUrl ?? null : null,
        boletoLinhaDigitavel: viva ? pg.boletoLinhaDigitavel ?? null : null,
        pixPayload: viva ? pg.pixPayload ?? null : null,
        pixQrCode: viva ? pg.pixQrCode ?? null : null,
        pendencia: viva ? null : p.ultimoErro,
      };
    });
  }

  /**
   * MEN-04 — efeitos vindos do webhook assinado, da consulta ao gateway ou do
   * worker de pendências (só referência MENSALIDADE aqui). A parcela só vira
   * PAGA quando o gateway confirma; a assinatura INADIMPLENTE volta a ATIVO
   * quando não sobra parcela em atraso além da tolerância (RN-080).
   */
  async aplicarEfeitos(efeitos: EfeitoPagamento[]): Promise<void> {
    for (const ef of efeitos) {
      if (!ef.referenciaId) continue;
      if (ef.referenciaTipo !== ReferenciaPagamento.MENSALIDADE && ef.referenciaTipo !== ReferenciaPagamento.DIARIA) continue;
      try {
        if (ef.referenciaTipo === ReferenciaPagamento.DIARIA) await this.aplicarEfeitoDiaria(ef);
        else await this.aplicarEfeitoParcela(ef);
      } catch (err) {
        this.logger.warn(`Efeito ${ef.status} na parcela ${ef.referenciaId} falhou: ${(err as Error).message}`);
      }
    }
  }

  private async aplicarEfeitoParcela(ef: EfeitoPagamento): Promise<void> {
    const parcela = await this.parcelaRepo.findOne({ where: { id: ef.referenciaId! } });
    if (!parcela) return;
    switch (ef.status) {
      case PaymentStatus.APROVADO: {
        const claim = await this.parcelaRepo.update(
          { id: parcela.id, status: In([ParcelaStatus.PENDENTE, ParcelaStatus.ATRASADA]) },
          { status: ParcelaStatus.PAGA, paidAt: new Date(), paymentId: ef.paymentId },
        );
        if (claim.affected) await this.reativarSeQuitada(parcela.subscriptionId);
        break;
      }
      case PaymentStatus.ESTORNADO:
        // Estorno/chargeback de uma parcela paga: volta a dever.
        await this.parcelaRepo.update(
          { id: parcela.id, status: ParcelaStatus.PAGA },
          { status: ParcelaStatus.PENDENTE, paidAt: null },
        );
        break;
      case PaymentStatus.CANCELADO:
      case PaymentStatus.EXPIRADO:
        // Boleto/Pix cancelado ou vencido no gateway: a parcela continua devida
        // e uma nova cobrança é gerada (worker ou o motorista no app).
        await this.parcelaRepo.update(
          { id: parcela.id, status: In([ParcelaStatus.PENDENTE, ParcelaStatus.ATRASADA]), paymentId: ef.paymentId },
          { paymentId: null },
        );
        break;
      default:
        break;
    }
  }

  private async reativarSeQuitada(subscriptionId: string): Promise<void> {
    const limite = new Date(Date.now() - TOLERANCIA_INADIMPLENCIA_DIAS * 86_400_000).toISOString().slice(0, 10);
    const emAtraso = await this.parcelaRepo.count({
      where: { subscriptionId, status: ParcelaStatus.ATRASADA, vencimento: LessThanOrEqual(limite) },
    });
    if (emAtraso > 0) return;
    await this.subRepo.update({ id: subscriptionId, status: SubscriptionStatus.INADIMPLENTE }, { status: SubscriptionStatus.ATIVO });
  }

  /** Mensalidade existe neste tipo de plano? */
  static planoTemMensalidade(plan: Pick<DriverBillingPlan, 'billingType'> | null | undefined): boolean {
    return plan?.billingType === BillingType.MONTHLY_SUBSCRIPTION || plan?.billingType === BillingType.HYBRID;
  }
}
