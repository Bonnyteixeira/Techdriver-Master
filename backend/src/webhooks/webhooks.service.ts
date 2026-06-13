import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';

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
  ) {}

  async handleAsaas(payload: AsaasWebhookPayload): Promise<void> {
    this.logger.log(`Asaas webhook recebido: ${payload.event}`);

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
