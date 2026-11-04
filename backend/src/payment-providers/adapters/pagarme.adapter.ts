import { Injectable, Logger } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, CreateSubscriptionParams, ChargeResult, WebhookResult,
  CapacidadesGateway, StatusGateway, EstornoOpcoes, SituacaoGateway, GatewayConfiguracaoError, CapacidadeAusenteError,
} from '../interfaces/payment-provider.interface';
import { erroDaResposta, exigirCredencialOuDryRun, fetchGateway } from '../utils/gateway-http.util';

// Adapter real da Pagar.me (Orders API v5) — autentica com Basic auth usando a
// secretKey como usuário e senha vazia (padrão da API v5, igual usado em
// IntegrationsService.testGateway pro teste de conectividade da tela de
// Gateways). Um "order" pode ter vários "payments"; aqui sempre 1:1 com a
// cobrança (mesmo padrão de granularidade da Asaas/Mercado Pago no sistema).
@Injectable()
export class PagarmeAdapter implements IPaymentProvider {
  readonly code = 'PAGARME';
  private readonly logger = new Logger(PagarmeAdapter.name);
  private readonly baseUrl = 'https://api.pagar.me/core/v5';

  // GAP-04 — cartão (tokenização com chave pública `tokenizecard.js`) e
  // pré-autorização (`auth_only`) ainda não implementados; webhook só com
  // Basic Auth da URL (não assinado → confirmação por consulta, CAP-12).
  capacidades(): CapacidadesGateway {
    return {
      pix: true, boleto: true, tokenizacaoCliente: false, cartaoSalvo: false, preAutorizacao: false,
      capturaParcial: false, estornoParcial: false, webhookAssinado: false, idempotencia: false, expiracaoPixMinutos: true,
    };
  }

  private async request<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown): Promise<T> {
    const key = credentials.secretKey?.trim();
    if (!key) {
      exigirCredencialOuDryRun(this.logger, 'Pagar.me', `${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'pending', dryRun: true } as unknown as T;
    }
    const auth = Buffer.from(`${key}:`).toString('base64');
    const res = await fetchGateway('Pagar.me', `${this.baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw await erroDaResposta('Pagar.me', method, path, res);
    return res.json() as Promise<T>;
  }

  private customerPayload(params: CreateChargeParams) {
    const document = params.customerDocument?.replace(/\D/g, '');
    return {
      name: params.customerName,
      email: params.customerEmail || 'sem-email@techdriver.local',
      document,
      type: document && document.length > 11 ? 'company' : 'individual',
    };
  }

  private async createOrder(credentials: PaymentProviderCredentials, params: CreateChargeParams, paymentMethod: 'pix' | 'boleto' | 'credit_card' | 'debit_card'): Promise<ChargeResult> {
    const paymentConfig: Record<string, unknown> =
      paymentMethod === 'pix'
        ? { pix: { expires_in: Math.max(60, Math.round((params.expiraEmMinutos ?? 60) * 60)) } }
        : { boleto: { due_at: `${params.dueDate}T23:59:59Z`, instructions: params.description } };

    const order = await this.request<any>(credentials, 'POST', '/orders', {
      code: params.externalReference,
      items: [{ amount: Math.round(params.value * 100), description: params.description ?? 'Corrida TechDriver', quantity: 1 }],
      customer: this.customerPayload(params),
      payments: [{ payment_method: paymentMethod, [paymentMethod]: paymentConfig[paymentMethod] }],
    });

    const charge = order.charges?.[0];
    const result: ChargeResult = { externalId: charge?.id ?? order.id, status: charge?.status ?? order.status };
    const transaction = charge?.last_transaction;
    const dry = order.dryRun === true;
    if (paymentMethod === 'pix') {
      result.pixQrCode = transaction?.qr_code_url ?? (dry ? 'dry_run_qr_base64' : undefined);
      result.pixPayload = transaction?.qr_code ?? (dry ? `00020126360014br.gov.bcb.pix0114dry_${result.externalId}` : undefined);
    }
    if (paymentMethod === 'boleto') {
      result.boletoUrl = transaction?.url ?? (dry ? `https://api.pagar.me/dry-run/${result.externalId}` : undefined);
      result.boletoLinhaDigitavel = transaction?.line ?? (dry ? '00000.00000 00000.000000 00000.000000 0 00000000000000' : undefined);
    }
    return result;
  }

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createOrder(credentials, params, 'pix');
  }

  // Cartão via Orders API exige card_id/token gerado client-side (pagarme.js)
  // — não coletado por este painel administrativo, mesma limitação honesta já
  // usada em MercadoPagoAdapter pra cartão.
  async createCreditCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Pagar.me: cobrança de cartão requer token gerado pelo SDK client-side (pagarme.js) — GAP-04.');
  }

  async createDebitCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Pagar.me: cobrança de cartão requer token gerado pelo SDK client-side (pagarme.js) — GAP-04.');
  }

  createBoleto(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createOrder(credentials, params, 'boleto');
  }

  async createSubscription(credentials: PaymentProviderCredentials, params: CreateSubscriptionParams): Promise<ChargeResult> {
    const subscription = await this.request<any>(credentials, 'POST', '/subscriptions', {
      code: params.externalReference,
      payment_method: 'boleto',
      interval: params.cycle === 'WEEKLY' ? 'week' : 'month',
      interval_count: 1,
      billing_type: 'prepaid',
      customer: this.customerPayload(params),
      items: [{ description: params.description ?? 'Assinatura TechDriver', quantity: 1, pricing_scheme: { price: Math.round(params.value * 100) } }],
    });
    return { externalId: subscription.id, status: subscription.status };
  }

  private static readonly SITUACAO: Record<string, SituacaoGateway> = {
    paid: 'APROVADO', overpaid: 'APROVADO', pending: 'PENDENTE', processing: 'PENDENTE',
    failed: 'RECUSADO', canceled: 'CANCELADO', chargedback: 'ESTORNADO',
  };

  async getStatus(credentials: PaymentProviderCredentials, externalId: string): Promise<StatusGateway> {
    const charge = await this.request<any>(credentials, 'GET', `/charges/${externalId}`);
    return { status: charge.status, value: Number(charge.amount) / 100, situacao: PagarmeAdapter.SITUACAO[charge.status] };
  }

  async refund(credentials: PaymentProviderCredentials, externalId: string, opcoes?: EstornoOpcoes) {
    if (opcoes?.valor != null) throw new CapacidadeAusenteError(this.code, 'estornoParcial');
    const result = await this.request<{ status: string }>(credentials, 'DELETE', `/charges/${externalId}`);
    return { status: result?.status ?? 'canceled' };
  }

  async cancel(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status: string }>(credentials, 'DELETE', `/charges/${externalId}`);
    return { status: result?.status ?? 'canceled' };
  }

  // TD-A10 (Remediação Go-Live): antes retornava `true` incondicionalmente —
  // qualquer POST na URL `/webhooks/pagarme/<uuid>` marcava pagamento como
  // APROVADO e podia forjar recarga de carteira. A Pagar.me v5 NÃO assina o
  // payload, mas permite configurar Basic Auth na URL do endpoint (ela envia
  // `Authorization: Basic base64(user:senha)`). Agora é FAIL-CLOSED: o tenant
  // TEM que configurar um `webhookSecret`; ele é comparado, em tempo constante,
  // com a senha do Basic Auth recebido (ou com o valor cru, se o operador
  // preferir mandar o segredo como header/token simples). Sem `webhookSecret`
  // configurado, ou sem credencial no request → rejeita.
  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean {
    const secret = credentials.webhookSecret;
    if (!secret || !signature) return false;

    // `signature` aqui é o header Authorization (ou um token cru). Extrai a
    // senha do Basic Auth quando aplicável.
    let recebido = signature.trim();
    const m = /^Basic\s+(.+)$/i.exec(recebido);
    if (m) {
      try {
        const decoded = Buffer.from(m[1], 'base64').toString('utf8');
        recebido = decoded.includes(':') ? decoded.slice(decoded.indexOf(':') + 1) : decoded;
      } catch {
        return false;
      }
    }

    const a = Buffer.from(recebido, 'utf8');
    const b = Buffer.from(secret, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  processWebhook(payload: any): WebhookResult | null {
    const charge = payload?.data;
    if (!charge?.id) return null;
    const statusMap: Record<string, WebhookResult['status']> = {
      paid: 'APROVADO',
      processing: 'PENDENTE',
      pending: 'PENDENTE',
      failed: 'RECUSADO',
      canceled: 'CANCELADO',
      chargeback: 'ESTORNADO',
      overpaid: 'APROVADO',
    };
    const eventStatus: string | undefined = charge.status ?? (payload.type as string | undefined)?.split('.')[1];
    const status = statusMap[eventStatus ?? ''];
    if (!status) return null;
    return {
      externalId: charge.id, externalReference: charge.order?.code ?? charge.code, status,
      eventId: typeof payload?.id === 'string' ? payload.id : undefined,
    };
  }
}
