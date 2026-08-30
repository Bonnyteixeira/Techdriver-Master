import { Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'crypto';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, CreateSubscriptionParams, ChargeResult, WebhookResult,
} from '../interfaces/payment-provider.interface';
import { constantTimeEqual } from '../../common/utils/constant-time-equal.util';

// Adapter real do Mercado Pago (Payments API). Cartão de crédito/débito exige
// um token gerado pelo SDK client-side (Mercado Pago.js) que este backend
// administrativo não coleta — mesma limitação honesta que já existia na
// Asaas/PaymentsService pra cartão (nunca houve tokenização real no sistema,
// aprovação sempre foi imediata sem captura de dado de cartão).
@Injectable()
export class MercadoPagoAdapter implements IPaymentProvider {
  readonly code = 'MERCADO_PAGO';
  private readonly logger = new Logger(MercadoPagoAdapter.name);
  private readonly baseUrl = 'https://api.mercadopago.com';

  private async request<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown): Promise<T> {
    const token = credentials.accessToken?.trim();
    if (!token) {
      this.logger.warn(`[DRY-RUN] Mercado Pago sem accessToken configurado — ${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'pending' } as unknown as T;
    }
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Mercado Pago ${method} ${path} → ${res.status}: ${err}`);
    }
    return res.json() as Promise<T>;
  }

  private async createCharge(credentials: PaymentProviderCredentials, params: CreateChargeParams, paymentMethodId: 'pix' | 'bolbradesco'): Promise<ChargeResult> {
    const payment = await this.request<any>(credentials, 'POST', '/v1/payments', {
      transaction_amount: params.value,
      description: params.description,
      payment_method_id: paymentMethodId,
      date_of_expiration: params.dueDate ? new Date(`${params.dueDate}T23:59:59-03:00`).toISOString() : undefined,
      external_reference: params.externalReference,
      payer: {
        email: params.customerEmail || 'sem-email@techdriver.local',
        first_name: params.customerName,
        identification: params.customerDocument ? { type: params.customerDocument.length > 11 ? 'CNPJ' : 'CPF', number: params.customerDocument } : undefined,
      },
    });

    const result: ChargeResult = { externalId: String(payment.id), status: payment.status };
    if (paymentMethodId === 'pix') {
      result.pixQrCode = payment.point_of_interaction?.transaction_data?.qr_code_base64 ?? 'dry_run_qr_base64';
      result.pixPayload = payment.point_of_interaction?.transaction_data?.qr_code ?? `00020126360014br.gov.bcb.pix0114dry_${payment.id}`;
    }
    if (paymentMethodId === 'bolbradesco') {
      result.boletoUrl = payment.transaction_details?.external_resource_url ?? `https://mercadopago.com/dry-run/${payment.id}`;
      result.boletoLinhaDigitavel = payment.barcode?.content ?? '00000000000000000000000000000000000000000';
    }
    return result;
  }

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createCharge(credentials, params, 'pix');
  }

  // Sem token de cartão tokenizado disponível neste fluxo — mantém o mesmo
  // comportamento honesto já usado pra cartão no resto do sistema (não finge
  // uma cobrança real de cartão; PaymentsService trata esse método fora do
  // router, aprovação imediata sem gateway, igual sempre foi).
  async createCreditCard(): Promise<ChargeResult> {
    throw new Error('Mercado Pago: cobrança de cartão requer token gerado pelo SDK client-side (Mercado Pago.js), não coletado por este painel administrativo.');
  }

  async createDebitCard(): Promise<ChargeResult> {
    throw new Error('Mercado Pago: cobrança de cartão requer token gerado pelo SDK client-side (Mercado Pago.js), não coletado por este painel administrativo.');
  }

  createBoleto(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createCharge(credentials, params, 'bolbradesco');
  }

  async createSubscription(credentials: PaymentProviderCredentials, params: CreateSubscriptionParams): Promise<ChargeResult> {
    const preapproval = await this.request<any>(credentials, 'POST', '/preapproval', {
      reason: params.description ?? 'Assinatura TechDriver',
      external_reference: params.externalReference,
      payer_email: params.customerEmail,
      auto_recurring: {
        frequency: params.cycle === 'WEEKLY' ? 1 : 1,
        frequency_type: params.cycle === 'WEEKLY' ? 'weeks' : 'months',
        transaction_amount: params.value,
        currency_id: 'BRL',
      },
      back_url: 'https://techdriver.local',
      status: 'pending',
    });
    return { externalId: String(preapproval.id), status: preapproval.status };
  }

  async getStatus(credentials: PaymentProviderCredentials, externalId: string) {
    const payment = await this.request<any>(credentials, 'GET', `/v1/payments/${externalId}`);
    return { status: payment.status, value: Number(payment.transaction_amount) };
  }

  async refund(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status?: string }>(credentials, 'POST', `/v1/payments/${externalId}/refunds`);
    return { status: result?.status ?? 'refunded' };
  }

  async cancel(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status: string }>(credentials, 'PUT', `/v1/payments/${externalId}`, { status: 'cancelled' });
    return { status: result.status };
  }

  // Formato documentado do Mercado Pago: header `x-signature` = "ts=<ts>,v1=<hash>",
  // manifest = "id:{data.id};request-id:{x-request-id};ts:{ts};", hash =
  // HMAC-SHA256(manifest, webhookSecret). `signature` aqui já vem pré-formatado
  // como "x-signature|x-request-id|data.id" pelo controller (os 3 valores que
  // o cálculo precisa, indisponíveis só com a assinatura crua).
  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean {
    if (!credentials.webhookSecret || !signature) return false;
    const [xSignature, xRequestId, dataId] = signature.split('|');
    if (!xSignature) return false;
    const parts = Object.fromEntries(xSignature.split(',').map((p) => p.trim().split('=')));
    if (!parts.ts || !parts.v1) return false;
    const manifest = `id:${dataId};request-id:${xRequestId};ts:${parts.ts};`;
    const expected = createHmac('sha256', credentials.webhookSecret).update(manifest).digest('hex');
    return constantTimeEqual(parts.v1, expected);
  }

  processWebhook(payload: any): WebhookResult | null {
    if (payload?.type !== 'payment' || !payload?.data?.id) return null;
    // Mercado Pago só manda o id no webhook — o status real precisa de um GET
    // em /v1/payments/{id} (feito pelo WebhooksService antes de chamar isto,
    // que já resolve e injeta `status`/`external_reference` no payload aqui).
    const statusMap: Record<string, WebhookResult['status']> = {
      approved: 'APROVADO', pending: 'PENDENTE', in_process: 'PENDENTE',
      rejected: 'RECUSADO', refunded: 'ESTORNADO', cancelled: 'CANCELADO', charged_back: 'ESTORNADO',
    };
    const status = statusMap[payload.status];
    if (!status) return null;
    return { externalId: String(payload.data.id), externalReference: payload.external_reference, status };
  }
}
