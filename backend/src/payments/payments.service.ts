import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, PaymentMethod, PaymentStatus } from './entities/payment.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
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

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly repo: Repository<Payment>,
    private readonly auditLogsService: AuditLogsService,
    private readonly billingPlansService: BillingPlansService,
    private readonly siemService: SiemService,
    private readonly paymentRouterService: PaymentRouterService,
    private readonly asaasAdapter: AsaasAdapter,
    private readonly providerRegistry: PaymentProviderRegistry,
    private readonly passageirosService: PassageirosService,
  ) {}

  async create(dto: CreatePaymentDto): Promise<Payment> {
    const existing = await this.repo.findOne({ where: { rideId: dto.rideId } });
    if (existing) throw new BadRequestException('Pagamento já registrado para esta corrida');
    // RN-MON-001/002: divisão dinâmica pelo BillingPlan do tenant
    const { comissaoPlataforma: platformFee, valorMotorista: driverAmount } =
      await this.billingPlansService.calculateCommission(dto.tenantId, dto.amount);

    const payment = this.repo.create({ ...dto, platformFee, driverAmount, status: PaymentStatus.PROCESSANDO });
    const saved = await this.repo.save(payment);

    if (dto.method === PaymentMethod.PIX || dto.method === PaymentMethod.BOLETO) {
      await this.repo.update(saved.id, await this.processarCobranca(saved, dto.method));
    } else {
      await this.repo.update(saved.id, { status: PaymentStatus.APROVADO });
    }

    // RN-BD-003: auditoria de movimentação financeira
    void this.auditLogsService.log({
      tenantId: dto.tenantId,
      userId: dto.passengerId,
      action: 'PAYMENT_PROCESSED',
      resource: 'payments',
      resourceId: saved.id,
    });
    void this.siemService.emit({
      tenantId: dto.tenantId, userId: dto.passengerId, action: SiemAction.PAYMENT_PROCESSED,
      metadata: { paymentId: saved.id, amount: dto.amount, method: dto.method },
    });
    return this.findOne(saved.id);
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
          status: method === PaymentMethod.PIX ? PaymentStatus.APROVADO : PaymentStatus.PENDENTE,
        };
      } catch (err) {
        lastError = err as Error;
        this.logger.warn(`Gateway ${candidate.adapter.code} falhou pra ${ContextoNegocio.CORRIDA}/${metodoPagamento} (tenant ${payment.tenantId}): ${lastError.message}`);
      }
    }
    throw lastError ?? new BadRequestException('Nenhum gateway de pagamento disponível para esta operação');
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

  async refund(id: string, reason: string): Promise<Payment> {
    const payment = await this.findOne(id);
    if (payment.status !== PaymentStatus.APROVADO) {
      throw new BadRequestException('Apenas pagamentos aprovados podem ser estornados');
    }
    if (payment.externalId) {
      const { adapter, credentials } = await this.resolverGatewayDoPagamento(payment);
      await adapter.refund(credentials, payment.externalId);
    }
    await this.repo.update(id, { status: PaymentStatus.ESTORNADO, refundReason: reason });
    // RN-BD-003: auditoria de estorno financeiro
    void this.auditLogsService.log({
      tenantId: payment.tenantId,
      userId: payment.passengerId,
      action: 'PAYMENT_REFUNDED',
      resource: 'payments',
      resourceId: id,
    });
    void this.siemService.emit({
      tenantId: payment.tenantId, userId: payment.passengerId, action: SiemAction.PAYMENT_REFUNDED,
      metadata: { paymentId: id, reason },
    });
    return this.findOne(id);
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
    return this.findOne(id);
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
