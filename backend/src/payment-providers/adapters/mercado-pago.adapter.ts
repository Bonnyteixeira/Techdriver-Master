import { Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'crypto';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, CreateSubscriptionParams, ChargeResult, WebhookResult,
  CapacidadesGateway, StatusGateway, EstornoOpcoes, SituacaoGateway, GatewayConfiguracaoError,
} from '../interfaces/payment-provider.interface';
import { constantTimeEqual } from '../../common/utils/constant-time-equal.util';
import { erroDaResposta, exigirCredencialOuDryRun, fetchGateway } from '../utils/gateway-http.util';

// Adapter real do Mercado Pago (Payments API). D3 — gateway Pix recomendado
// para validar primeiro: webhook assinado (HMAC `x-signature`, com tolerância
// de timestamp contra replay) E confirmação por consulta (`getStatus`),
// expiração do Pix em minutos (`date_of_expiration` com hora), idempotência
// (`X-Idempotency-Key`) e devolução parcial. Cartão (GAP-03) exige o Card
// Payment Brick/SDK client-side — capacidade declarada ausente.
@Injectable()
export class MercadoPagoAdapter implements IPaymentProvider {
  readonly code = 'MERCADO_PAGO';
  private readonly logger = new Logger(MercadoPagoAdapter.name);
  private readonly baseUrl = 'https://api.mercadopago.com';

  capacidades(): CapacidadesGateway {
    return {
      pix: true, boleto: true, tokenizacaoCliente: false, cartaoSalvo: false, preAutorizacao: false,
      capturaParcial: false, estornoParcial: true, webhookAssinado: true, idempotencia: true, expiracaoPixMinutos: true,
    };
  }

  private async request<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
    const token = credentials.accessToken?.trim();
    if (!token) {
      exigirCredencialOuDryRun(this.logger, 'Mercado Pago', `${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'pending', dryRun: true } as unknown as T;
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    // RN-051 / CAP-06 — mesma chave = mesma cobrança no Mercado Pago.
    if (idempotencyKey && method === 'POST') headers['X-Idempotency-Key'] = idempotencyKey;
    const res = await fetchGateway('Mercado Pago', `${this.baseUrl}${path}`, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw await erroDaResposta('Mercado Pago', method, path, res);
    return res.json() as Promise<T>;
  }

  // CAP-14 — Pix vence em minutos (`expiraEmMinutos`), não no fim do dia.
  private expiracao(params: CreateChargeParams, paymentMethodId: 'pix' | 'bolbradesco'): string | undefined {
    if (paymentMethodId === 'pix' && params.expiraEmMinutos) {
      return new Date(Date.now() + params.expiraEmMinutos * 60_000).toISOString();
    }
    return params.dueDate ? new Date(`${params.dueDate}T23:59:59-03:00`).toISOString() : undefined;
  }

  private async createCharge(credentials: PaymentProviderCredentials, params: CreateChargeParams, paymentMethodId: 'pix' | 'bolbradesco'): Promise<ChargeResult> {
    const payment = await this.request<any>(credentials, 'POST', '/v1/payments', {
      transaction_amount: params.value,
      description: params.description,
      payment_method_id: paymentMethodId,
      date_of_expiration: this.expiracao(params, paymentMethodId),
      external_reference: params.externalReference,
      payer: {
        email: params.customerEmail || 'sem-email@techdriver.local',
        first_name: params.customerName,
        identification: params.customerDocument ? { type: params.customerDocument.length > 11 ? 'CNPJ' : 'CPF', number: params.customerDocument } : undefined,
      },
    }, params.idempotencyKey);

    // Dado fictício só em dry-run (fora de produção); com credencial real,
    // campo ausente fica ausente — nunca um QR inventado.
    const dry = payment.dryRun === true;
    const result: ChargeResult = { externalId: String(payment.id), status: payment.status };
    if (paymentMethodId === 'pix') {
      result.pixQrCode = payment.point_of_interaction?.transaction_data?.qr_code_base64 ?? (dry ? 'dry_run_qr_base64' : undefined);
      result.pixPayload = payment.point_of_interaction?.transaction_data?.qr_code ?? (dry ? `00020126360014br.gov.bcb.pix0114dry_${payment.id}` : undefined);
    }
    if (paymentMethodId === 'bolbradesco') {
      result.boletoUrl = payment.transaction_details?.external_resource_url ?? (dry ? `https://mercadopago.com/dry-run/${payment.id}` : undefined);
      result.boletoLinhaDigitavel = payment.transaction_details?.digitable_line ?? payment.barcode?.content ?? (dry ? '00000000000000000000000000000000000000000' : undefined);
    }
    return result;
  }

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createCharge(credentials, params, 'pix');
  }

  // GAP-03 — cartão exige token gerado pelo SDK client-side (Card Payment
  // Brick / Mercado Pago.js); capacidade `cartaoSalvo` declarada ausente.
  async createCreditCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Mercado Pago: cobrança de cartão requer token gerado pelo SDK client-side (Mercado Pago.js) — GAP-03.');
  }

  async createDebitCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Mercado Pago: cobrança de cartão requer token gerado pelo SDK client-side (Mercado Pago.js) — GAP-03.');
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
    }, params.idempotencyKey);
    return { externalId: String(preapproval.id), status: preapproval.status };
  }

  private static readonly SITUACAO: Record<string, SituacaoGateway> = {
    approved: 'APROVADO', authorized: 'AUTORIZADO', pending: 'PENDENTE', in_process: 'PENDENTE', in_mediation: 'PENDENTE',
    rejected: 'RECUSADO', refunded: 'ESTORNADO', cancelled: 'CANCELADO', charged_back: 'ESTORNADO',
  };

  async getStatus(credentials: PaymentProviderCredentials, externalId: string): Promise<StatusGateway> {
    const payment = await this.request<any>(credentials, 'GET', `/v1/payments/${externalId}`);
    const valorEstornado = Number(payment.transaction_amount_refunded ?? 0);
    let situacao = MercadoPagoAdapter.SITUACAO[payment.status];
    if (situacao === 'APROVADO' && valorEstornado > 0) situacao = 'ESTORNADO_PARCIAL';
    return { status: payment.status, value: Number(payment.transaction_amount), situacao };
  }

  // CAP-05 — `amount` devolve só parte; sem valor, o total.
  async refund(credentials: PaymentProviderCredentials, externalId: string, opcoes?: EstornoOpcoes) {
    const result = await this.request<{ status?: string }>(credentials, 'POST', `/v1/payments/${externalId}/refunds`,
      opcoes?.valor != null ? { amount: Number(opcoes.valor.toFixed(2)) } : undefined, opcoes?.idempotencyKey);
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
  // CAP-12 — anti-replay: `ts` fora da janela de 10 min é recusado (o MP manda
  // em ms ou em s conforme a versão — os dois são aceitos).
  static readonly TOLERANCIA_WEBHOOK_SEG = 600;

  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean {
    if (!credentials.webhookSecret || !signature) return false;
    const [xSignature, xRequestId, dataId] = signature.split('|');
    if (!xSignature) return false;
    const parts = Object.fromEntries(xSignature.split(',').map((p) => p.trim().split('=')));
    if (!parts.ts || !parts.v1) return false;
    const tsNum = Number(parts.ts);
    if (!Number.isFinite(tsNum)) return false;
    const tsSeg = tsNum > 1e12 ? tsNum / 1000 : tsNum;
    if (Math.abs(Date.now() / 1000 - tsSeg) > MercadoPagoAdapter.TOLERANCIA_WEBHOOK_SEG) return false;
    const manifest = `id:${dataId};request-id:${xRequestId};ts:${parts.ts};`;
    const expected = createHmac('sha256', credentials.webhookSecret).update(manifest).digest('hex');
    return constantTimeEqual(parts.v1, expected);
  }

  processWebhook(payload: any): WebhookResult | null {
    if (payload?.type !== 'payment' || !payload?.data?.id) return null;
    // Mercado Pago só manda o id no webhook — o status real precisa de um GET
    // em /v1/payments/{id} (feito pelo WebhooksService antes de chamar isto,
    // que já resolve e injeta `status`/`situacao` no payload aqui).
    const status = (payload.situacao as SituacaoGateway | undefined) ?? MercadoPagoAdapter.SITUACAO[payload.status];
    if (!status) return null;
    return {
      externalId: String(payload.data.id), externalReference: payload.external_reference, status,
      eventId: payload.id != null ? String(payload.id) : undefined,
    };
  }
}
