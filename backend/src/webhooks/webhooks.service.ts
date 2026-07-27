import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';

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
    }
  }
}
