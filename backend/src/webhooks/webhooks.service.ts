import { Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';
import { PaymentProviderRegistry } from '../payment-providers/payment-provider.registry';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { PaymentsService } from '../payments/payments.service';

export const GATEWAY_LAST_WEBHOOK_KEY = 'GATEWAY_LAST_WEBHOOK_ASAAS';

export interface AsaasWebhookPayload {
  event: string;
  payment?: {
    id: string;
    status: string;
    value: number;
    netValue: number;
    externalReference?: string;
  };
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Setting)
    private readonly settingsRepo: Repository<Setting>,
    private readonly providerRegistry: PaymentProviderRegistry,
    private readonly paymentRouterService: PaymentRouterService,
    private readonly paymentsService: PaymentsService,
  ) {}

  // Escrita interna do sistema (disparada pelo próprio Asaas, não por um
  // usuário) — grava direto no repositório em vez de SettingsService.upsertMany(),
  // que exige role MASTER_ADMIN/SUPER_ADMIN pra escopo global (guard certo pra
  // escrita vinda do painel, não se aplica aqui). Usado pela tela de Gateways
  // pra mostrar "última conexão" real em vez de um horário fictício.
  private async registrarUltimoWebhook(): Promise<void> {
    const existing = await this.settingsRepo.findOne({ where: { tenantId: IsNull(), key: GATEWAY_LAST_WEBHOOK_KEY } });
    const value = new Date().toISOString();
    if (existing) {
      await this.settingsRepo.update(existing.id, { value });
    } else {
      await this.settingsRepo.save(this.settingsRepo.create({ tenantId: null, key: GATEWAY_LAST_WEBHOOK_KEY, value }));
    }
  }

  async handleAsaas(payload: AsaasWebhookPayload): Promise<void> {
    this.logger.log(`Asaas webhook recebido: ${payload.event}`);
    void this.registrarUltimoWebhook();

    if (!payload.payment) return;

    const { id: asaasId, status, externalReference } = payload.payment;

    const payment = externalReference
      ? await this.paymentRepo.findOne({ where: { id: externalReference } })
      : await this.paymentRepo.findOne({ where: { asaasPaymentId: asaasId } });

    if (!payment) {
      this.logger.warn(`Pagamento não encontrado para Asaas ID: ${asaasId}`);
      return;
    }

    const statusMap: Record<string, PaymentStatus> = {
      CONFIRMED: PaymentStatus.APROVADO,
      RECEIVED: PaymentStatus.APROVADO,
      PAYMENT_APPROVED: PaymentStatus.APROVADO,
      OVERDUE: PaymentStatus.PENDENTE,
      REFUNDED: PaymentStatus.ESTORNADO,
      REFUND_REQUESTED: PaymentStatus.ESTORNADO,
      CANCELLED: PaymentStatus.CANCELADO,
      PAYMENT_DELETED: PaymentStatus.CANCELADO,
    };

    const newStatus = statusMap[status];
    if (newStatus && newStatus !== payment.status) {
      await this.paymentRepo.update(payment.id, { status: newStatus });
      this.logger.log(`Pagamento ${payment.id} → ${newStatus}`);
      // Financial Settlement Engine: webhook é o único jeito de um PIX/boleto
      // pendente virar APROVADO de forma assíncrona — sem este gatilho, o
      // pagamento fica marcado como aprovado no banco mas a carteira do
      // motorista/franquia nunca é creditada.
      if (newStatus === PaymentStatus.APROVADO) {
        await this.paymentsService.settleIfApproved(payment.id);
      }
    }
  }

  // Arquitetura multi-gateway: URL de callback embute qual tenant_payment_provider
  // recebeu o evento (`urlCallback` gerado na tela de Gateways), então não
  // precisa adivinhar a credencial certa pra validar a assinatura — resolve
  // direto pela linha. Mercado Pago só manda {type,data.id} no corpo — busca o
  // pagamento real via GET antes de extrair status (Asaas já manda tudo no corpo).
  async handleProvider(tenantPaymentProviderId: string, rawPayload: unknown, signatureHeader: string | undefined): Promise<void> {
    void this.registrarUltimoWebhook();

    const provider = await this.paymentRouterService.findProviderById(tenantPaymentProviderId);
    if (!provider) throw new NotFoundException('Gateway não encontrado para este callback');

    const adapter = this.providerRegistry.get(provider.fornecedor);
    if (!adapter) throw new NotFoundException(`Provedor "${provider.fornecedor}" sem adapter registrado`);

    const credentials = {
      ambiente: provider.ambiente, publicKey: provider.publicKey, secretKey: provider.secretKey,
      accessToken: provider.accessToken, webhookSecret: provider.webhookSecret,
      certificado: provider.certificado, chavePix: provider.chavePix,
    };

    if (!adapter.validateWebhook(credentials, signatureHeader)) {
      throw new UnauthorizedException('Assinatura de webhook inválida');
    }

    let payload = rawPayload as any;
    if (provider.fornecedor === 'MERCADO_PAGO' && payload?.type === 'payment' && payload?.data?.id) {
      const remote = await adapter.getStatus(credentials, String(payload.data.id));
      payload = { ...payload, status: remote.status, external_reference: payload.external_reference };
    }

    const result = adapter.processWebhook(payload);
    if (!result || result.status === 'IGNORAR') return;

    const payment = result.externalReference
      ? await this.paymentRepo.findOne({ where: { id: result.externalReference } })
      : await this.paymentRepo.findOne({ where: { externalId: result.externalId } });

    if (!payment) {
      this.logger.warn(`Pagamento não encontrado para o callback do gateway ${provider.fornecedor} (${provider.nome}) — external id ${result.externalId}`);
      return;
    }

    if (result.status !== payment.status) {
      await this.paymentRepo.update(payment.id, { status: result.status as PaymentStatus });
      this.logger.log(`Pagamento ${payment.id} → ${result.status} (via ${provider.fornecedor})`);
      if (result.status === PaymentStatus.APROVADO) {
        await this.paymentsService.settleIfApproved(payment.id);
      }
    }
  }
}
