import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThanOrEqual, Not, Repository } from 'typeorm';
import { Payment, PaymentMethod, PaymentStatus, ReferenciaPagamento } from './entities/payment.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PassengerCardToken } from '../security/entities/passenger-card-token.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';
import { ContextoNegocio, MetodoPagamento } from '../payment-providers/entities/payment-routing-rule.entity';
import {
  CreateChargeParams, GatewayConfiguracaoError, PagamentoIncertoError, PagamentoRecusadoError, SituacaoGateway,
} from '../payment-providers/interfaces/payment-provider.interface';
import { CobrancaGatewayService, erroDeGatewayParaHttp } from '../payment-providers/cobranca-gateway.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { WalletsService } from '../wallets/wallets.service';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { deterministicUuid } from '../common/utils/deterministic-uuid.util';
import { MfaService } from '../auth/mfa.service';
import { assertMfaStepUp } from '../common/utils/mfa-step-up.util';
import { MetricsService } from '../observability/metrics.service';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

/** Resultado da cobrança da corrida no create (P0-04 / RN-047). */
export type SituacaoCobrancaCorrida = 'GARANTIDO' | 'RECUSADO' | 'PENDENTE';

export interface ResultadoCobrancaCorrida {
  payment: Payment;
  situacao: SituacaoCobrancaCorrida;
  motivo?: string;
}

/**
 * Efeito de uma mudança de status de pagamento que o domínio dono da
 * referência (corrida, mensalidade, diária) precisa aplicar — devolvido pelos
 * webhooks e pelo worker de pendências, nunca aplicado aqui (PaymentsModule
 * não importa Corridas/BillingPlans para não criar ciclo).
 */
export interface EfeitoPagamento {
  paymentId: string;
  referenciaTipo: ReferenciaPagamento;
  referenciaId: string | null;
  rideId: string | null;
  tenantId: string;
  passengerId: string | null;
  driverId: string | null;
  status: PaymentStatus;
  anterior: PaymentStatus;
  valor: number;
}

// P0-05 / RN-052 — retry do estorno com recuo exponencial (1, 2, 4… min, teto
// 60 min). Passado o limite, continua ESTORNO_PENDENTE (nunca ESTORNADO falso)
// e fica para ação humana na tela "Falhas e Pendências".
export const ESTORNO_MAX_TENTATIVAS = 8;
// RN-047 — resultado incerto: primeira consulta ao gateway depois de 1 min.
const CONCILIAR_APOS_MS = 60_000;
// P0-11 / RN-048 — menor cobrança que os gateways aceitam (Stripe BRL: R$ 0,50).
// Complemento abaixo disso é a tolerância: não é cobrado (DISPENSADO, auditado).
export const VALOR_MINIMO_COMPLEMENTO = 0.5;
export const AJUSTE_MAX_TENTATIVAS = 6;

const TERMINAIS = new Set<PaymentStatus>([
  PaymentStatus.ESTORNADO, PaymentStatus.CANCELADO, PaymentStatus.RECUSADO, PaymentStatus.EXPIRADO,
]);

/**
 * Transição permitida de status vinda do gateway (webhook/consulta). Gateways
 * reentregam fora de ordem: estado terminal nunca regride; APROVADO só vai a
 * estorno; AUTORIZADO só a captura/cancelamento. EXPIRADO aceita APROVADO
 * (Pix pago depois do prazo — o dinheiro entrou, a pendência é quitada).
 */
export function transicaoGatewayValida(atual: PaymentStatus, novo: PaymentStatus): boolean {
  if (atual === novo) return false;
  if (atual === PaymentStatus.EXPIRADO) return novo === PaymentStatus.APROVADO;
  if (TERMINAIS.has(atual)) return false;
  if (atual === PaymentStatus.APROVADO || atual === PaymentStatus.ESTORNADO_PARCIAL) {
    return [PaymentStatus.ESTORNADO, PaymentStatus.ESTORNADO_PARCIAL].includes(novo);
  }
  if (atual === PaymentStatus.ESTORNO_PENDENTE) return [PaymentStatus.ESTORNADO, PaymentStatus.CANCELADO].includes(novo);
  if (atual === PaymentStatus.AUTORIZADO) return [PaymentStatus.APROVADO, PaymentStatus.CANCELADO].includes(novo);
  return true;
}

export const STATUS_POR_SITUACAO: Partial<Record<SituacaoGateway, PaymentStatus>> = {
  APROVADO: PaymentStatus.APROVADO,
  AUTORIZADO: PaymentStatus.AUTORIZADO,
  RECUSADO: PaymentStatus.RECUSADO,
  ESTORNADO: PaymentStatus.ESTORNADO,
  ESTORNADO_PARCIAL: PaymentStatus.ESTORNADO_PARCIAL,
  CANCELADO: PaymentStatus.CANCELADO,
  PENDENTE: PaymentStatus.PENDENTE,
};

const METODO_GATEWAY: Partial<Record<PaymentMethod, MetodoPagamento>> = {
  [PaymentMethod.PIX]: MetodoPagamento.PIX,
  [PaymentMethod.BOLETO]: MetodoPagamento.BOLETO,
  [PaymentMethod.CARTAO_CREDITO]: MetodoPagamento.CARTAO_CREDITO,
  [PaymentMethod.CARTAO_DEBITO]: MetodoPagamento.CARTAO_DEBITO,
};

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly repo: Repository<Payment>,
    @InjectRepository(PassengerCardToken)
    private readonly cardTokenRepo: Repository<PassengerCardToken>,
    @InjectRepository(Corrida)
    private readonly corridasRepo: Repository<Corrida>,
    private readonly auditLogsService: AuditLogsService,
    private readonly billingPlansService: BillingPlansService,
    private readonly siemService: SiemService,
    private readonly cobranca: CobrancaGatewayService,
    private readonly passageirosService: PassageirosService,
    private readonly walletsService: WalletsService,
    private readonly mfaService: MfaService,
    private readonly metricsService: MetricsService,
  ) {}

  // ─── Financial Settlement Engine — DESATIVADO ───────────────────────────
  // CorridasService.finalizar() (liquidarRepasses, valor FINAL + regras
  // operacionais, referenceId = corrida.id) é a única fonte de verdade da
  // liquidação; rodar outra aqui (valor estimado, referenceId = payment.id)
  // creditaria a franquia duas vezes pela mesma corrida. Payment é registro
  // de cobrança e alvo de estorno/cancelamento.
  private async settle(payment: Payment): Promise<void> {
    if (payment.status !== PaymentStatus.APROVADO) return;
    this.logger.debug(`Payment ${payment.id} aprovado — liquidação fica a cargo de CorridasService.finalizar() (liquidarRepasses), não deste método.`);
  }

  async settleIfApproved(paymentId: string): Promise<void> {
    const payment = await this.repo.findOne({ where: { id: paymentId } });
    if (!payment) return;
    await this.settle(payment);
  }

  /** RN-051 — chave determinística por operação e tentativa (retry da MESMA tentativa nunca cobra 2x). */
  static chaveIdempotencia(payment: Pick<Payment, 'id' | 'tentativas'>, operacao: string): string {
    return `${payment.id}:${operacao}:${payment.tentativas ?? 0}`;
  }

  // POST /payments (admin) — tenant/passageiro/motorista/valor sempre
  // conferidos contra a Corrida REAL (achados críticos de certificação:
  // tenant, rideId e driverId forjados; amount menor que o valor fechado).
  async create(dto: CreatePaymentDto, requester?: RequestingUser): Promise<Payment> {
    let tenantId = dto.tenantId;
    if (requester) {
      if (!MASTER_ROLES.includes(requester.role)) {
        if (!requester.tenantId) throw new ForbiddenException('Usuário sem operação vinculada não pode processar pagamentos');
        tenantId = requester.tenantId;
      }
      const corrida = await this.corridasRepo.findOne({ where: { id: dto.rideId } });
      if (!corrida || corrida.tenantId !== tenantId) {
        throw new BadRequestException('Corrida informada não existe ou não pertence a esta operação.');
      }
      if (corrida.passageiroId !== dto.passengerId) {
        throw new BadRequestException('Passageiro informado não corresponde ao passageiro da corrida.');
      }
      const amount = corrida.valorTotal != null ? Number(corrida.valorTotal) : dto.amount;
      dto = { ...dto, driverId: corrida.motoristaId ?? undefined, tenantId, amount };
    }

    const existing = await this.repo.findOne({ where: { rideId: dto.rideId } });
    if (existing) throw new BadRequestException('Pagamento já registrado para esta corrida');
    // RN-MON-001/002: divisão dinâmica pelo BillingPlan do tenant
    const { comissaoPlataforma: platformFee, valorMotorista: driverAmount } =
      await this.billingPlansService.calculateCommission(tenantId, dto.amount);

    const payment = this.repo.create({ ...dto, tenantId, platformFee, driverAmount, status: PaymentStatus.PROCESSANDO });
    let saved: Payment;
    try {
      saved = await this.repo.save(payment);
    } catch (err: any) {
      if (err.code === '23505') throw new BadRequestException('Pagamento já registrado para esta corrida');
      throw err;
    }

    if (dto.method === PaymentMethod.PIX || dto.method === PaymentMethod.BOLETO) {
      try {
        // MEN-01 — o contexto vem de quem cobra: POST /payments é pagamento de
        // corrida (boleto em CORRIDA é recusado pelo roteador, CAP-13/D3).
        await this.repo.update(saved.id, await this.processarCobranca(saved, dto.method, ContextoNegocio.CORRIDA));
      } catch (err) {
        await this.repo.update(saved.id, { status: PaymentStatus.CANCELADO, ultimoErro: String((err as Error).message).slice(0, 500) });
        this.metricsService.recordPaymentOperation('create', 'falha');
        throw erroDeGatewayParaHttp(err);
      }
    } else if (dto.method === PaymentMethod.CARTAO_CREDITO || dto.method === PaymentMethod.CARTAO_DEBITO) {
      await this.autorizarCartao(saved, dto.method);
    } else {
      // DINHEIRO/CARTEIRA — fora do gateway (dinheiro em espécie; carteira já
      // reservada em CorridasService). Registro só documental.
      await this.repo.update(saved.id, { status: PaymentStatus.APROVADO });
    }

    void this.auditLogsService.log({ tenantId, userId: dto.passengerId, action: 'PAYMENT_PROCESSED', resource: 'payments', resourceId: saved.id });
    void this.siemService.emit({
      tenantId, userId: dto.passengerId, action: SiemAction.PAYMENT_PROCESSED,
      metadata: { paymentId: saved.id, amount: dto.amount, method: dto.method },
    });
    const result = await this.findOne(saved.id);
    await this.settle(result);
    this.metricsService.recordPaymentOperation('create', 'sucesso');
    return result;
  }

  // Payment Router: Tenant → Regra (contexto + método) → cadeia de gateways.
  // MEN-02 — sem regra, erro explícito (antes caía num Asaas Sandbox fixo).
  // P0-07 — validade do Pix decidida pelo SERVIDOR (`pix_expira_em`).
  private async processarCobranca(
    payment: Payment, method: PaymentMethod.PIX | PaymentMethod.BOLETO, contexto: ContextoNegocio,
    extra?: { dueDate?: Date; description?: string; customer?: { name: string; document?: string; email?: string } },
  ): Promise<Partial<Payment>> {
    const metodo = method === PaymentMethod.PIX ? MetodoPagamento.PIX : MetodoPagamento.BOLETO;
    const passageiro = !extra?.customer && payment.passengerId
      ? await this.passageirosService.findOne(payment.passengerId).catch(() => null) : null;
    const dueDate = extra?.dueDate ?? new Date();
    const params: CreateChargeParams = {
      externalReference: payment.id,
      value: Number(payment.amount),
      dueDate: dueDate.toISOString().split('T')[0],
      description: extra?.description ?? `Corrida #${payment.rideId}`,
      customerName: extra?.customer?.name ?? passageiro?.name ?? 'Passageiro TechDriver',
      customerDocument: extra?.customer?.document ?? passageiro?.cpf ?? undefined,
      customerEmail: extra?.customer?.email ?? passageiro?.email ?? undefined,
      idempotencyKey: PaymentsService.chaveIdempotencia(payment, method === PaymentMethod.PIX ? 'pix' : 'boleto'),
    };
    const { result, candidato, expiraEmMinutos } = await this.cobranca.gerarCobranca(payment.tenantId, contexto, metodo, params);
    return {
      externalId: result.externalId,
      tenantPaymentProviderId: candidato.tenantPaymentProvider.id,
      pixPayload: result.pixPayload,
      pixQrCode: result.pixQrCode,
      pixExpiraEm: expiraEmMinutos ? new Date(Date.now() + expiraEmMinutos * 60_000) : null,
      boletoUrl: result.boletoUrl ?? null,
      boletoLinhaDigitavel: result.boletoLinhaDigitavel ?? null,
      boletoVencimento: method === PaymentMethod.BOLETO ? dueDate : null,
      // Pix/boleto só ficam pagos quando o gateway confirma (webhook assinado
      // ou consulta — CAP-12), nunca no instante em que a cobrança nasce.
      status: PaymentStatus.PENDENTE,
      ultimoErro: null,
    };
  }

  // ─── Cartão da corrida (D2 — pré-autorização pelo roteador) ─────────────
  // P0-04 / RN-047 / CAP-04 — o cartão escolhido (F3-02; senão o principal) é
  // pré-autorizado pelo valor estimado (`capture_method=manual` no Stripe) e
  // capturado no fechamento. Recusa → RECUSADO (a corrida fica aguardando
  // nova tentativa/troca de método; F3-13); incerto → PROCESSANDO com
  // conciliação por consulta (nunca failover, nunca cobrança dupla).
  private async autorizarCartao(payment: Payment, method: PaymentMethod.CARTAO_CREDITO | PaymentMethod.CARTAO_DEBITO): Promise<ResultadoCobrancaCorrida> {
    const cartao = payment.cartaoId
      ? await this.cardTokenRepo.findOne({ where: { id: payment.cartaoId, passengerId: payment.passengerId } })
      : await this.cardTokenRepo.findOne({ where: { passengerId: payment.passengerId, isPrincipal: true } });
    if (!cartao) {
      await this.repo.update(payment.id, { status: PaymentStatus.RECUSADO, ultimoErro: 'Nenhum cartão cadastrado' });
      throw new BadRequestException('Nenhum cartão cadastrado. Cadastre um cartão em Formas de Pagamento antes de pagar com cartão.');
    }
    const metodo = method === PaymentMethod.CARTAO_CREDITO ? MetodoPagamento.CARTAO_CREDITO : MetodoPagamento.CARTAO_DEBITO;
    try {
      const { autorizacao, candidato } = await this.cobranca.autorizarCartao(payment.tenantId, metodo, cartao, {
        value: Number(payment.amount),
        externalReference: payment.id,
        description: `Corrida #${payment.rideId}`,
        idempotencyKey: PaymentsService.chaveIdempotencia(payment, 'autorizar'),
      });
      const base: Partial<Payment> = {
        externalId: autorizacao.externalId,
        tenantPaymentProviderId: candidato.tenantPaymentProvider.id,
        cartaoId: cartao.id,
        ultimoErro: null,
      };
      if (autorizacao.situacao === 'PENDENTE') {
        await this.repo.update(payment.id, { ...base, status: PaymentStatus.PROCESSANDO, conciliarApos: new Date(Date.now() + CONCILIAR_APOS_MS) });
        return { payment: await this.findOne(payment.id), situacao: 'PENDENTE' };
      }
      const capturado = autorizacao.situacao === 'APROVADO';
      await this.repo.update(payment.id, {
        ...base,
        status: capturado ? PaymentStatus.APROVADO : PaymentStatus.AUTORIZADO,
        valorAutorizado: autorizacao.valorAutorizado,
        valorCapturado: capturado ? autorizacao.valorAutorizado : null,
      });
      return { payment: await this.findOne(payment.id), situacao: 'GARANTIDO' };
    } catch (err) {
      if (err instanceof PagamentoRecusadoError) {
        await this.repo.update(payment.id, { status: PaymentStatus.RECUSADO, cartaoId: cartao.id, ultimoErro: err.message.slice(0, 500) });
        this.metricsService.recordPaymentOperation('create', 'falha');
        return { payment: await this.findOne(payment.id), situacao: 'RECUSADO', motivo: err.message };
      }
      if (err instanceof GatewayConfiguracaoError) {
        await this.repo.update(payment.id, { status: PaymentStatus.CANCELADO, ultimoErro: err.message.slice(0, 500) });
        this.metricsService.recordPaymentOperation('create', 'falha');
        throw erroDeGatewayParaHttp(err);
      }
      // Incerto (timeout/5xx/rede) ou erro não tipado: pode ter autorizado —
      // conciliação por consulta ao gateway, nunca nova tentativa às cegas.
      this.logger.warn(`Autorização de cartão incerta (pagamento ${payment.id}): ${(err as Error).message}`);
      await this.repo.update(payment.id, {
        status: PaymentStatus.PROCESSANDO, cartaoId: cartao.id,
        conciliarApos: new Date(Date.now() + CONCILIAR_APOS_MS), ultimoErro: String((err as Error).message).slice(0, 500),
      });
      return { payment: await this.findOne(payment.id), situacao: 'PENDENTE' };
    }
  }

  /** Cobrança do cartão na criação da corrida (CorridasService.create). */
  async cobrarCartaoCorrida(args: {
    rideId: string; tenantId: string; passengerId: string; amount: number;
    method: PaymentMethod.CARTAO_CREDITO | PaymentMethod.CARTAO_DEBITO; cartaoId?: string | null;
  }): Promise<ResultadoCobrancaCorrida> {
    if (args.cartaoId) {
      const dono = await this.cardTokenRepo.findOne({ where: { id: args.cartaoId, passengerId: args.passengerId } });
      if (!dono) throw new BadRequestException('Cartão escolhido não encontrado nas suas formas de pagamento.');
    }
    const { comissaoPlataforma: platformFee, valorMotorista: driverAmount } =
      await this.billingPlansService.calculateCommission(args.tenantId, args.amount);
    const payment = await this.repo.save(this.repo.create({
      rideId: args.rideId, tenantId: args.tenantId, passengerId: args.passengerId, amount: args.amount,
      method: args.method, platformFee, driverAmount, cartaoId: args.cartaoId ?? null, status: PaymentStatus.PROCESSANDO,
    }));
    return this.autorizarCartao(payment, args.method);
  }

  /**
   * F3-13 — nova tentativa NA MESMA corrida depois de uma recusa: outro
   * cartão (ou o mesmo) gera nova tentativa (nova Idempotency-Key), ou troca
   * para Pix (pós-pago, D3 — nada é cobrado agora).
   */
  async novaTentativaCorrida(rideId: string, passengerId: string, opcao: { metodo: PaymentMethod; cartaoId?: string | null }): Promise<ResultadoCobrancaCorrida> {
    const payment = await this.repo.findOne({ where: { rideId } });
    if (!payment || payment.passengerId !== passengerId) throw new NotFoundException('Pagamento da corrida não encontrado');
    if (![PaymentStatus.RECUSADO, PaymentStatus.CANCELADO].includes(payment.status)) {
      throw new BadRequestException('Só é possível tentar de novo depois de uma recusa.');
    }
    const claim = await this.repo.update(
      { id: payment.id, status: payment.status } as any,
      { status: PaymentStatus.PROCESSANDO, tentativas: (payment.tentativas ?? 0) + 1, method: opcao.metodo, cartaoId: opcao.cartaoId ?? null },
    );
    if (!claim.affected) throw new BadRequestException('Outra tentativa de pagamento já está em andamento.');
    const atual = await this.findOne(payment.id);
    if (opcao.metodo === PaymentMethod.PIX) {
      // D3 — Pix da corrida é pós-pago: a cobrança nasce no fechamento.
      await this.repo.update(payment.id, { status: PaymentStatus.PENDENTE, externalId: null as any, tenantPaymentProviderId: null, ultimoErro: null });
      return { payment: await this.findOne(payment.id), situacao: 'GARANTIDO' };
    }
    if (opcao.metodo !== PaymentMethod.CARTAO_CREDITO && opcao.metodo !== PaymentMethod.CARTAO_DEBITO) {
      throw new BadRequestException('Nova tentativa aceita só cartão ou Pix.');
    }
    if (opcao.cartaoId) {
      const dono = await this.cardTokenRepo.findOne({ where: { id: opcao.cartaoId, passengerId } });
      if (!dono) throw new BadRequestException('Cartão escolhido não encontrado nas suas formas de pagamento.');
    }
    return this.autorizarCartao(atual, opcao.metodo);
  }

  /** Pagamento da corrida como o app o vê (TELA-18/19/20, F3-16). */
  async findByRideId(rideId: string): Promise<Payment | null> {
    return this.repo.findOne({ where: { rideId } });
  }

  // ─── Fechamento da corrida ──────────────────────────────────────────────
  // Garante uma linha em `payments` por corrida finalizada, com o valor final:
  // dinheiro/carteira são confirmados pelo próprio fechamento; cartão é
  // CAPTURADO (CAP-04) e Pix pós-pago é GERADO agora pelo valor final
  // validado no servidor (P0-07 / D3). Idempotente. Estado terminal de
  // reversão não é sobrescrito. P0-11 (Etapa 6): a diferença entre o final e
  // o autorizado/capturado é ajustada no gateway (complemento ou estorno
  // parcial — registrarAjuste/executarAjuste).
  private static readonly METODO_MAP: Record<string, PaymentMethod> = {
    PIX: PaymentMethod.PIX,
    CARTAO_CREDITO: PaymentMethod.CARTAO_CREDITO,
    CARTAO_DEBITO: PaymentMethod.CARTAO_DEBITO,
    CARTEIRA_DIGITAL: PaymentMethod.CARTEIRA,
    DINHEIRO: PaymentMethod.DINHEIRO,
  };

  async reconcileForFinalizedRide(args: {
    rideId: string; tenantId: string; passengerId: string; driverId?: string | null;
    metodo?: string | null; valorTotal: number; valorMotorista: number; comissaoPlataforma: number;
  }): Promise<Payment | null> {
    const method = PaymentsService.METODO_MAP[args.metodo ?? ''] ?? PaymentMethod.DINHEIRO;
    const amount = Number(args.valorTotal.toFixed(2));
    const driverAmount = Number(args.valorMotorista.toFixed(2));
    const platformFee = Number(args.comissaoPlataforma.toFixed(2));
    const confirmadoNoFechamento = method === PaymentMethod.DINHEIRO || method === PaymentMethod.CARTEIRA;

    let payment = await this.repo.findOne({ where: { rideId: args.rideId } });
    if (payment) {
      if ([PaymentStatus.ESTORNADO, PaymentStatus.CANCELADO, PaymentStatus.ESTORNO_PENDENTE].includes(payment.status)) return payment;
      await this.repo.update(payment.id, {
        amount, driverAmount, platformFee,
        driverId: payment.driverId ?? args.driverId ?? null,
        ...(confirmadoNoFechamento ? { status: PaymentStatus.APROVADO } : {}),
      });
    } else {
      payment = await this.repo.save(this.repo.create({
        rideId: args.rideId, tenantId: args.tenantId, passengerId: args.passengerId,
        driverId: args.driverId ?? null, amount, driverAmount, platformFee, method,
        status: confirmadoNoFechamento ? PaymentStatus.APROVADO : PaymentStatus.PENDENTE,
      }));
    }
    payment = await this.findOne(payment.id);

    // P0-11 / RN-048 — o valor final é ajustado NO GATEWAY (antes só a linha
    // `amount` mudava e o passageiro pagava a estimativa). Captura até o
    // autorizado; a diferença vira complemento (final > autorizado) ou
    // estorno parcial (gateway sem captura parcial, ou cartão já capturado
    // por valor maior que o final).
    const cartao = method === PaymentMethod.CARTAO_CREDITO || method === PaymentMethod.CARTAO_DEBITO;
    if (cartao && payment.ajusteTipo == null) {
      if (payment.status === PaymentStatus.AUTORIZADO) {
        // final ≤ autorizado: a captura parcial resolve (ou capturar() registra o
        // estorno parcial, se o gateway não captura parcial); final maior: complemento.
        const excedente = +(amount - Number(payment.valorAutorizado ?? payment.amount)).toFixed(2);
        if (excedente > 0) await this.registrarAjuste(payment, excedente);
        await this.capturar(await this.findOne(payment.id), amount);
      } else if (payment.status === PaymentStatus.APROVADO && payment.valorCapturado != null) {
        await this.registrarAjuste(payment, +(amount - Number(payment.valorCapturado)).toFixed(2));
      }
      const atual = await this.findOne(payment.id);
      if (atual.ajusteStatus === 'PENDENTE') await this.executarAjuste(atual);
    }
    if (method === PaymentMethod.PIX && payment.status === PaymentStatus.PENDENTE && !payment.externalId) {
      await this.gerarPixPosPago(payment).catch((err) => {
        this.logger.error(`Pix pós-pago da corrida ${args.rideId} não foi gerado: ${(err as Error).message}`);
      });
    }
    return this.findOne(payment.id);
  }

  /** P0-07 — Pix do valor final (ou reemissão, CAP-11), pelo roteador CORRIDA/PIX. */
  async gerarPixPosPago(payment: Payment): Promise<Payment> {
    const anteriores = payment.externalId ? [...(payment.externalIdsAnteriores ?? []), payment.externalId] : (payment.externalIdsAnteriores ?? []);
    try {
      const dados = await this.processarCobranca(payment, PaymentMethod.PIX, ContextoNegocio.CORRIDA);
      await this.repo.update(payment.id, { ...dados, externalIdsAnteriores: anteriores });
    } catch (err) {
      await this.repo.update(payment.id, { ultimoErro: String((err as Error).message).slice(0, 500) });
      throw err;
    }
    return this.findOne(payment.id);
  }

  /** CAP-11 — reemite o Pix vencido (nova cobrança, nova chave de idempotência). */
  async reemitirPixCorrida(rideId: string, passengerId: string): Promise<Payment> {
    const payment = await this.repo.findOne({ where: { rideId } });
    if (!payment || payment.passengerId !== passengerId || payment.method !== PaymentMethod.PIX) throw new NotFoundException('Pix da corrida não encontrado');
    if (payment.status !== PaymentStatus.EXPIRADO) throw new BadRequestException('Só um Pix vencido pode ser gerado de novo.');
    const claim = await this.repo.update({ id: payment.id, status: PaymentStatus.EXPIRADO } as any, { status: PaymentStatus.PENDENTE, tentativas: (payment.tentativas ?? 0) + 1 });
    if (!claim.affected) throw new BadRequestException('O Pix já está sendo gerado.');
    try {
      return await this.gerarPixPosPago(await this.findOne(payment.id));
    } catch (err) {
      await this.repo.update(payment.id, { status: PaymentStatus.EXPIRADO });
      throw erroDeGatewayParaHttp(err);
    }
  }

  /** CAP-11 — Pix pós-pago em aberto (não pago) que bloqueia nova solicitação. */
  async pixPendenteDoPassageiro(passengerId: string): Promise<Payment | null> {
    return this.repo.findOne({
      where: { passengerId, method: PaymentMethod.PIX, referenciaTipo: ReferenciaPagamento.CORRIDA, status: In([PaymentStatus.PENDENTE, PaymentStatus.EXPIRADO]), externalId: Not(IsNull()) },
      order: { createdAt: 'ASC' },
    });
  }

  // CAP-04 — captura no fechamento (valor ≤ autorizado). Incerto → fica em
  // `captura_pendente_valor` e o worker repete com a MESMA chave. P0-11:
  // gateway sem captura parcial captura o autorizado inteiro e o excedente
  // vira ESTORNO_PARCIAL (registrado aqui, executado por executarAjuste).
  private async capturar(payment: Payment, valorFinal: number): Promise<void> {
    const autorizado = Number(payment.valorAutorizado ?? payment.amount);
    let valor = Math.min(valorFinal, autorizado);
    try {
      const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(payment.tenantPaymentProviderId);
      if (!adapter.capturar) throw new GatewayConfiguracaoError(`Gateway ${adapter.code} sem captura.`);
      const semCapturaParcial = adapter.capacidades?.().capturaParcial === false && valor < autorizado;
      if (semCapturaParcial && payment.ajusteTipo == null) {
        await this.repo.update(payment.id, {
          ajusteTipo: 'ESTORNO_PARCIAL', ajusteValor: +(autorizado - valor).toFixed(2), ajusteStatus: 'PENDENTE',
          ajusteProximaTentativaEm: new Date(),
        });
        valor = autorizado;
      }
      const r = await adapter.capturar(credentials, payment.externalId, valor, PaymentsService.chaveIdempotencia(payment, 'capturar'));
      await this.repo.update(payment.id, {
        status: PaymentStatus.APROVADO, valorCapturado: r.valorCapturado || valor, capturaPendenteValor: null, ultimoErro: null,
      });
    } catch (err) {
      this.logger.warn(`Captura do pagamento ${payment.id} não concluída: ${(err as Error).message}`);
      await this.repo.update(payment.id, {
        capturaPendenteValor: valor, conciliarApos: new Date(Date.now() + CONCILIAR_APOS_MS),
        ultimoErro: String((err as Error).message).slice(0, 500),
      });
    }
  }

  // ─── P0-11 / RN-048 — ajuste estimativa → final no gateway ──────────────
  /**
   * Registra o ajuste da diferença (final − autorizado/capturado):
   *  • > 0 e ≥ VALOR_MINIMO_COMPLEMENTO → COMPLEMENTO (cobrança nova da
   *    diferença no MESMO cartão, pelo roteador — CAP-04);
   *  • > 0 e abaixo do mínimo cobrável pelo gateway → DISPENSADO (tolerância:
   *    a diferença não é cobrada; fica registrada e auditada);
   *  • < 0 → ESTORNO_PARCIAL do excedente (CAP-05) — o passageiro nunca paga
   *    mais que o valor final, sem tolerância.
   */
  private async registrarAjuste(payment: Payment, diferenca: number): Promise<void> {
    if (Math.abs(diferenca) < 0.01) return;
    if (diferenca > 0 && diferenca < VALOR_MINIMO_COMPLEMENTO) {
      await this.repo.update(payment.id, { ajusteTipo: 'COMPLEMENTO', ajusteValor: diferenca, ajusteStatus: 'DISPENSADO' });
      void this.auditLogsService.log({
        tenantId: payment.tenantId, action: 'PAYMENT_AJUSTE_DISPENSADO', resource: 'payments', resourceId: payment.id,
        metadata: { rideId: payment.rideId, diferenca, minimo: VALOR_MINIMO_COMPLEMENTO },
      });
      return;
    }
    await this.repo.update(payment.id, {
      ajusteTipo: diferenca > 0 ? 'COMPLEMENTO' : 'ESTORNO_PARCIAL', ajusteValor: Math.abs(diferenca),
      ajusteStatus: 'PENDENTE', ajusteTentativas: 0, ajusteProximaTentativaEm: new Date(),
    });
  }

  /** Executa (ou repete, pelo worker) o ajuste PENDENTE. Idempotente pela chave `<id>:ajuste:<tentativa-do-pagamento>`. */
  async executarAjuste(payment: Payment): Promise<void> {
    if (payment.ajusteStatus !== 'PENDENTE' || !payment.ajusteTipo || !(Number(payment.ajusteValor) > 0)) return;
    const valor = Number(payment.ajusteValor);
    const chave = `${payment.id}:ajuste:${payment.tentativas ?? 0}`;
    // O excedente só pode ser devolvido depois de a captura existir.
    if (payment.ajusteTipo === 'ESTORNO_PARCIAL' && payment.status !== PaymentStatus.APROVADO) {
      await this.repo.update(payment.id, { ajusteProximaTentativaEm: new Date(Date.now() + CONCILIAR_APOS_MS) });
      return;
    }
    const tentativa = (payment.ajusteTentativas ?? 0) + 1;
    try {
      if (payment.ajusteTipo === 'ESTORNO_PARCIAL') {
        const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(payment.tenantPaymentProviderId);
        await adapter.refund(credentials, payment.externalId, { valor, idempotencyKey: chave });
        await this.repo.update(payment.id, {
          ajusteStatus: 'CONCLUIDO', ajusteTentativas: tentativa, ajusteProximaTentativaEm: null,
          valorEstornado: +(Number(payment.valorEstornado ?? 0) + valor).toFixed(2),
        });
        return;
      }
      // COMPLEMENTO — mesmo cartão, mesmo gateway (o token só vale nele).
      let externo = payment.ajusteExternalId;
      let situacao: string;
      const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(payment.tenantPaymentProviderId);
      if (!externo) {
        const cartao = payment.cartaoId ? await this.cardTokenRepo.findOne({ where: { id: payment.cartaoId, passengerId: payment.passengerId } }) : null;
        if (!cartao) throw new PagamentoRecusadoError('Cartão da corrida não está mais cadastrado — complemento não pôde ser cobrado.');
        const metodo = payment.method === PaymentMethod.CARTAO_DEBITO ? MetodoPagamento.CARTAO_DEBITO : MetodoPagamento.CARTAO_CREDITO;
        const { autorizacao } = await this.cobranca.autorizarCartao(payment.tenantId, metodo, cartao, {
          value: valor, externalReference: payment.id, description: `Complemento da corrida #${payment.rideId}`, idempotencyKey: `${chave}:autorizar`,
        });
        externo = autorizacao.externalId;
        situacao = autorizacao.situacao;
        await this.repo.update(payment.id, { ajusteExternalId: externo });
      } else {
        situacao = (await adapter.getStatus(credentials, externo)).situacao ?? 'PENDENTE';
      }
      if (situacao === 'AUTORIZADO') {
        if (!adapter.capturar) throw new GatewayConfiguracaoError(`Gateway ${adapter.code} sem captura.`);
        await adapter.capturar(credentials, externo, valor, `${chave}:capturar`);
        situacao = 'APROVADO';
      }
      if (situacao !== 'APROVADO') throw new PagamentoIncertoError(`Complemento ainda ${situacao} no gateway`);
      await this.repo.update(payment.id, { ajusteStatus: 'CONCLUIDO', ajusteTentativas: tentativa, ajusteProximaTentativaEm: null });
    } catch (err) {
      const recusado = err instanceof PagamentoRecusadoError;
      const esgotou = tentativa >= AJUSTE_MAX_TENTATIVAS;
      const final = recusado ? 'RECUSADO' : esgotou ? 'FALHOU' : 'PENDENTE';
      await this.repo.update(payment.id, {
        ajusteStatus: final, ajusteTentativas: tentativa,
        ajusteProximaTentativaEm: final === 'PENDENTE' ? new Date(Date.now() + Math.min(60, 2 ** (tentativa - 1)) * 60_000) : null,
        ultimoErro: String((err as Error).message).slice(0, 500),
      });
      this.logger.warn(`Ajuste ${payment.ajusteTipo} do pagamento ${payment.id} (corrida ${payment.rideId}) → ${final}: ${(err as Error).message}`);
      if (final !== 'PENDENTE') {
        void this.auditLogsService.log({
          tenantId: payment.tenantId, action: 'PAYMENT_AJUSTE_PENDENCIA', resource: 'payments', resourceId: payment.id,
          metadata: { rideId: payment.rideId, tipo: payment.ajusteTipo, valor, status: final, erro: (err as Error).message },
        });
      }
    }
  }

  async findOne(id: string): Promise<Payment> {
    const payment = await this.repo.findOne({ where: { id } });
    if (!payment) throw new NotFoundException('Pagamento não encontrado');
    return payment;
  }

  async findAll(tenantId?: string, page = 1, limit = 20, method?: PaymentMethod) {
    const q = this.repo.createQueryBuilder('p');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    if (method) q.andWhere('p.method = :method', { method });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).orderBy('p.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // ─── Reversão por cancelamento (P0-05 / RN-052) ─────────────────────────
  // Efeito do sistema (sem operador): pré-autorização é LIBERADA; cobrança
  // capturada é ESTORNADA; Pix ainda não gerado (pós-pago) só é cancelado.
  // Se o gateway falhar, o pagamento vai para ESTORNO_PENDENTE com retry —
  // nunca ESTORNADO sem o dinheiro ter voltado. Devolve o status final para
  // a corrida sincronizar `pagamento_status` e avisar o passageiro.
  async reverterPorCancelamentoCorrida(rideId: string): Promise<PaymentStatus | null> {
    const payment = await this.repo.findOne({ where: { rideId } });
    if (!payment) return null;
    let final: PaymentStatus = payment.status;

    if ([PaymentStatus.APROVADO, PaymentStatus.AUTORIZADO].includes(payment.status)) {
      const liberar = payment.status === PaymentStatus.AUTORIZADO;
      const claim = await this.repo.update(
        { id: payment.id, status: payment.status } as any,
        { status: PaymentStatus.ESTORNO_PENDENTE, refundReason: 'Corrida cancelada', estornoValorPendente: liberar ? null : Number(payment.amount) },
      );
      if (!claim.affected) return (await this.findOne(payment.id)).status;
      final = await this.executarEstorno(await this.findOne(payment.id));
    } else if ([PaymentStatus.PENDENTE, PaymentStatus.PROCESSANDO].includes(payment.status)) {
      if (payment.externalId) {
        try {
          const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(payment.tenantPaymentProviderId);
          await adapter.cancel(credentials, payment.externalId);
        } catch (err) {
          this.logger.warn(`Cancelamento de cobrança pendente falhou pro pagamento ${payment.id} (corrida ${rideId}): ${(err as Error).message}`);
        }
      }
      await this.repo.update(payment.id, { status: PaymentStatus.CANCELADO, pixExpiraEm: null });
      final = PaymentStatus.CANCELADO;
    }

    void this.auditLogsService.log({
      tenantId: payment.tenantId, userId: payment.passengerId, action: 'PAYMENT_CANCELED_BY_RIDE_CANCELLATION',
      resource: 'payments', resourceId: payment.id, metadata: { status: final },
    });
    return final;
  }

  /**
   * Executa o estorno/liberação de um pagamento já em ESTORNO_PENDENTE.
   * Sucesso → ESTORNADO (ou CANCELADO, se era só pré-autorização); falha →
   * continua ESTORNO_PENDENTE com a próxima tentativa agendada.
   */
  private async executarEstorno(payment: Payment): Promise<PaymentStatus> {
    const tentativa = (payment.estornoTentativas ?? 0) + 1;
    try {
      if (payment.externalId) {
        const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(payment.tenantPaymentProviderId);
        const chave = `${payment.id}:estorno:${payment.tentativas ?? 0}`;
        if (payment.estornoValorPendente == null && adapter.cancelarAutorizacao) {
          await adapter.cancelarAutorizacao(credentials, payment.externalId, chave);
        } else {
          const valor = payment.estornoValorPendente != null ? Number(payment.estornoValorPendente) : undefined;
          const total = valor == null || valor >= Number(payment.valorCapturado ?? payment.amount);
          await adapter.refund(credentials, payment.externalId, { ...(total ? {} : { valor }), idempotencyKey: chave });
        }
      }
      const final = payment.estornoValorPendente == null ? PaymentStatus.CANCELADO : PaymentStatus.ESTORNADO;
      await this.repo.update(payment.id, {
        status: final, estornoTentativas: tentativa, estornoProximaTentativaEm: null, ultimoErro: null,
        valorEstornado: final === PaymentStatus.ESTORNADO ? Number(payment.estornoValorPendente ?? payment.amount) : 0,
      });
      if (final === PaymentStatus.ESTORNADO) await this.reverterLiquidacaoDoPagamento(payment, payment.refundReason ?? 'Estorno');
      return final;
    } catch (err) {
      const recuoMin = Math.min(60, 2 ** (tentativa - 1));
      const desistiu = tentativa >= ESTORNO_MAX_TENTATIVAS;
      await this.repo.update(payment.id, {
        estornoTentativas: tentativa,
        estornoProximaTentativaEm: desistiu ? null : new Date(Date.now() + recuoMin * 60_000),
        ultimoErro: String((err as Error).message).slice(0, 500),
      });
      this.logger.warn(`Estorno do pagamento ${payment.id} falhou (tentativa ${tentativa}${desistiu ? ', limite atingido — ação manual' : ''}): ${(err as Error).message}`);
      return PaymentStatus.ESTORNO_PENDENTE;
    }
  }

  // Estorno pelo admin (com step-up de MFA). Claim atômico antes do gateway
  // (duplo clique nunca estorna duas vezes); falha no gateway desfaz o claim.
  async refund(id: string, reason: string, userId?: string, mfaCode?: string, ip?: string): Promise<Payment> {
    await assertMfaStepUp(this.mfaService, userId, mfaCode);
    const payment = await this.findOne(id);

    const claim = await this.repo.update(
      { id, status: PaymentStatus.APROVADO } as any,
      { status: PaymentStatus.ESTORNADO, refundReason: reason },
    );
    if (!claim.affected) {
      throw new BadRequestException('Apenas pagamentos aprovados podem ser estornados');
    }

    if (payment.externalId) {
      try {
        const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(payment.tenantPaymentProviderId);
        await adapter.refund(credentials, payment.externalId, { idempotencyKey: `${payment.id}:estorno-admin:${payment.tentativas ?? 0}` });
      } catch (err) {
        await this.repo.update(id, { status: PaymentStatus.APROVADO });
        throw erroDeGatewayParaHttp(err);
      }
    }
    const valorEstornado = Number(payment.valorCapturado ?? payment.amount);
    // AN-57 — corrida paga com a Carteira: o "gateway" é o saldo do próprio
    // passageiro. Antes o estorno virava ESTORNADO, debitava motorista e
    // franquia (reversão abaixo) e o passageiro nunca recebia o valor de volta
    // (RN-052: nunca ESTORNADO falso). Crédito idempotente por pagamento; se
    // falhar, o status volta a APROVADO como no erro de gateway.
    if (payment.method === PaymentMethod.CARTEIRA && payment.passengerId && valorEstornado > 0) {
      try {
        await this.walletsService.creditSettlement({
          ownerId: payment.passengerId, ownerType: WalletOwnerType.PASSENGER, tenantId: payment.tenantId,
          amount: valorEstornado, referenceId: deterministicUuid(`estorno-carteira-${payment.id}`),
          description: `Estorno da corrida ${payment.rideId ?? payment.id} (pago com a carteira)`,
          type: TransactionType.CREDITO,
        });
      } catch (err) {
        await this.repo.update(id, { status: PaymentStatus.APROVADO });
        throw err;
      }
    }
    await this.repo.update(id, { valorEstornado });

    await this.reverterLiquidacaoDoPagamento(payment, reason);

    void this.auditLogsService.log({ tenantId: payment.tenantId, userId, action: 'PAYMENT_REFUNDED', resource: 'payments', resourceId: id, ip });
    void this.siemService.emit({
      tenantId: payment.tenantId, userId: payment.passengerId, action: SiemAction.PAYMENT_REFUNDED,
      metadata: { paymentId: id, reason },
    });
    this.metricsService.recordPaymentOperation('refund', 'sucesso');
    return this.findOne(id);
  }

  // TD-M01: reversão da liquidação da corrida estornada (motorista, franquia,
  // cashback) por `referenceId = corrida.id`. Idempotente. Só corrida.
  private async reverterLiquidacaoDoPagamento(payment: Payment, reason: string): Promise<void> {
    if (payment.referenciaTipo && payment.referenciaTipo !== ReferenciaPagamento.CORRIDA) return;
    const refRide = payment.rideId ?? payment.id;
    await this.walletsService.reverseSettlement({
      ownerId: payment.tenantId, tenantId: payment.tenantId,
      amount: Number(payment.platformFee), referenceId: refRide,
      description: `Estorno retenção — corrida ${payment.rideId} (${reason})`,
    });
    if (payment.driverId) {
      await this.walletsService.reverseSettlement({
        ownerId: payment.driverId, tenantId: payment.tenantId,
        amount: Number(payment.driverAmount), referenceId: refRide,
        description: `Estorno repasse — corrida ${payment.rideId} (${reason})`,
      });
    }
    if (payment.passengerId && payment.rideId) {
      await this.walletsService.reverseSettlement({
        ownerId: payment.passengerId, tenantId: payment.tenantId,
        referenceId: payment.rideId, creditType: TransactionType.CASHBACK,
        description: `Estorno cashback — corrida ${payment.rideId} (${reason})`,
      });
    }
  }

  async reverterLiquidacaoPorWebhook(paymentId: string, reason: string): Promise<void> {
    const payment = await this.repo.findOne({ where: { id: paymentId } });
    if (!payment) return;
    await this.reverterLiquidacaoDoPagamento(payment, reason);
    void this.auditLogsService.log({
      tenantId: payment.tenantId, action: 'PAYMENT_REFUND_SETTLEMENT_REVERSED',
      resource: 'payments', resourceId: paymentId, metadata: { reason, origem: 'webhook' },
    });
  }

  // ─── Status vindo do gateway (webhook assinado ou consulta) ─────────────
  /**
   * Aplica a situação informada pelo gateway com transição válida (gateway
   * reentrega fora de ordem). Devolve o efeito para o domínio dono da
   * referência, ou null se nada mudou.
   */
  async aplicarSituacaoGateway(
    paymentId: string, situacao: SituacaoGateway, origem: string, extra?: { valorEstornado?: number },
  ): Promise<EfeitoPagamento | null> {
    const novo = STATUS_POR_SITUACAO[situacao];
    if (!novo) return null;
    const payment = await this.repo.findOne({ where: { id: paymentId } });
    if (!payment || !transicaoGatewayValida(payment.status, novo)) {
      if (payment && novo !== payment.status) {
        this.logger.warn(`Status do gateway fora de ordem ignorado (${origem}): pagamento ${payment.id} em ${payment.status}, evento pedia ${novo}.`);
      }
      return null;
    }
    const claim = await this.repo.update({ id: payment.id, status: payment.status } as any, {
      status: novo,
      ...(novo === PaymentStatus.APROVADO ? { pixExpiraEm: null, conciliarApos: null, ...(payment.status === PaymentStatus.AUTORIZADO ? { valorCapturado: payment.valorAutorizado } : {}) } : {}),
      ...(novo === PaymentStatus.AUTORIZADO ? { conciliarApos: null, valorAutorizado: payment.valorAutorizado ?? payment.amount } : {}),
      ...(novo === PaymentStatus.RECUSADO || novo === PaymentStatus.CANCELADO ? { conciliarApos: null } : {}),
      ...(extra?.valorEstornado != null ? { valorEstornado: extra.valorEstornado } : {}),
    });
    if (!claim.affected) return null;
    this.logger.log(`Pagamento ${payment.id} → ${novo} (${origem})`);
    if (novo === PaymentStatus.ESTORNADO) {
      await this.reverterLiquidacaoPorWebhook(payment.id, `Estorno/chargeback (${origem})`)
        .catch((err) => this.logger.error(`Falha ao reverter liquidação do pagamento ${payment.id}: ${(err as Error).message}`));
    }
    return {
      paymentId: payment.id, referenciaTipo: payment.referenciaTipo ?? ReferenciaPagamento.CORRIDA, referenciaId: payment.referenciaId ?? null,
      rideId: payment.rideId ?? null, tenantId: payment.tenantId, passengerId: payment.passengerId ?? null, driverId: payment.driverId ?? null,
      status: novo, anterior: payment.status, valor: Number(payment.amount),
    };
  }

  /**
   * P0-07 — Pix pago em duplicidade (cobrança anterior de uma reemissão) ou
   * depois de a corrida ser cancelada: o dinheiro entrou sem dívida
   * correspondente → devolução automática pelo gateway que recebeu.
   */
  async devolverPagamentoIndevido(tenantPaymentProviderId: string | null, externalId: string, paymentId: string, motivo: string): Promise<void> {
    try {
      const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(tenantPaymentProviderId);
      await adapter.refund(credentials, externalId, { idempotencyKey: `${paymentId}:devolucao:${externalId}` });
      void this.auditLogsService.log({ action: 'PAYMENT_DUPLICATE_REFUNDED', resource: 'payments', resourceId: paymentId, metadata: { externalId, motivo } });
    } catch (err) {
      this.logger.error(`Devolução automática de ${externalId} (pagamento ${paymentId}) falhou — ação manual: ${(err as Error).message}`);
    }
  }

  // ─── Worker de pendências (expiração do Pix, retry de estorno, conciliação, captura) ──
  async processarPendencias(lote = 20): Promise<EfeitoPagamento[]> {
    const agora = new Date();
    const efeitos: EfeitoPagamento[] = [];

    // 1. Estorno pendente (P0-05) — retry com recuo.
    const estornos = await this.repo.find({
      where: { status: PaymentStatus.ESTORNO_PENDENTE, estornoProximaTentativaEm: LessThanOrEqual(agora) }, take: lote,
    });
    for (const p of estornos) {
      const final = await this.executarEstorno(p);
      if (final !== PaymentStatus.ESTORNO_PENDENTE) efeitos.push(this.efeito(p, final));
    }

    // 2. Conciliação de resultado incerto (RN-047) e captura pendente (CAP-04).
    const conciliar = await this.repo.find({ where: { conciliarApos: LessThanOrEqual(agora) }, take: lote });
    for (const p of conciliar) {
      if (p.capturaPendenteValor != null && p.status === PaymentStatus.AUTORIZADO) {
        await this.capturar(p, Number(p.capturaPendenteValor));
        continue;
      }
      if (!p.externalId || p.status !== PaymentStatus.PROCESSANDO) {
        await this.repo.update(p.id, { conciliarApos: null });
        continue;
      }
      const ef = await this.conciliarPorConsulta(p, 'conciliação');
      if (ef) efeitos.push(ef);
      else await this.repo.update(p.id, { conciliarApos: new Date(Date.now() + 5 * CONCILIAR_APOS_MS) });
    }

    // 3. Pix vencido (P0-07 / CAP-14) — confere no gateway antes de expirar.
    const vencidos = await this.repo.find({
      where: { method: PaymentMethod.PIX, status: PaymentStatus.PENDENTE, pixExpiraEm: LessThanOrEqual(agora) }, take: lote,
    });
    for (const p of vencidos) {
      const pago = await this.conciliarPorConsulta(p, 'consulta na expiração');
      if (pago) { efeitos.push(pago); continue; }
      if (p.externalId) {
        try {
          const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(p.tenantPaymentProviderId);
          await adapter.cancel(credentials, p.externalId);
        } catch (err) {
          this.logger.warn(`Cancelar Pix vencido ${p.id} no gateway falhou: ${(err as Error).message}`);
        }
      }
      const claim = await this.repo.update({ id: p.id, status: PaymentStatus.PENDENTE } as any, { status: PaymentStatus.EXPIRADO, pixExpiraEm: null });
      if (claim.affected) efeitos.push(this.efeito(p, PaymentStatus.EXPIRADO));
    }

    // 4. P0-11 — ajuste estimativa → final (complemento/estorno parcial) com recuo.
    const ajustes = await this.repo.find({ where: { ajusteStatus: 'PENDENTE', ajusteProximaTentativaEm: LessThanOrEqual(agora) }, take: lote });
    for (const p of ajustes) await this.executarAjuste(p);
    return efeitos;
  }

  /** CAP-12 — consulta ao gateway: a única confirmação válida além do webhook assinado. */
  async conciliarPorConsulta(payment: Payment, origem: string): Promise<EfeitoPagamento | null> {
    if (!payment.externalId) return null;
    try {
      const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(payment.tenantPaymentProviderId);
      const remoto = await adapter.getStatus(credentials, payment.externalId);
      if (!remoto.situacao || remoto.situacao === 'PENDENTE') return null;
      return this.aplicarSituacaoGateway(payment.id, remoto.situacao, `${adapter.code} — ${origem}`);
    } catch (err) {
      this.logger.warn(`Consulta ao gateway do pagamento ${payment.id} falhou: ${(err as Error).message}`);
      return null;
    }
  }

  private efeito(p: Payment, status: PaymentStatus): EfeitoPagamento {
    return {
      paymentId: p.id, referenciaTipo: p.referenciaTipo ?? ReferenciaPagamento.CORRIDA, referenciaId: p.referenciaId ?? null,
      rideId: p.rideId ?? null, tenantId: p.tenantId, passengerId: p.passengerId ?? null, driverId: p.driverId ?? null,
      status, anterior: p.status, valor: Number(p.amount),
    };
  }

  // ─── Cobranças do motorista (MEN-03 / MEN-08 / DIA-01) ──────────────────
  /**
   * Gera (ou devolve, se já existir viva) a cobrança de uma parcela da
   * mensalidade (BOLETO/PIX) ou da diária (PIX) pelo roteador, contexto
   * MENSALIDADE. Valor e vencimento vêm do chamador (billing-plans, sempre do
   * servidor). Idempotente pela referência (UNIQUE parcial na migration).
   */
  async cobrarMotorista(args: {
    referenciaTipo: ReferenciaPagamento.MENSALIDADE | ReferenciaPagamento.DIARIA; referenciaId: string;
    tenantId: string; driverId: string; valor: number; metodo: PaymentMethod.BOLETO | PaymentMethod.PIX;
    vencimento: Date; descricao: string; cliente: { name: string; document?: string; email?: string };
  }): Promise<Payment> {
    let payment = await this.repo.findOne({ where: { referenciaTipo: args.referenciaTipo, referenciaId: args.referenciaId } });
    if (payment && payment.externalId && [PaymentStatus.PENDENTE, PaymentStatus.APROVADO].includes(payment.status)) return payment;
    if (!payment) {
      try {
        payment = await this.repo.save(this.repo.create({
          rideId: null as any, passengerId: null as any, tenantId: args.tenantId, driverId: args.driverId,
          referenciaTipo: args.referenciaTipo, referenciaId: args.referenciaId,
          amount: args.valor, driverAmount: 0, platformFee: args.valor, method: args.metodo, status: PaymentStatus.PROCESSANDO,
        }));
      } catch (err: any) {
        if (err.code === '23505') return (await this.repo.findOne({ where: { referenciaTipo: args.referenciaTipo, referenciaId: args.referenciaId } }))!;
        throw err;
      }
    } else {
      await this.repo.update(payment.id, { tentativas: (payment.tentativas ?? 0) + 1, amount: args.valor, method: args.metodo, status: PaymentStatus.PROCESSANDO });
      payment = await this.findOne(payment.id);
    }
    try {
      const dados = await this.processarCobranca(payment, args.metodo, ContextoNegocio.MENSALIDADE, {
        dueDate: args.vencimento, description: args.descricao, customer: args.cliente,
      });
      await this.repo.update(payment.id, dados);
    } catch (err) {
      await this.repo.update(payment.id, { status: PaymentStatus.CANCELADO, ultimoErro: String((err as Error).message).slice(0, 500) });
      throw erroDeGatewayParaHttp(err);
    }
    return this.findOne(payment.id);
  }

  async findPorReferencia(referenciaTipo: ReferenciaPagamento, referenciaIds: string[]): Promise<Payment[]> {
    if (referenciaIds.length === 0) return [];
    return this.repo.find({ where: { referenciaTipo, referenciaId: In(referenciaIds) } });
  }

  async getStats(tenantId?: string) {
    const q = this.repo.createQueryBuilder('p').select('SUM(p.amount)', 'total').addSelect('COUNT(*)', 'count');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    q.andWhere('p.status = :status', { status: PaymentStatus.APROVADO });
    return q.getRawOne();
  }

  // P0-03 — "Falhas e Pendências": reenvia ao gateway DE VERDADE (antes
  // cartão/dinheiro viravam APROVADO sem chamar ninguém). Nova tentativa =
  // nova chave de idempotência. Dinheiro/carteira não passam por gateway.
  async reprocess(id: string): Promise<Payment> {
    const payment = await this.findOne(id);
    if (![PaymentStatus.RECUSADO, PaymentStatus.CANCELADO, PaymentStatus.PENDENTE, PaymentStatus.EXPIRADO].includes(payment.status)) {
      throw new BadRequestException('Apenas pagamentos recusados, cancelados, pendentes ou expirados podem ser reprocessados');
    }
    if (!METODO_GATEWAY[payment.method]) {
      throw new BadRequestException('Dinheiro e carteira não passam por gateway — não há o que reprocessar.');
    }
    const claim = await this.repo.update({ id, status: payment.status } as any, { status: PaymentStatus.PROCESSANDO, tentativas: (payment.tentativas ?? 0) + 1 });
    if (!claim.affected) throw new BadRequestException('Pagamento já está sendo reprocessado.');
    const atual = await this.findOne(id);

    try {
      if (atual.method === PaymentMethod.PIX || atual.method === PaymentMethod.BOLETO) {
        const contexto = atual.referenciaTipo && atual.referenciaTipo !== ReferenciaPagamento.CORRIDA ? ContextoNegocio.MENSALIDADE : ContextoNegocio.CORRIDA;
        await this.repo.update(id, await this.processarCobranca(atual, atual.method, contexto));
      } else {
        await this.autorizarCartao(atual, atual.method as PaymentMethod.CARTAO_CREDITO | PaymentMethod.CARTAO_DEBITO);
      }
    } catch (err) {
      await this.repo.update(id, { status: payment.status, ultimoErro: String((err as Error).message).slice(0, 500) });
      throw erroDeGatewayParaHttp(err);
    }

    void this.auditLogsService.log({ tenantId: payment.tenantId, userId: payment.passengerId, action: 'PAYMENT_REPROCESSED', resource: 'payments', resourceId: id });
    const result = await this.findOne(id);
    await this.settle(result);
    return result;
  }

  // Tela "Conciliação": status/valor reportado pelo gateway que processou.
  async getGatewayStatus(id: string): Promise<{ gatewayStatus: string; gatewayValue: number } | null> {
    const payment = await this.findOne(id);
    if (!payment.externalId) return null;
    try {
      const { adapter, credentials } = await this.cobranca.gatewayDoPagamento(payment.tenantPaymentProviderId);
      const remote = await adapter.getStatus(credentials, payment.externalId);
      return { gatewayStatus: remote.status, gatewayValue: remote.value };
    } catch (err) {
      if (err instanceof PagamentoIncertoError || err instanceof GatewayConfiguracaoError) throw erroDeGatewayParaHttp(err);
      throw err;
    }
  }
}
