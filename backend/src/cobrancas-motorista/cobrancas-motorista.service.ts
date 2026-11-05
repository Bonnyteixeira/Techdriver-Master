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
import { TOLERANCIA_INADIMPLENCIA_DIAS } from '../billing-plans/billing-plans.service';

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
  ) {}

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
      if (ef.referenciaTipo !== ReferenciaPagamento.MENSALIDADE || !ef.referenciaId) continue;
      try {
        await this.aplicarEfeitoParcela(ef);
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
