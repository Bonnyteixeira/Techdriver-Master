import { Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, CreateSubscriptionParams, ChargeResult, WebhookResult,
} from '../interfaces/payment-provider.interface';

// Adapter real do Stripe — API usa corpo form-urlencoded (não JSON) e chaves
// aninhadas via colchetes (`payment_method_data[type]`), diferente de todo
// resto do sistema. PIX/boleto suportados nativamente pra contas Brasil via
// PaymentIntents; cartão exige token gerado client-side (Stripe.js), mesma
// limitação honesta já usada em MercadoPagoAdapter/PagarmeAdapter.
@Injectable()
export class StripeAdapter implements IPaymentProvider {
  readonly code = 'STRIPE';
  private readonly logger = new Logger(StripeAdapter.name);
  private readonly baseUrl = 'https://api.stripe.com/v1';

  private async request<T>(credentials: PaymentProviderCredentials, method: string, path: string, params?: Record<string, string>): Promise<T> {
    const key = credentials.secretKey?.trim();
    if (!key) {
      this.logger.warn(`[DRY-RUN] Stripe sem secretKey configurada — ${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'requires_payment_method' } as unknown as T;
    }
    const body = params ? new URLSearchParams(params).toString() : undefined;
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Bearer ${key}` },
      body: method === 'GET' ? undefined : body,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Stripe ${method} ${path} → ${res.status}: ${err}`);
    }
    return res.json() as Promise<T>;
  }

  private async createIntent(credentials: PaymentProviderCredentials, params: CreateChargeParams, method: 'pix' | 'boleto'): Promise<ChargeResult> {
    const document = params.customerDocument?.replace(/\D/g, '');
    const body: Record<string, string> = {
      amount: String(Math.round(params.value * 100)),
      currency: 'brl',
      confirm: 'true',
      'payment_method_types[]': method,
      'payment_method_data[type]': method,
      'metadata[external_reference]': params.externalReference,
      description: params.description ?? 'Corrida TechDriver',
    };
    if (method === 'pix') {
      body['payment_method_options[pix][expires_after_seconds]'] = '3600';
    } else {
      body['payment_method_data[billing_details][name]'] = params.customerName;
      body['payment_method_data[billing_details][email]'] = params.customerEmail || 'sem-email@techdriver.local';
      body['payment_method_data[billing_details][address][country]'] = 'BR';
      if (document) body['payment_method_data[boleto][tax_id]'] = document;
    }

    const intent = await this.request<any>(credentials, 'POST', '/payment_intents', body);
    const result: ChargeResult = { externalId: intent.id, status: intent.status };
    const nextAction = intent.next_action;
    if (method === 'pix') {
      result.pixQrCode = nextAction?.pix_display_qr_code?.image_url_png ?? 'dry_run_qr_base64';
      result.pixPayload = nextAction?.pix_display_qr_code?.data ?? `00020126360014br.gov.bcb.pix0114dry_${intent.id}`;
    } else {
      result.boletoUrl = nextAction?.boleto_display_details?.hosted_voucher_url ?? `https://stripe.com/dry-run/${intent.id}`;
      result.boletoLinhaDigitavel = nextAction?.boleto_display_details?.number ?? '00000.00000 00000.000000 00000.000000 0 00000000000000';
    }
    return result;
  }

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createIntent(credentials, params, 'pix');
  }

  // PaymentIntent com payment_method_data[type]=card exige um token de cartão
  // gerado pelo Stripe.js (client-side) — não coletado por este painel
  // administrativo, mesma limitação honesta do resto do sistema.
  async createCreditCard(): Promise<ChargeResult> {
    throw new Error('Stripe: cobrança de cartão requer token gerado pelo Stripe.js (client-side), não coletado por este painel administrativo.');
  }

  async createDebitCard(): Promise<ChargeResult> {
    throw new Error('Stripe: cobrança de cartão requer token gerado pelo Stripe.js (client-side), não coletado por este painel administrativo.');
  }

  createBoleto(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createIntent(credentials, params, 'boleto');
  }

  // Sem token de cartão, cobrança recorrente automática não é viável — assina
  // com collection_method=send_invoice (Stripe manda fatura por e-mail com um
  // link de pagamento hospedado a cada ciclo, sem exigir cartão salvo), mesmo
  // espírito do preapproval pendente do MercadoPagoAdapter.
  async createSubscription(credentials: PaymentProviderCredentials, params: CreateSubscriptionParams): Promise<ChargeResult> {
    const customer = await this.request<any>(credentials, 'POST', '/customers', {
      name: params.customerName,
      email: params.customerEmail || 'sem-email@techdriver.local',
      'metadata[external_reference]': params.externalReference,
    });
    const subscription = await this.request<any>(credentials, 'POST', '/subscriptions', {
      customer: customer.id,
      collection_method: 'send_invoice',
      days_until_due: '3',
      'items[0][price_data][currency]': 'brl',
      'items[0][price_data][unit_amount]': String(Math.round(params.value * 100)),
      'items[0][price_data][recurring][interval]': params.cycle === 'WEEKLY' ? 'week' : 'month',
      'items[0][price_data][product_data][name]': params.description ?? 'Assinatura TechDriver',
      'metadata[external_reference]': params.externalReference,
    });
    return { externalId: subscription.id, status: subscription.status };
  }

  async getStatus(credentials: PaymentProviderCredentials, externalId: string) {
    const intent = await this.request<any>(credentials, 'GET', `/payment_intents/${externalId}`);
    return { status: intent.status, value: Number(intent.amount) / 100 };
  }

  async refund(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status: string }>(credentials, 'POST', '/refunds', { payment_intent: externalId });
    return { status: result?.status ?? 'succeeded' };
  }

  async cancel(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status: string }>(credentials, 'POST', `/payment_intents/${externalId}/cancel`);
    return { status: result?.status ?? 'canceled' };
  }

  // Stripe assina com header `Stripe-Signature` = "t=<timestamp>,v1=<hash>[,v0=...]",
  // hash = HMAC-SHA256("<timestamp>.<rawBody>", webhookSecret) — precisa dos
  // bytes exatos do corpo, não do JSON reparseado. `signature` chega como
  // "Stripe-Signature|rawBody" (montado pelo WebhooksController). Seguindo a
  // recomendação oficial (docs.stripe.com/webhooks/signatures): comparação em
  // tempo constante (evita timing attack) e tolerância de 5min no timestamp
  // (evita replay de um payload capturado antigo).
  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean {
    if (!credentials.webhookSecret || !signature) return false;
    const [header, rawBody] = signature.split('|', 2);
    if (!header || rawBody === undefined) return false;
    const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=')));
    if (!parts.t || !parts.v1) return false;

    const toleranciaSegundos = 300;
    const timestamp = Number(parts.t);
    if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > toleranciaSegundos) return false;

    const expected = createHmac('sha256', credentials.webhookSecret).update(`${parts.t}.${rawBody}`).digest('hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    const receivedBuf = Buffer.from(parts.v1, 'hex');
    if (expectedBuf.length !== receivedBuf.length) return false;
    return timingSafeEqual(expectedBuf, receivedBuf);
  }

  processWebhook(payload: any): WebhookResult | null {
    const object = payload?.data?.object;
    if (!object?.id) return null;
    const statusMap: Record<string, WebhookResult['status']> = {
      'payment_intent.succeeded': 'APROVADO',
      'payment_intent.processing': 'PENDENTE',
      'payment_intent.payment_failed': 'RECUSADO',
      'payment_intent.canceled': 'CANCELADO',
      'charge.refunded': 'ESTORNADO',
      'charge.dispute.created': 'ESTORNADO',
    };
    const status = statusMap[payload?.type];
    if (!status) return null;
    return { externalId: object.id, externalReference: object.metadata?.external_reference, status };
  }
}
