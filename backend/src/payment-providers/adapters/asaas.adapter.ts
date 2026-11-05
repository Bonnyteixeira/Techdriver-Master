import { Injectable, Logger } from '@nestjs/common';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, CreateSubscriptionParams, ChargeResult, WebhookResult,
  TransferParams, TransferResult, TransferStatus, TransferWebhookResult, TransferenciaRecusadaError,
  CapacidadesGateway, StatusGateway, EstornoOpcoes, SituacaoGateway, GatewayConfiguracaoError,
} from '../interfaces/payment-provider.interface';
import { constantTimeEqual } from '../../common/utils/constant-time-equal.util';
import { erroDaResposta, exigirCredencialOuDryRun, fetchGateway } from '../utils/gateway-http.util';

// Adapter real da Asaas — substitui o antigo AsaasService fixo numa única
// conta global: agora recebe as credenciais do tenant resolvidas pelo
// PaymentRouterService a cada chamada, em vez de ler ASAAS_API_KEY do .env.
@Injectable()
export class AsaasAdapter implements IPaymentProvider {
  readonly code = 'ASAAS';
  private readonly logger = new Logger(AsaasAdapter.name);

  // GAP-01 — cartão sem tokenização client-side com chave pública (só o
  // `access_token` secreto), sem pré-autorização; webhook com token estático
  // (não assinado) → confirmação só por consulta (CAP-12). Pix/boleto reais;
  // Pix expira por dia (`dueDate`) — o servidor expira em minutos pela
  // coluna `pix_expira_em`. Segue como gateway do saque automático (SAQUE).
  capacidades(): CapacidadesGateway {
    return {
      pix: true, boleto: true, tokenizacaoCliente: false, cartaoSalvo: false, preAutorizacao: false,
      capturaParcial: false, estornoParcial: true, webhookAssinado: false, idempotencia: false, expiracaoPixMinutos: false,
    };
  }

  private baseUrl(credentials: PaymentProviderCredentials): string {
    return credentials.ambiente === 'Produção' ? 'https://api.asaas.com/api/v3' : 'https://sandbox.asaas.com/api/v3';
  }

  private async request<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown): Promise<T> {
    const key = credentials.secretKey?.trim();
    if (!key) {
      exigirCredencialOuDryRun(this.logger, 'Asaas', `${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'PENDING' } as unknown as T;
    }
    const res = await fetchGateway('Asaas', `${this.baseUrl(credentials)}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', access_token: key },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw await erroDaResposta('Asaas', method, path, res);
    return res.json() as Promise<T>;
  }

  private async ensureCustomer(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<string> {
    const customer = await this.request<{ id: string }>(credentials, 'POST', '/customers', {
      name: params.customerName,
      cpfCnpj: params.customerDocument,
      email: params.customerEmail,
    });
    return customer.id;
  }

  private async createCharge(credentials: PaymentProviderCredentials, params: CreateChargeParams, billingType: 'PIX' | 'BOLETO'): Promise<ChargeResult> {
    const customerId = await this.ensureCustomer(credentials, params);
    const payment = await this.request<any>(credentials, 'POST', '/payments', {
      customer: customerId,
      billingType,
      value: params.value,
      dueDate: params.dueDate,
      description: params.description,
      externalReference: params.externalReference,
    });

    const result: ChargeResult = { externalId: payment.id, status: payment.status };
    if (billingType === 'PIX') {
      const key = credentials.secretKey?.trim();
      const pix = key
        ? await this.request<{ encodedImage: string; payload: string }>(credentials, 'GET', `/payments/${payment.id}/pixQrCode`)
        : { encodedImage: 'dry_run_qr_base64', payload: `00020126360014br.gov.bcb.pix0114dry_${payment.id}` };
      result.pixQrCode = pix.encodedImage;
      result.pixPayload = pix.payload;
    }
    if (billingType === 'BOLETO') {
      const dry = !credentials.secretKey?.trim();
      result.boletoUrl = payment.bankSlipUrl ?? (dry ? `https://sandbox.asaas.com/dry-run/${payment.id}` : undefined);
      result.boletoLinhaDigitavel = payment.identificationField ?? (dry ? '00000.00000 00000.000000 00000.000000 0 00000000000000' : undefined);
      // A linha digitável do Asaas sai de um endpoint próprio quando não vem no POST.
      if (!dry && !result.boletoLinhaDigitavel) {
        const campo = await this.request<{ identificationField?: string }>(credentials, 'GET', `/payments/${payment.id}/identificationField`).catch(() => null);
        result.boletoLinhaDigitavel = campo?.identificationField ?? undefined;
      }
    }
    return result;
  }

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createCharge(credentials, params, 'PIX');
  }

  // GAP-01 / P0-01 — cartão com PAN no backend é proibido (PCI): sem
  // tokenização client-side com chave pública, o Asaas não é gateway de
  // cartão da corrida (o roteador pula pela capacidade `cartaoSalvo`).
  async createCreditCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Asaas: cartão não suportado neste fluxo (sem tokenização client-side com chave pública — GAP-01).');
  }

  async createDebitCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Asaas: cartão não suportado neste fluxo (sem tokenização client-side com chave pública — GAP-01).');
  }

  createBoleto(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createCharge(credentials, params, 'BOLETO');
  }

  async createSubscription(credentials: PaymentProviderCredentials, params: CreateSubscriptionParams): Promise<ChargeResult> {
    const customerId = await this.ensureCustomer(credentials, params);
    const subscription = await this.request<any>(credentials, 'POST', '/subscriptions', {
      customer: customerId,
      billingType: 'PIX',
      value: params.value,
      nextDueDate: params.dueDate,
      cycle: params.cycle === 'WEEKLY' ? 'WEEKLY' : 'MONTHLY',
      description: params.description,
      externalReference: params.externalReference,
    });
    return { externalId: subscription.id, status: subscription.status };
  }

  private static readonly SITUACAO: Record<string, SituacaoGateway> = {
    CONFIRMED: 'APROVADO', RECEIVED: 'APROVADO', RECEIVED_IN_CASH: 'APROVADO', PAYMENT_APPROVED: 'APROVADO',
    PENDING: 'PENDENTE', OVERDUE: 'PENDENTE', AWAITING_RISK_ANALYSIS: 'PENDENTE',
    REFUNDED: 'ESTORNADO', REFUND_REQUESTED: 'ESTORNADO', REFUND_IN_PROGRESS: 'ESTORNADO',
    CANCELLED: 'CANCELADO', DELETED: 'CANCELADO',
  };

  // CAP-12 — o webhook Asaas não é assinado: quem confirma é esta consulta.
  async getStatus(credentials: PaymentProviderCredentials, externalId: string): Promise<StatusGateway> {
    const payment = await this.request<any>(credentials, 'GET', `/payments/${externalId}`);
    return { status: payment.status, value: Number(payment.value), situacao: AsaasAdapter.SITUACAO[payment.status] };
  }

  // CAP-05 — o Asaas aceita `value` para devolver só parte da cobrança.
  async refund(credentials: PaymentProviderCredentials, externalId: string, opcoes?: EstornoOpcoes) {
    const result = await this.request<{ status: string }>(credentials, 'POST', `/payments/${externalId}/refund`,
      opcoes?.valor != null ? { value: Number(opcoes.valor.toFixed(2)) } : undefined);
    return { status: result.status };
  }

  async cancel(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status: string }>(credentials, 'DELETE', `/payments/${externalId}`);
    return { status: result?.status ?? 'CANCELADO' };
  }

  // ─── Repasse / saque (POST /v3/transfers) ───────────────────────────────
  // Sem dry-run: transferência real exige secretKey. Status Asaas → normalizado:
  // DONE = concluída; FAILED/CANCELLED = falhou; PENDING/BANK_PROCESSING/BLOCKED
  // = pendente (aguarda webhook TRANSFER_* ou consulta).
  private static readonly STATUS_TRANSFERENCIA: Record<string, TransferStatus> = {
    DONE: 'CONCLUIDA', FAILED: 'FALHOU', CANCELLED: 'FALHOU',
    PENDING: 'PENDENTE', BANK_PROCESSING: 'PENDENTE', BLOCKED: 'PENDENTE',
  };

  private static readonly TIPO_CHAVE: Record<string, string> = { CPF: 'CPF', EMAIL: 'EMAIL', PHONE: 'PHONE', RANDOM: 'EVP' };

  podeTransferir(credentials: PaymentProviderCredentials): boolean {
    return !!credentials.secretKey?.trim();
  }

  private paraResultado(t: any): TransferResult {
    const gatewayStatus = String(t?.status ?? 'PENDING');
    return {
      externalId: String(t.id),
      status: AsaasAdapter.STATUS_TRANSFERENCIA[gatewayStatus] ?? 'PENDENTE',
      gatewayStatus,
      motivoFalha: t?.failReason ?? null,
      comprovanteUrl: t?.transactionReceiptUrl ?? null,
    };
  }

  // 4xx = recusa definitiva (validação/saldo/chave): nada foi criado no Asaas.
  // 5xx/rede/timeout = resultado incerto — propaga Error comum (o saque fica
  // em processamento para conciliação, nunca devolve o saldo às cegas).
  private async requestTransferencia<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown): Promise<T> {
    const key = credentials.secretKey?.trim();
    if (!key) throw new TransferenciaRecusadaError('Gateway Asaas sem chave de API configurada — transferência não executada.');
    const res = await fetch(`${this.baseUrl(credentials)}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', access_token: key },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status >= 400 && res.status < 500) {
      const texto = await res.text();
      let motivo = texto;
      try { motivo = (JSON.parse(texto)?.errors ?? []).map((e: any) => e.description).filter(Boolean).join(' ') || texto; } catch { /* corpo não-JSON */ }
      throw new TransferenciaRecusadaError(`Asaas recusou a transferência (${res.status}): ${motivo.slice(0, 300)}`);
    }
    if (!res.ok) throw new Error(`Asaas ${method} ${path} → ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.json() as Promise<T>;
  }

  async transfer(credentials: PaymentProviderCredentials, params: TransferParams): Promise<TransferResult> {
    const d = params.destino;
    const body = d.tipo === 'PIX'
      ? {
        value: params.value, operationType: 'PIX',
        pixAddressKey: d.chave, pixAddressKeyType: AsaasAdapter.TIPO_CHAVE[d.chaveTipo],
        description: params.description, externalReference: params.externalReference,
      }
      : {
        value: params.value, operationType: 'TED',
        bankAccount: {
          bank: { code: d.bankCode }, ownerName: d.holderName, cpfCnpj: d.holderCpf.replace(/\D/g, ''),
          agency: d.agency.replace(/\D/g, ''), account: d.account.replace(/\D/g, ''), accountDigit: d.accountDigit ?? undefined,
          bankAccountType: d.accountType === 'POUPANCA' ? 'CONTA_POUPANCA' : 'CONTA_CORRENTE',
        },
        description: params.description, externalReference: params.externalReference,
      };
    const t = await this.requestTransferencia<any>(credentials, 'POST', '/transfers', body);
    return this.paraResultado(t);
  }

  async getTransfer(credentials: PaymentProviderCredentials, externalId: string): Promise<TransferResult> {
    const t = await this.requestTransferencia<any>(credentials, 'GET', `/transfers/${encodeURIComponent(externalId)}`);
    return this.paraResultado(t);
  }

  // Webhook Asaas de transferência: { event: 'TRANSFER_DONE' | 'TRANSFER_FAILED' | ..., transfer: {...} }.
  processTransferWebhook(payload: any): TransferWebhookResult | null {
    const t = payload?.transfer;
    if (!t?.id || typeof payload?.event !== 'string' || !payload.event.startsWith('TRANSFER_')) return null;
    return { ...this.paraResultado(t), externalReference: t.externalReference ?? null };
  }

  // Asaas assina o webhook com o header `asaas-access-token` == o token
  // configurado no próprio painel Asaas (não é HMAC) — comparação direta.
  // Por não ser assinatura sobre o corpo (`webhookAssinado=false`), aprovação
  // vinda deste webhook só vale depois de confirmada por getStatus (CAP-12).
  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean {
    return constantTimeEqual(signature, credentials.webhookSecret);
  }

  processWebhook(payload: any): WebhookResult | null {
    if (!payload?.payment) return null;
    const statusMap: Record<string, WebhookResult['status']> = {
      CONFIRMED: 'APROVADO', RECEIVED: 'APROVADO', PAYMENT_APPROVED: 'APROVADO',
      OVERDUE: 'PENDENTE', REFUNDED: 'ESTORNADO', REFUND_REQUESTED: 'ESTORNADO',
      CANCELLED: 'CANCELADO', PAYMENT_DELETED: 'CANCELADO',
    };
    const status = statusMap[payload.payment.status];
    if (!status) return null;
    return {
      externalId: payload.payment.id, externalReference: payload.payment.externalReference, status,
      eventId: typeof payload.id === 'string' ? payload.id : undefined,
    };
  }
}
