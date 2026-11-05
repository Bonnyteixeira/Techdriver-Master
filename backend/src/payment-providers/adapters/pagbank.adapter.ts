import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, ChargeResult, WebhookResult,
  CapacidadesGateway, StatusGateway, EstornoOpcoes, SituacaoGateway, GatewayConfiguracaoError,
} from '../interfaces/payment-provider.interface';
import { constantTimeEqual } from '../../common/utils/constant-time-equal.util';
import { erroDaResposta, exigirCredencialOuDryRun, fetchGateway } from '../utils/gateway-http.util';

// Adapter real do PagBank (rebranding da PagSeguro — mesma Orders API v4).
// Autenticação simples: Bearer token (a mesma chave usada pra tudo, inclusive
// como segredo do HMAC de webhook — PagBank não tem um webhookSecret
// separado, ver validateWebhook).
@Injectable()
export class PagBankAdapter implements IPaymentProvider {
  readonly code = 'PAGBANK';
  private readonly logger = new Logger(PagBankAdapter.name);

  // GAP-05 — cartão (encriptação com chave pública) e pré-autorização ainda
  // não implementados. Webhook assinado (SHA-256 sobre token+corpo cru).
  // Idempotência só no cancelamento, com chave determinística (CAP-06).
  capacidades(): CapacidadesGateway {
    return {
      pix: true, boleto: true, tokenizacaoCliente: false, cartaoSalvo: false, preAutorizacao: false,
      capturaParcial: false, estornoParcial: false, webhookAssinado: true, idempotencia: true, expiracaoPixMinutos: true,
    };
  }

  private baseUrl(credentials: PaymentProviderCredentials): string {
    return credentials.ambiente === 'Produção' ? 'https://api.pagseguro.com' : 'https://sandbox.api.pagseguro.com';
  }

  private async request<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown, extraHeaders?: Record<string, string>): Promise<T> {
    const token = credentials.secretKey?.trim();
    if (!token) {
      exigirCredencialOuDryRun(this.logger, 'PagBank', `${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'WAITING', dryRun: true } as unknown as T;
    }
    const res = await fetchGateway('PagBank', `${this.baseUrl(credentials)}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', accept: 'application/json', Authorization: `Bearer ${token}`, ...extraHeaders },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw await erroDaResposta('PagBank', method, path, res);
    return res.json() as Promise<T>;
  }

  // CAP-14 — validade do QR em minutos quando informada; senão, fim do dia.
  private expiracaoPix(params: CreateChargeParams): string {
    if (params.expiraEmMinutos) return new Date(Date.now() + params.expiraEmMinutos * 60_000).toISOString();
    return `${params.dueDate}T23:59:59-03:00`;
  }

  private customerPayload(params: CreateChargeParams) {
    const document = params.customerDocument?.replace(/\D/g, '');
    return {
      name: params.customerName,
      email: params.customerEmail || 'sem-email@techdriver.local',
      ...(document ? { tax_id: document } : {}),
    };
  }

  async createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult> {
    const order = await this.request<any>(credentials, 'POST', '/orders', {
      reference_id: params.externalReference,
      customer: this.customerPayload(params),
      items: [{ name: params.description ?? 'Corrida TechDriver', quantity: 1, unit_amount: Math.round(params.value * 100) }],
      qr_codes: [{ amount: { value: Math.round(params.value * 100) }, expiration_date: this.expiracaoPix(params) }],
    });

    const qrCode = order.qr_codes?.[0];
    const imagemLink = qrCode?.links?.find((l: any) => l.rel === 'QRCODE.PNG')?.href;
    const dry = order.dryRun === true;
    return {
      externalId: order.id,
      status: 'WAITING',
      pixQrCode: imagemLink ?? (dry ? 'dry_run_qr_base64' : undefined),
      pixPayload: qrCode?.text ?? (dry ? `00020126360014br.gov.bcb.pix0114dry_${order.id}` : undefined),
    };
  }

  // GAP-05 — cartão via Orders API exige encriptação client-side com a chave
  // pública do PagBank (card encryption/3DS).
  async createCreditCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('PagBank: cobrança de cartão requer encriptação client-side com a chave pública do PagBank — GAP-05.');
  }

  async createDebitCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('PagBank: cobrança de cartão requer encriptação client-side com a chave pública do PagBank — GAP-05.');
  }

  // O boleto do PagBank exige endereço completo do pagador (compliance de
  // registro de boleto) que este sistema não coleta em CreateChargeParams —
  // preenchido com um endereço genérico só pra satisfazer o schema
  // obrigatório da API, mesmo espírito do e-mail placeholder já usado em
  // outros adapters quando falta um dado real.
  async createBoleto(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult> {
    const document = params.customerDocument?.replace(/\D/g, '') ?? '00000000000';
    const order = await this.request<any>(credentials, 'POST', '/orders', {
      reference_id: params.externalReference,
      customer: this.customerPayload(params),
      items: [{ name: params.description ?? 'Corrida TechDriver', quantity: 1, unit_amount: Math.round(params.value * 100) }],
      charges: [{
        reference_id: params.externalReference,
        description: params.description ?? 'Corrida TechDriver',
        amount: { value: Math.round(params.value * 100), currency: 'BRL' },
        payment_method: {
          type: 'BOLETO',
          boleto: {
            due_date: params.dueDate,
            days_until_expiration: 5,
            holder: {
              name: params.customerName,
              tax_id: document,
              email: params.customerEmail || 'sem-email@techdriver.local',
              address: { street: 'Não informado', number: 'S/N', postal_code: '01000000', locality: 'Centro', city: 'São Paulo', region: 'SP', region_code: 'SP', country: 'Brasil' },
            },
          },
        },
      }],
    });

    const charge = order.charges?.[0];
    const boleto = charge?.payment_method?.boleto;
    const linkPdf = charge?.links?.find((l: any) => l.media === 'application/pdf')?.href;
    const dry = order.dryRun === true;
    return {
      externalId: charge?.id ?? order.id,
      status: charge?.status ?? 'WAITING',
      boletoUrl: linkPdf ?? (dry ? `https://boleto.pagseguro.com.br/dry-run/${order.id}.pdf` : undefined),
      boletoLinhaDigitavel: boleto?.formatted_barcode ?? (dry ? '00000.00000 00000.000000 00000.000000 0 00000000000000' : undefined),
    };
  }

  // PagBank exige um "plano" pré-cadastrado pra assinatura recorrente (produto
  // separado — API de Assinaturas, não a Orders API) — não modelado neste
  // sistema ainda. Sem nenhum chamador real hoje (assinatura de motorista
  // fica pra uma fase futura), honesto recusar em vez de inventar um endpoint
  // não confirmado.
  async createSubscription(): Promise<ChargeResult> {
    throw new Error('PagBank: assinatura recorrente exige um plano pré-cadastrado na API de Assinaturas (produto separado da Orders API), não modelado neste sistema ainda.');
  }

  private static readonly SITUACAO: Record<string, SituacaoGateway> = {
    PAID: 'APROVADO', AUTHORIZED: 'AUTORIZADO', WAITING: 'PENDENTE', IN_ANALYSIS: 'PENDENTE',
    DECLINED: 'RECUSADO', CANCELED: 'CANCELADO', REFUNDED: 'ESTORNADO',
  };

  async getStatus(credentials: PaymentProviderCredentials, externalId: string): Promise<StatusGateway> {
    const charge = await this.request<any>(credentials, 'GET', `/charges/${externalId}`);
    return { status: charge.status, value: Number(charge.amount?.value ?? 0) / 100, situacao: PagBankAdapter.SITUACAO[charge.status] };
  }

  // CAP-06 — antes `x-idempotency-key: randomUUID()` a cada chamada anulava a
  // idempotência (retry = novo cancelamento). Agora a chave é determinística
  // (a do chamador, ou derivada da cobrança): o mesmo estorno nunca duplica.
  // GAP-05 — sem devolução parcial: valor parcial é recusado.
  async refund(credentials: PaymentProviderCredentials, externalId: string, opcoes?: EstornoOpcoes) {
    if (opcoes?.valor != null) throw new GatewayConfiguracaoError('PagBank: devolução parcial não implementada (GAP-05).');
    const chave = opcoes?.idempotencyKey ?? `estorno:${externalId}`;
    const result = await this.request<{ status?: string }>(credentials, 'POST', `/charges/${externalId}/cancel`, undefined, { 'x-idempotency-key': chave });
    return { status: result?.status ?? 'CANCELED' };
  }

  async cancel(credentials: PaymentProviderCredentials, externalId: string) {
    return this.refund(credentials, externalId);
  }

  // PagBank assina com o header `x-authenticity-token` = SHA-256(
  // "<token da conta>-<corpo cru>") — sem formatação, qualquer espaço extra
  // invalida o hash. `signature` chega como "header|rawBody" (montado pelo
  // WebhooksController, que é quem tem acesso ao corpo cru).
  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean {
    if (!credentials.secretKey || !signature) return false;
    const [token, rawBody] = signature.split('|', 2);
    if (!token || rawBody === undefined) return false;
    const expected = createHash('sha256').update(`${credentials.secretKey}-${rawBody}`).digest('hex');
    return constantTimeEqual(token, expected);
  }

  processWebhook(payload: any): WebhookResult | null {
    // Formato não 100% documentado publicamente — assumido a partir da
    // resposta confirmada de criação de pedido (order.charges[0] ou o charge
    // isolado, ambos com id/status/reference_id).
    const charge = payload?.charges?.[0] ?? payload;
    if (!charge?.id) return null;
    const statusMap: Record<string, WebhookResult['status']> = {
      PAID: 'APROVADO',
      AUTHORIZED: 'APROVADO',
      WAITING: 'PENDENTE',
      IN_ANALYSIS: 'PENDENTE',
      DECLINED: 'RECUSADO',
      CANCELED: 'CANCELADO',
      REFUNDED: 'ESTORNADO',
    };
    const status = statusMap[charge.status];
    if (!status) return null;
    // Sem id de evento documentado: cobrança + status identifica a notificação (RN-051).
    return { externalId: charge.id, externalReference: charge.reference_id, status, eventId: `${charge.id}:${charge.status}` };
  }
}
