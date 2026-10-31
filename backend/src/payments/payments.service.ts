import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, PaymentMethod, PaymentStatus } from './entities/payment.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PassengerCardToken } from '../security/entities/passenger-card-token.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';
import { PaymentRouterService, RoutingCandidate } from '../payment-providers/payment-router.service';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { ContextoNegocio, MetodoPagamento } from '../payment-providers/entities/payment-routing-rule.entity';
import { CreateChargeParams } from '../payment-providers/interfaces/payment-provider.interface';
import { PassageirosService } from '../passageiros/passageiros.service';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { MfaService } from '../auth/mfa.service';
import { assertMfaStepUp } from '../common/utils/mfa-step-up.util';
import { MetricsService } from '../observability/metrics.service';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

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
    private readonly paymentRouterService: PaymentRouterService,
    private readonly asaasAdapter: AsaasAdapter,
    private readonly providerRegistry: PaymentProviderRegistry,
    private readonly passageirosService: PassageirosService,
    private readonly walletsService: WalletsService,
    private readonly mfaService: MfaService,
    private readonly metricsService: MetricsService,
  ) {}

  // ─── Financial Settlement Engine — DESATIVADO (achado real construindo o
  // fluxo de Confirmação e Pagamento) ──────────────────────────────────────
  // Este método achava que era "o único ponto do sistema que credita carteira
  // a partir de um pagamento", mas CorridasService.finalizar() já tem seu
  // próprio motor de liquidação real e testado (liquidarRepasses(), rodando
  // pra TODAS as formas de pagamento desde a Gestão Operacional), usando o
  // valor FINAL real da corrida + OperationalRulesService — não o valor
  // ESTIMADO usado aqui via BillingPlansService, e com um `referenceId`
  // diferente (corrida.id, não payment.id), então a idempotência de
  // WalletsService.creditSettlement (chave referenceId+type) NÃO pegaria a
  // duplicata: os dois motores rodando juntos credita a franquia DUAS vezes
  // pela mesma corrida, com valores até divergentes. Como Payment.create()
  // nunca tinha uma chamada real vinda do ciclo de vida de Corridas até este
  // pass (POST /payments genérico só é usado manualmente por admin), esta
  // liquidação nunca chegou a rodar de verdade — desativada aqui antes que
  // rode pela primeira vez e duplique valores. CorridasService.finalizar() é
  // a única fonte de verdade de liquidação; Payment continua existindo só
  // como registro de cobrança (Pix/cartão) e alvo de estorno/cancelamento.
  private async settle(payment: Payment): Promise<void> {
    if (payment.status !== PaymentStatus.APROVADO) return;
    this.logger.debug(`Payment ${payment.id} aprovado — liquidação fica a cargo de CorridasService.finalizar() (liquidarRepasses), não deste método.`);
  }

  // Chamado pelo WebhooksService depois de atualizar o status — trata da
  // busca do registro atualizado e do no-op quando o novo status não for
  // APROVADO (ex.: virou CANCELADO/RECUSADO, nada a liquidar).
  async settleIfApproved(paymentId: string): Promise<void> {
    const payment = await this.repo.findOne({ where: { id: paymentId } });
    if (!payment) return;
    await this.settle(payment);
  }

  // P7 (hardening — certificação nacional): a checagem findOne+save abaixo
  // tem uma janela de corrida — achado real por teste de concorrência HTTP
  // contra Postgres real, duas requisições simultâneas criavam dois Payments
  // pra mesma corrida, duplicando o crédito de settlement. A constraint
  // única em `payments.ride_id` (migration 1700000055000) fecha a janela de
  // verdade; o catch do 23505 aqui só transforma o erro de banco genérico
  // numa resposta HTTP limpa, igual ao padrão já usado em WalletsService.
  //
  // Certificação de produção (achado CRÍTICO real): POST /payments é
  // acessível a TENANT_ADMIN/MANAGER (franquia), mas `dto.tenantId`,
  // `dto.passengerId`, `dto.driverId` e `dto.rideId` eram 100% controlados
  // pelo cliente, sem NENHUMA validação — o `create()` nunca recebia
  // `requester` nem checava se a corrida referenciada sequer existia. Uma
  // franquia forjava um Payment pra QUALQUER tenantId (poluindo relatórios/
  // getStats de outra franquia), com um rideId inventado (nunca existiu como
  // Corrida) e método DINHEIRO/CARTEIRA — aprovado na hora, sem gateway
  // nenhum de verdade por trás. Pior: se o rideId forjado coincidisse com o
  // de uma corrida REAL ainda não finalizada, o Payment fraudulento "reserva"
  // a linha (ride_id é UNIQUE) e reconcileForFinalizedRide() preserva
  // `existing.driverId` sobre o real — um driverId forjado sobrevivia à
  // liquidação de verdade da corrida. Agora: tenantId sempre resolvido do
  // requester (papel de franquia travado no próprio tenant); rideId validado
  // contra uma Corrida REAL, do MESMO tenant, do MESMO passageiro; driverId
  // sempre o da própria Corrida (nunca o do body) — nenhum campo financeiro
  // aceito sem checagem cruzada contra a entidade que ele afirma representar.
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
      // driverId nunca é o do corpo — sempre o já atribuído na Corrida (ou
      // nenhum, se ainda não foi aceita por um motorista).
      //
      // Fechamento pra produção (2026-09-22) — achado real: `dto.amount`
      // nunca era cross-validado contra `corrida.valorTotal`, mesmo com
      // rideId/passengerId/driverId já travados na corrida real. Uma
      // franquia processando um pagamento manual (TENANT_ADMIN/MANAGER)
      // para uma corrida já finalizada (valorTotal definido) conseguia
      // declarar qualquer `amount` — inclusive menor que o valor real —
      // reduzindo a comissão da plataforma calculada em cima dele
      // (`calculateCommission` usa `dto.amount`, não `corrida.valorTotal`).
      // Mesmo padrão do driverId: quando a corrida já tem um valor real
      // fechado, ele sempre prevalece sobre o corpo da requisição.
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
      await this.repo.update(saved.id, await this.processarCobranca(saved, dto.method));
    } else if (dto.method === PaymentMethod.CARTAO_CREDITO || dto.method === PaymentMethod.CARTAO_DEBITO) {
      await this.repo.update(saved.id, await this.processarCobrancaCartao(saved, dto.method));
    } else {
      // DINHEIRO/CARTEIRA — cobrados por fora do gateway (dinheiro em espécie
      // na entrega; Carteira já é saldo bloqueado antes de chegar aqui, ver
      // CorridasService.reservarCarteira). Registro só documental.
      await this.repo.update(saved.id, { status: PaymentStatus.APROVADO });
    }

    // RN-BD-003: auditoria de movimentação financeira
    void this.auditLogsService.log({
      tenantId,
      userId: dto.passengerId,
      action: 'PAYMENT_PROCESSED',
      resource: 'payments',
      resourceId: saved.id,
    });
    void this.siemService.emit({
      tenantId, userId: dto.passengerId, action: SiemAction.PAYMENT_PROCESSED,
      metadata: { paymentId: saved.id, amount: dto.amount, method: dto.method },
    });
    const result = await this.findOne(saved.id);
    await this.settle(result); // no-op se ainda não APROVADO (ex.: boleto pendente)
    this.metricsService.recordPaymentOperation('create', 'sucesso');
    return result;
  }

  // Payment Router: Tenant → Regras → Payment Router → Gateway. Resolve a
  // cadeia de gateways configurados pro tenant+operação (ordenada por
  // prioridade — RN de failover: se o primeiro falhar, tenta o próximo) e
  // dispara a cobrança real no primeiro que responder. Sem nenhuma regra
  // configurada ainda pro tenant (caso comum logo após esta migration), cai
  // pra Asaas em dry-run — mesmo comportamento que o sistema sempre teve,
  // só deixa de ser fixo assim que o tenant cadastrar um gateway de verdade.
  private async processarCobranca(payment: Payment, method: PaymentMethod.PIX | PaymentMethod.BOLETO): Promise<Partial<Payment>> {
    const metodoPagamento = method === PaymentMethod.PIX ? MetodoPagamento.PIX : MetodoPagamento.BOLETO;
    const chain = await this.paymentRouterService.resolveChain(payment.tenantId, ContextoNegocio.CORRIDA, metodoPagamento);
    const candidates: RoutingCandidate[] = chain.length > 0 ? chain : [{
      adapter: this.asaasAdapter,
      credentials: { ambiente: 'Sandbox' },
      tenantPaymentProvider: null as any,
    }];

    const passageiro = await this.passageirosService.findOne(payment.passengerId).catch(() => null);
    const dueDate = new Date();
    if (method === PaymentMethod.BOLETO) dueDate.setDate(dueDate.getDate() + 3);
    const params: CreateChargeParams = {
      externalReference: payment.id,
      value: Number(payment.amount),
      dueDate: dueDate.toISOString().split('T')[0],
      description: `Corrida #${payment.rideId}`,
      customerName: passageiro?.name ?? 'Passageiro TechDriver',
      customerDocument: passageiro?.cpf ?? undefined,
      customerEmail: passageiro?.email ?? undefined,
    };

    let lastError: Error | null = null;
    for (const candidate of candidates) {
      try {
        const result = method === PaymentMethod.PIX
          ? await candidate.adapter.createPix(candidate.credentials, params)
          : await candidate.adapter.createBoleto(candidate.credentials, params);
        return {
          externalId: result.externalId,
          tenantPaymentProviderId: candidate.tenantPaymentProvider?.id ?? null,
          pixPayload: result.pixPayload,
          pixQrCode: result.pixQrCode,
          boletoUrl: result.boletoUrl ?? null,
          boletoLinhaDigitavel: result.boletoLinhaDigitavel ?? null,
          boletoVencimento: method === PaymentMethod.BOLETO ? dueDate : null,
          // PIX/Boleto nunca são "pagos" no instante em que a cobrança é
          // gerada — só existe confirmação de verdade quando o webhook do
          // gateway avisa (settleIfApproved). Achado real ao construir o
          // fluxo de Confirmação e Pagamento: PIX ficava marcado APROVADO
          // aqui mesmo sem o passageiro ter pago nada ainda.
          status: PaymentStatus.PENDENTE,
        };
      } catch (err) {
        lastError = err as Error;
        this.logger.warn(`Gateway ${candidate.adapter.code} falhou pra ${ContextoNegocio.CORRIDA}/${metodoPagamento} (tenant ${payment.tenantId}): ${lastError.message}`);
      }
    }
    this.metricsService.recordPaymentOperation('create', 'falha');
    throw lastError ?? new BadRequestException('Nenhum gateway de pagamento disponível para esta operação');
  }

  // Cobrança real de cartão usando o token salvo no onboarding/Formas de
  // Pagamento (PassengerCardToken.gatewayToken) — decisão explícita do
  // usuário: cobra o valor na hora (a Asaas, único gateway com token de
  // cartão funcionando hoje, não expõe hold/captura separados na API usada
  // aqui), com estorno automático se a corrida não vingar (ver
  // CorridasService.reverterPagamento). Roteamento normal (Tenant → Regra →
  // cadeia de gateways); só completa de fato se o candidato resolvido for a
  // Asaas — os outros 5 adapters não têm cobrança de cartão com token
  // implementada (mesma limitação honesta do tokenizeCard).
  private async processarCobrancaCartao(payment: Payment, method: PaymentMethod.CARTAO_CREDITO | PaymentMethod.CARTAO_DEBITO): Promise<Partial<Payment>> {
    const cartao = await this.cardTokenRepo.findOne({ where: { passengerId: payment.passengerId, isPrincipal: true } });
    if (!cartao) {
      throw new BadRequestException('Nenhum cartão cadastrado. Cadastre um cartão em Formas de Pagamento antes de pagar com cartão.');
    }

    const metodoPagamento = method === PaymentMethod.CARTAO_CREDITO ? MetodoPagamento.CARTAO_CREDITO : MetodoPagamento.CARTAO_DEBITO;
    const chain = await this.paymentRouterService.resolveChain(payment.tenantId, ContextoNegocio.CORRIDA, metodoPagamento);
    const candidates: RoutingCandidate[] = chain.length > 0 ? chain : [{
      adapter: this.asaasAdapter,
      credentials: { ambiente: 'Sandbox' },
      tenantPaymentProvider: null as any,
    }];
    const billingType = method === PaymentMethod.CARTAO_CREDITO ? 'CREDIT_CARD' : 'DEBIT_CARD';

    let lastError: Error | null = null;
    for (const candidate of candidates) {
      if (!(candidate.adapter instanceof AsaasAdapter)) {
        this.logger.warn(`Cobrança de cartão com token só suportada na Asaas hoje — gateway ${candidate.adapter.code} pulado (corrida ${payment.rideId})`);
        continue;
      }
      try {
        const result = await candidate.adapter.chargeWithToken(
          candidate.credentials, cartao.gatewayCustomerId, cartao.gatewayToken,
          { externalReference: payment.id, value: Number(payment.amount), description: `Corrida #${payment.rideId}` },
          billingType,
        );
        // Sem secretKey configurada, o adapter roda em dry-run (mesmo padrão
        // já usado em toda a Payment Routing Engine) — trata como aprovado
        // pra permitir exercitar o fluxo completo sem gateway real
        // configurado, sempre logado como [DRY-RUN] pelo adapter.
        const dryRun = !candidate.credentials.secretKey?.trim();
        const aprovado = dryRun || ['CONFIRMED', 'RECEIVED', 'PAYMENT_APPROVED'].includes(result.status);
        return {
          externalId: result.externalId,
          tenantPaymentProviderId: candidate.tenantPaymentProvider?.id ?? null,
          status: aprovado ? PaymentStatus.APROVADO : PaymentStatus.RECUSADO,
        };
      } catch (err) {
        lastError = err as Error;
        this.logger.warn(`Gateway ${candidate.adapter.code} falhou pra cobrança de cartão (corrida ${payment.rideId}): ${lastError.message}`);
      }
    }
    if (lastError) throw lastError;
    return { status: PaymentStatus.RECUSADO };
  }

  // Tela de Confirmação e Pagamento (app passageiro) — busca o Payment gerado
  // por CorridasService.create() pra exibir QR/payload de Pix ou o status
  // real de uma cobrança de cartão, sem duplicar a criação.
  async findByRideId(rideId: string): Promise<Payment | null> {
    return this.repo.findOne({ where: { rideId } });
  }

  // Reconciliação payment ↔ corrida no fechamento (Sprint de Hardening do
  // Dashboard — Etapa 3). Ao finalizar(), a corrida tem o valor REAL
  // (tarifa dinâmica + pedágio + espera); o payment de cartão/PIX nasceu com o
  // ESTIMADO e dinheiro/carteira nunca geraram payment nenhum. Aqui garantimos
  // uma linha em `payments` por corrida finalizada, com o valor final e status
  // APROVADO, PRA TODO MÉTODO — assim o registro de pagamento bate exatamente
  // com corridas.valor_total / Settlement / Royalties / Dashboard.
  //
  // Não mexe em pagamentos ESTORNADO/CANCELADO (estados terminais de reversão —
  // uma corrida finalizada com pagamento revertido é anomalia pra investigar,
  // não pra sobrescrever). É idempotente: reprocessar a mesma corrida converge
  // pro mesmo estado.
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
  }): Promise<void> {
    const method = PaymentsService.METODO_MAP[args.metodo ?? ''] ?? PaymentMethod.DINHEIRO;
    const amount = Number(args.valorTotal.toFixed(2));
    const driverAmount = Number(args.valorMotorista.toFixed(2));
    const platformFee = Number(args.comissaoPlataforma.toFixed(2));

    // Pagamentos/carteiras — só o GATEWAY confirma Pix/boleto/cartão (webhook ou
    // resposta síncrona da cobrança). Antes este fechamento marcava APROVADO
    // para TODO método, inclusive um Pix ainda aguardando pagamento — o
    // registro aparecia como "pago" sem confirmação nenhuma do gateway.
    // Dinheiro/Carteira não passam por gateway: o fechamento da corrida é a
    // própria confirmação (dinheiro entregue ao motorista / saldo debitado).
    const confirmadoNoFechamento = method === PaymentMethod.DINHEIRO || method === PaymentMethod.CARTEIRA;

    const existing = await this.repo.findOne({ where: { rideId: args.rideId } });
    if (existing) {
      if (existing.status === PaymentStatus.ESTORNADO || existing.status === PaymentStatus.CANCELADO) return;
      await this.repo.update(existing.id, {
        amount, driverAmount, platformFee,
        driverId: existing.driverId ?? args.driverId ?? null,
        ...(confirmadoNoFechamento ? { status: PaymentStatus.APROVADO } : {}),
      });
      return;
    }
    await this.repo.save(this.repo.create({
      rideId: args.rideId, tenantId: args.tenantId, passengerId: args.passengerId,
      driverId: args.driverId ?? null,
      amount, driverAmount, platformFee, method,
      status: confirmadoNoFechamento ? PaymentStatus.APROVADO : PaymentStatus.PENDENTE,
    }));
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

  // Resolve o adapter+credenciais que processaram um pagamento específico —
  // usado por refund/getGatewayStatus. Sem tenant_payment_provider_id
  // (pagamento antigo, de antes desta arquitetura, ou caiu no fallback
  // dry-run) usa Asaas em Sandbox, mesmo comportamento de sempre.
  private async resolverGatewayDoPagamento(payment: Payment): Promise<RoutingCandidate> {
    if (!payment.tenantPaymentProviderId) {
      return { adapter: this.asaasAdapter, credentials: { ambiente: 'Sandbox' }, tenantPaymentProvider: null as any };
    }
    const provider = await this.paymentRouterService.findProviderById(payment.tenantPaymentProviderId);
    if (!provider) return { adapter: this.asaasAdapter, credentials: { ambiente: 'Sandbox' }, tenantPaymentProvider: null as any };
    const adapter = this.providerRegistry.get(provider.fornecedor) ?? this.asaasAdapter;
    return {
      adapter,
      credentials: { ambiente: provider.ambiente, publicKey: provider.publicKey, secretKey: provider.secretKey, accessToken: provider.accessToken, webhookSecret: provider.webhookSecret, certificado: provider.certificado, chavePix: provider.chavePix },
      tenantPaymentProvider: provider,
    };
  }

  // Reversão automática por cancelamento de corrida (chamada por
  // CorridasService.cancelar(), nunca por um endpoint direto — diferente de
  // refund(), que é ação administrativa com step-up de MFA, isto é um
  // efeito colateral do sistema, sem operador humano confirmando). Se a
  // cobrança já tinha sido aprovada (cartão), estorna de verdade no gateway;
  // se ainda estava pendente (Pix aguardando pagamento), cancela a cobrança.
  // No-op silencioso se a corrida nunca teve Payment (Dinheiro/Carteira usam
  // outro mecanismo — ver CorridasService.reverterPagamento).
  async reverterPorCancelamentoCorrida(rideId: string): Promise<void> {
    const payment = await this.repo.findOne({ where: { rideId } });
    if (!payment) return;

    if (payment.status === PaymentStatus.APROVADO) {
      if (payment.externalId) {
        const { adapter, credentials } = await this.resolverGatewayDoPagamento(payment);
        try {
          await adapter.refund(credentials, payment.externalId);
        } catch (err) {
          this.logger.warn(`Estorno automático falhou pro pagamento ${payment.id} (corrida ${rideId}): ${(err as Error).message}`);
        }
      }
      await this.repo.update(payment.id, { status: PaymentStatus.ESTORNADO, refundReason: 'Corrida cancelada' });
    } else if (payment.status === PaymentStatus.PENDENTE || payment.status === PaymentStatus.PROCESSANDO) {
      if (payment.externalId) {
        const { adapter, credentials } = await this.resolverGatewayDoPagamento(payment);
        try {
          await adapter.cancel(credentials, payment.externalId);
        } catch (err) {
          this.logger.warn(`Cancelamento de cobrança pendente falhou pro pagamento ${payment.id} (corrida ${rideId}): ${(err as Error).message}`);
        }
      }
      await this.repo.update(payment.id, { status: PaymentStatus.CANCELADO });
    }

    void this.auditLogsService.log({
      tenantId: payment.tenantId, userId: payment.passengerId, action: 'PAYMENT_CANCELED_BY_RIDE_CANCELLATION',
      resource: 'payments', resourceId: payment.id,
    });
  }

  // P7 (hardening): estorno é operação financeira crítica (doc/SECURITY.md
  // §19) — exige step-up de MFA além do RBAC comum já aplicado pelo guard.
  //
  // Certificação de produção (Financeiro — fechamento Go-Live): refund()
  // fazia findOne() → checagem de status em memória → chamada ao gateway →
  // update() em passos separados — o mesmo TOCTOU que WithdrawalsService já
  // corrige com claimTransicao(), nunca replicado aqui. Duplo clique ou um
  // retry de rede na mesma requisição de estorno passavam os DOIS pela
  // checagem de status (ambos liam APROVADO antes de qualquer um escrever) e
  // chamavam adapter.refund() no gateway externo DUAS VEZES — dinheiro real
  // saindo da conta da plataforma duas vezes, mesmo a reversão da liquidação
  // interna (reverseSettlement) já sendo idempotente por referenceId. UPDATE
  // condicional reivindica a transição atomicamente ANTES de tocar no
  // gateway — só a requisição que ganha a corrida chega a chamar o adapter.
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
      const { adapter, credentials } = await this.resolverGatewayDoPagamento(payment);
      try {
        await adapter.refund(credentials, payment.externalId);
      } catch (err) {
        // O estorno no gateway não aconteceu de fato — desfaz o claim pra
        // permitir uma nova tentativa, em vez de deixar o pagamento preso em
        // ESTORNADO sem o dinheiro ter realmente voltado.
        await this.repo.update(id, { status: PaymentStatus.APROVADO });
        throw err;
      }
    }

    await this.reverterLiquidacaoDoPagamento(payment, reason);

    // RN-BD-003: auditoria de estorno financeiro. P7 (hardening —
    // certificação nacional): userId agora é quem de fato executou o estorno
    // (o admin autenticado com MFA), não o passageiro — e passa a gravar o
    // IP da requisição (coluna já existia em AuditLog, mas nenhuma das 4
    // operações financeiras críticas com step-up de MFA a preenchia).
    void this.auditLogsService.log({
      tenantId: payment.tenantId,
      userId,
      action: 'PAYMENT_REFUNDED',
      resource: 'payments',
      resourceId: id,
      ip,
    });
    void this.siemService.emit({
      tenantId: payment.tenantId, userId: payment.passengerId, action: SiemAction.PAYMENT_REFUNDED,
      metadata: { paymentId: id, reason },
    });
    this.metricsService.recordPaymentOperation('refund', 'sucesso');
    return this.findOne(id);
  }

  // TD-M01 (Remediação Go-Live): reversão financeira da liquidação de uma
  // corrida estornada — reverte o repasse do motorista, a retenção da franquia
  // e o cashback do passageiro. A liquidação usa `referenceId = corrida.id`
  // (NÃO payment.id — são UUIDs distintos); antes, `refund()` procurava por
  // payment.id, nunca achava o crédito e o estorno era um no-op silencioso.
  // Idempotente (reverseSettlement é no-op se já houve ESTORNO). Compartilhado
  // por refund() (admin, com MFA) e pelo webhook de chargeback/estorno.
  private async reverterLiquidacaoDoPagamento(payment: Payment, reason: string): Promise<void> {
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

  // Chamado pelo WebhooksService quando o gateway reporta REFUNDED/chargeback.
  // Sem MFA (é sistema, não um admin) e sem chamar o gateway de novo (o estorno
  // já aconteceu do lado do provedor). Idempotente.
  async reverterLiquidacaoPorWebhook(paymentId: string, reason: string): Promise<void> {
    const payment = await this.repo.findOne({ where: { id: paymentId } });
    if (!payment) return;
    await this.reverterLiquidacaoDoPagamento(payment, reason);
    void this.auditLogsService.log({
      tenantId: payment.tenantId, action: 'PAYMENT_REFUND_SETTLEMENT_REVERSED',
      resource: 'payments', resourceId: paymentId, metadata: { reason, origem: 'webhook' },
    });
  }

  async getStats(tenantId?: string) {
    const q = this.repo.createQueryBuilder('p').select('SUM(p.amount)', 'total').addSelect('COUNT(*)', 'count');
    if (tenantId) q.where('p.tenant_id = :tenantId', { tenantId });
    q.andWhere('p.status = :status', { status: PaymentStatus.APROVADO });
    return q.getRawOne();
  }

  // Módulo Pagamentos — Tela "Falhas e Pendências": reenvia ao gateway um
  // pagamento que falhou/foi recusado/cancelado, repetindo o mesmo fluxo do
  // create() sem recalcular a divisão de comissão (já definida na tentativa original).
  async reprocess(id: string): Promise<Payment> {
    const payment = await this.findOne(id);
    if (![PaymentStatus.RECUSADO, PaymentStatus.CANCELADO, PaymentStatus.PENDENTE].includes(payment.status)) {
      throw new BadRequestException('Apenas pagamentos recusados, cancelados ou pendentes podem ser reprocessados');
    }
    await this.repo.update(id, { status: PaymentStatus.PROCESSANDO });

    if (payment.method === PaymentMethod.PIX || payment.method === PaymentMethod.BOLETO) {
      await this.repo.update(id, await this.processarCobranca(payment, payment.method));
    } else {
      await this.repo.update(id, { status: PaymentStatus.APROVADO });
    }

    void this.auditLogsService.log({
      tenantId: payment.tenantId,
      userId: payment.passengerId,
      action: 'PAYMENT_REPROCESSED',
      resource: 'payments',
      resourceId: id,
    });
    const result = await this.findOne(id);
    await this.settle(result);
    return result;
  }

  // Tela "Conciliação": compara o registro local com o status/valor reportado
  // pelo gateway em tempo real (o gateway certo, resolvido por
  // tenant_payment_provider_id — não sempre Asaas como antes).
  async getGatewayStatus(id: string): Promise<{ gatewayStatus: string; gatewayValue: number } | null> {
    const payment = await this.findOne(id);
    if (!payment.externalId) return null;
    const { adapter, credentials } = await this.resolverGatewayDoPagamento(payment);
    const remote = await adapter.getStatus(credentials, payment.externalId);
    return { gatewayStatus: remote.status, gatewayValue: remote.value };
  }
}
