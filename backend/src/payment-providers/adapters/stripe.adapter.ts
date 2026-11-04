import { Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, CreateSubscriptionParams, ChargeResult, WebhookResult,
  CapacidadesGateway, StatusGateway, EstornoOpcoes, SituacaoGateway,
  PrepararCadastroCartaoParams, CadastroCartaoPreparado, CartaoCadastrado,
  AutorizarParams, AutorizacaoResult, CapturaResult, PagamentoRecusadoError, GatewayConfiguracaoError,
} from '../interfaces/payment-provider.interface';
import { erroDoStatus, exigirCredencialOuDryRun, fetchGateway } from '../utils/gateway-http.util';

// Adapter real do Stripe — API usa corpo form-urlencoded (não JSON) e chaves
// aninhadas via colchetes (`payment_method_data[type]`), diferente de todo
// resto do sistema. D2 — primeiro adapter de CARTÃO completo: o cartão é
// cadastrado no aparelho pelo SDK (`@stripe/stripe-react-native`, SetupIntent
// com a chave pública), o backend só guarda o PaymentMethod `pm_…`; a corrida
// pré-autoriza (PaymentIntent `capture_method=manual`, `off_session`) e captura
// no fim pelo valor final ≤ autorizado. PIX/boleto via PaymentIntents (Pix
// depende de conta Stripe Brasil com Pix habilitado — GAP-06).
@Injectable()
export class StripeAdapter implements IPaymentProvider {
  readonly code = 'STRIPE';
  private readonly logger = new Logger(StripeAdapter.name);
  private readonly baseUrl = 'https://api.stripe.com/v1';

  capacidades(): CapacidadesGateway {
    return {
      pix: true, boleto: true, tokenizacaoCliente: true, cartaoSalvo: true, preAutorizacao: true,
      capturaParcial: true, estornoParcial: true, webhookAssinado: true, idempotencia: true, expiracaoPixMinutos: true,
    };
  }

  private async request<T>(
    credentials: PaymentProviderCredentials, method: string, path: string,
    params?: Record<string, string>, idempotencyKey?: string,
  ): Promise<T> {
    const key = credentials.secretKey?.trim();
    if (!key) {
      exigirCredencialOuDryRun(this.logger, 'Stripe', `${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'requires_payment_method', dryRun: true } as unknown as T;
    }
    const body = params ? new URLSearchParams(params).toString() : undefined;
    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Bearer ${key}` };
    // RN-051 / CAP-06 — o Stripe guarda a resposta por 24h para a mesma
    // chave: retry depois de um timeout devolve o MESMO PaymentIntent.
    if (idempotencyKey && method !== 'GET') headers['Idempotency-Key'] = idempotencyKey;
    const res = await fetchGateway('Stripe', `${this.baseUrl}${path}`, {
      method, headers, body: method === 'GET' ? undefined : body,
    });
    if (!res.ok) {
      const texto = await res.text().catch(() => '');
      // Cartão recusado (402 / card_error): recusa definitiva do meio de
      // pagamento — nunca failover nem retry automático (RN-047).
      let erro: any = null;
      try { erro = JSON.parse(texto)?.error; } catch { /* corpo não-JSON */ }
      if (res.status === 402 || erro?.type === 'card_error') {
        throw new PagamentoRecusadoError(erro?.message ?? 'Cartão recusado pelo emissor.', erro?.decline_code ?? erro?.code);
      }
      throw erroDoStatus('Stripe', method, path, res.status, texto);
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
      // CAP-14 — expiração em segundos no gateway (padrão 60 min).
      body['payment_method_options[pix][expires_after_seconds]'] = String(Math.max(60, Math.round((params.expiraEmMinutos ?? 60) * 60)));
    } else {
      body['payment_method_data[billing_details][name]'] = params.customerName;
      body['payment_method_data[billing_details][email]'] = params.customerEmail || 'sem-email@techdriver.local';
      body['payment_method_data[billing_details][address][country]'] = 'BR';
      if (document) body['payment_method_data[boleto][tax_id]'] = document;
    }

    const intent = await this.request<any>(credentials, 'POST', '/payment_intents', body, params.idempotencyKey);
    const result: ChargeResult = { externalId: intent.id, status: intent.status };
    const nextAction = intent.next_action;
    // Em dry-run (fora de produção) o dado fictício é sinalizado; com
    // credencial real, campo ausente fica ausente — nunca um QR inventado.
    const dry = intent.dryRun === true;
    if (method === 'pix') {
      result.pixQrCode = nextAction?.pix_display_qr_code?.image_url_png ?? (dry ? 'dry_run_qr_base64' : undefined);
      result.pixPayload = nextAction?.pix_display_qr_code?.data ?? (dry ? `00020126360014br.gov.bcb.pix0114dry_${intent.id}` : undefined);
    } else {
      result.boletoUrl = nextAction?.boleto_display_details?.hosted_voucher_url ?? (dry ? `https://stripe.com/dry-run/${intent.id}` : undefined);
      result.boletoLinhaDigitavel = nextAction?.boleto_display_details?.number ?? (dry ? '00000.00000 00000.000000 00000.000000 0 00000000000000' : undefined);
    }
    return result;
  }

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createIntent(credentials, params, 'pix');
  }

  // Cobrança de cartão "avulsa" (sem cartão salvo) não existe no fluxo da
  // corrida: o cartão é sempre cadastrado antes (SetupIntent no app) e a
  // corrida usa autorizar()/capturar() com o PaymentMethod salvo.
  async createCreditCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Stripe: cartão é cobrado só com o cartão salvo pelo SDK (Stripe.js / stripe-react-native) — use autorizar().');
  }

  async createDebitCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Stripe: cartão é cobrado só com o cartão salvo pelo SDK (Stripe.js / stripe-react-native) — use autorizar().');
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

  private static readonly SITUACAO_INTENT: Record<string, SituacaoGateway> = {
    succeeded: 'APROVADO',
    requires_capture: 'AUTORIZADO',
    processing: 'PENDENTE',
    requires_action: 'PENDENTE',
    requires_confirmation: 'PENDENTE',
    requires_payment_method: 'PENDENTE',
    canceled: 'CANCELADO',
  };

  async getStatus(credentials: PaymentProviderCredentials, externalId: string): Promise<StatusGateway> {
    const intent = await this.request<any>(credentials, 'GET', `/payment_intents/${encodeURIComponent(externalId)}`);
    return { status: intent.status, value: Number(intent.amount ?? 0) / 100, situacao: StripeAdapter.SITUACAO_INTENT[intent.status] };
  }

  // CAP-05 — `amount` (centavos) estorna só parte; sem valor, o total.
  async refund(credentials: PaymentProviderCredentials, externalId: string, opcoes?: EstornoOpcoes) {
    const body: Record<string, string> = { payment_intent: externalId };
    if (opcoes?.valor != null) body.amount = String(Math.round(opcoes.valor * 100));
    const result = await this.request<{ status: string }>(credentials, 'POST', '/refunds', body, opcoes?.idempotencyKey);
    return { status: result?.status ?? 'succeeded' };
  }

  async cancel(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status: string }>(credentials, 'POST', `/payment_intents/${encodeURIComponent(externalId)}/cancel`);
    return { status: result?.status ?? 'canceled' };
  }

  // ─── CAP-03 — cadastro de cartão (SetupIntent) ──────────────────────────
  // O app recebe só `client_secret` + chave pública e confirma o SetupIntent
  // com o SDK — número e CVV vão do aparelho direto ao Stripe.
  async prepararCadastroCartao(credentials: PaymentProviderCredentials, params: PrepararCadastroCartaoParams): Promise<CadastroCartaoPreparado> {
    const chavePublica = credentials.publicKey?.trim();
    if (!chavePublica) throw new GatewayConfiguracaoError('Stripe sem chave pública (pk_…) configurada — o app não consegue cadastrar o cartão.');
    let clienteExternoId = params.clienteExternoId ?? null;
    if (!clienteExternoId) {
      const customer = await this.request<any>(credentials, 'POST', '/customers', {
        name: params.customerName,
        ...(params.customerEmail ? { email: params.customerEmail } : {}),
        'metadata[external_reference]': params.externalReference,
      }, params.idempotencyKey ? `${params.idempotencyKey}:customer` : undefined);
      clienteExternoId = String(customer.id);
    }
    const setup = await this.request<any>(credentials, 'POST', '/setup_intents', {
      customer: clienteExternoId,
      usage: 'off_session',
      'payment_method_types[]': 'card',
      'metadata[external_reference]': params.externalReference,
    }, params.idempotencyKey ? `${params.idempotencyKey}:setup` : undefined);
    return {
      clienteExternoId,
      setupId: String(setup.id),
      clientSecret: String(setup.client_secret ?? `${setup.id}_secret_dry`),
      chavePublica,
    };
  }

  async confirmarCadastroCartao(credentials: PaymentProviderCredentials, setupId: string): Promise<CartaoCadastrado> {
    const setup = await this.request<any>(credentials, 'GET', `/setup_intents/${encodeURIComponent(setupId)}`);
    if (setup.dryRun) {
      return { clienteExternoId: 'dry_cus', tokenCartao: `dry_pm_${Date.now()}`, bandeira: 'DESCONHECIDA', ultimos4: '0000', expMes: null, expAno: null, funcao: 'credit', titular: null, externalReference: null };
    }
    if (setup.status !== 'succeeded' || !setup.payment_method) {
      throw new PagamentoRecusadoError('O cadastro do cartão não foi concluído no aparelho (SetupIntent sem sucesso).', setup.status);
    }
    const pmId = typeof setup.payment_method === 'string' ? setup.payment_method : setup.payment_method.id;
    const pm = await this.request<any>(credentials, 'GET', `/payment_methods/${encodeURIComponent(pmId)}`);
    return {
      clienteExternoId: String(typeof setup.customer === 'string' ? setup.customer : setup.customer?.id),
      tokenCartao: String(pm.id),
      bandeira: pm.card?.brand ?? null,
      ultimos4: pm.card?.last4 ?? null,
      expMes: pm.card?.exp_month ?? null,
      expAno: pm.card?.exp_year ?? null,
      funcao: pm.card?.funding ?? null,
      titular: pm.billing_details?.name ?? null,
      externalReference: setup.metadata?.external_reference ?? null,
    };
  }

  async removerCartao(credentials: PaymentProviderCredentials, tokenCartao: string): Promise<void> {
    await this.request<any>(credentials, 'POST', `/payment_methods/${encodeURIComponent(tokenCartao)}/detach`);
  }

  // ─── CAP-04 — pré-autorização e captura ─────────────────────────────────
  async autorizar(credentials: PaymentProviderCredentials, params: AutorizarParams): Promise<AutorizacaoResult> {
    const intent = await this.request<any>(credentials, 'POST', '/payment_intents', {
      amount: String(Math.round(params.value * 100)),
      currency: 'brl',
      customer: params.clienteExternoId,
      payment_method: params.tokenCartao,
      'payment_method_types[]': 'card',
      capture_method: 'manual',
      confirm: 'true',
      off_session: 'true',
      'metadata[external_reference]': params.externalReference,
      description: params.description ?? 'Corrida TechDriver',
    }, params.idempotencyKey);
    if (intent.dryRun) {
      return { externalId: intent.id, situacao: 'AUTORIZADO', status: 'requires_capture', valorAutorizado: params.value };
    }
    const situacao = StripeAdapter.SITUACAO_INTENT[intent.status];
    if (situacao === 'AUTORIZADO' || situacao === 'APROVADO') {
      return { externalId: intent.id, situacao, status: intent.status, valorAutorizado: Number(intent.amount_capturable ?? intent.amount) / 100 || params.value };
    }
    if (intent.status === 'requires_payment_method' || intent.status === 'canceled') {
      throw new PagamentoRecusadoError(intent.last_payment_error?.message ?? 'Cartão recusado.', intent.last_payment_error?.decline_code);
    }
    // requires_action (3DS fora de sessão) / processing — não aprovado ainda.
    return { externalId: intent.id, situacao: 'PENDENTE', status: intent.status, valorAutorizado: 0 };
  }

  async capturar(credentials: PaymentProviderCredentials, externalId: string, valor?: number, idempotencyKey?: string): Promise<CapturaResult> {
    const body: Record<string, string> = {};
    if (valor != null) body.amount_to_capture = String(Math.round(valor * 100));
    const intent = await this.request<any>(credentials, 'POST', `/payment_intents/${encodeURIComponent(externalId)}/capture`, body, idempotencyKey);
    return { status: intent.status ?? 'succeeded', valorCapturado: intent.dryRun ? (valor ?? 0) : Number(intent.amount_received ?? 0) / 100 };
  }

  async cancelarAutorizacao(credentials: PaymentProviderCredentials, externalId: string, idempotencyKey?: string) {
    const result = await this.request<{ status: string }>(credentials, 'POST', `/payment_intents/${encodeURIComponent(externalId)}/cancel`, undefined, idempotencyKey);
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
    const separador = signature.indexOf('|');
    if (separador < 0) return false;
    const header = signature.slice(0, separador);
    const rawBody = signature.slice(separador + 1);
    if (!header) return false;
    const pares = header.split(',').map((p) => p.trim().split('='));
    const t = pares.find(([k]) => k === 't')?.[1];
    // Pode haver mais de uma v1 (rotação do segredo) — basta uma bater.
    const assinaturas = pares.filter(([k]) => k === 'v1').map(([, v]) => v).filter(Boolean);
    if (!t || assinaturas.length === 0) return false;

    const toleranciaSegundos = 300;
    const timestamp = Number(t);
    if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > toleranciaSegundos) return false;

    const expected = createHmac('sha256', credentials.webhookSecret).update(`${t}.${rawBody}`).digest('hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    return assinaturas.some((v1) => {
      const receivedBuf = Buffer.from(v1, 'hex');
      return expectedBuf.length === receivedBuf.length && timingSafeEqual(expectedBuf, receivedBuf);
    });
  }

  // CAP-08 — eventos da corrida no cartão: autorizado
  // (`amount_capturable_updated`), capturado (`succeeded`), estorno total ×
  // parcial (`charge.refunded`, comparando o estornado com o capturado).
  // Disputa (`charge.dispute.created`) NÃO é estorno: o dinheiro só sai se a
  // disputa for perdida — fica IGNORAR aqui (contestação é da Etapa 7).
  processWebhook(payload: any): WebhookResult | null {
    const object = payload?.data?.object;
    if (!object?.id) return null;
    const eventId = typeof payload?.id === 'string' ? payload.id : undefined;
    const tipo: string = payload?.type ?? '';

    if (tipo === 'charge.refunded') {
      const capturado = Number(object.amount_captured ?? object.amount ?? 0);
      const estornado = Number(object.amount_refunded ?? 0);
      const parcial = object.refunded !== true && estornado > 0 && estornado < capturado;
      return {
        externalId: String(object.payment_intent ?? object.id),
        externalReference: object.metadata?.external_reference,
        status: parcial ? 'ESTORNADO_PARCIAL' : 'ESTORNADO',
        valorEstornado: estornado / 100,
        eventId,
      };
    }
    if (tipo === 'charge.dispute.created' || tipo === 'setup_intent.succeeded') {
      return { externalId: String(object.payment_intent ?? object.id), externalReference: object.metadata?.external_reference, status: 'IGNORAR', eventId };
    }

    const statusMap: Record<string, WebhookResult['status']> = {
      'payment_intent.amount_capturable_updated': 'AUTORIZADO',
      'payment_intent.succeeded': 'APROVADO',
      'payment_intent.processing': 'PENDENTE',
      'payment_intent.payment_failed': 'RECUSADO',
      'payment_intent.canceled': 'CANCELADO',
    };
    const status = statusMap[tipo];
    if (!status) return null;
    return { externalId: object.id, externalReference: object.metadata?.external_reference, status, eventId };
  }
}
