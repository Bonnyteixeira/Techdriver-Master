import { Injectable, Logger } from '@nestjs/common';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, CreateSubscriptionParams, ChargeResult, WebhookResult,
  TransferParams, TransferResult, TransferStatus, TransferWebhookResult, TransferenciaRecusadaError,
} from '../interfaces/payment-provider.interface';
import { constantTimeEqual } from '../../common/utils/constant-time-equal.util';

// Adapter real da Asaas — substitui o antigo AsaasService fixo numa única
// conta global: agora recebe as credenciais do tenant resolvidas pelo
// PaymentRouterService a cada chamada, em vez de ler ASAAS_API_KEY do .env.
@Injectable()
export class AsaasAdapter implements IPaymentProvider {
  readonly code = 'ASAAS';
  private readonly logger = new Logger(AsaasAdapter.name);

  private baseUrl(credentials: PaymentProviderCredentials): string {
    return credentials.ambiente === 'Produção' ? 'https://api.asaas.com/api/v3' : 'https://sandbox.asaas.com/api/v3';
  }

  private async request<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown): Promise<T> {
    const key = credentials.secretKey?.trim();
    if (!key) {
      this.logger.warn(`[DRY-RUN] Asaas sem secretKey configurada — ${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'PENDING' } as unknown as T;
    }
    const res = await fetch(`${this.baseUrl(credentials)}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', access_token: key },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Asaas ${method} ${path} → ${res.status}: ${err}`);
    }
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

  private async createCharge(credentials: PaymentProviderCredentials, params: CreateChargeParams, billingType: 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BOLETO'): Promise<ChargeResult> {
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
      result.boletoUrl = payment.bankSlipUrl ?? `https://sandbox.asaas.com/dry-run/${payment.id}`;
      result.boletoLinhaDigitavel = payment.identificationField ?? '00000.00000 00000.000000 00000.000000 0 00000000000000';
    }
    return result;
  }

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createCharge(credentials, params, 'PIX');
  }

  createCreditCard(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createCharge(credentials, params, 'CREDIT_CARD');
  }

  createDebitCard(credentials: PaymentProviderCredentials, params: CreateChargeParams) {
    return this.createCharge(credentials, params, 'DEBIT_CARD');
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

  async getStatus(credentials: PaymentProviderCredentials, externalId: string) {
    const payment = await this.request<any>(credentials, 'GET', `/payments/${externalId}`);
    return { status: payment.status, value: Number(payment.value) };
  }

  async refund(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status: string }>(credentials, 'POST', `/payments/${externalId}/refund`);
    return { status: result.status };
  }

  async cancel(credentials: PaymentProviderCredentials, externalId: string) {
    const result = await this.request<{ status: string }>(credentials, 'DELETE', `/payments/${externalId}`);
    return { status: result?.status ?? 'CANCELADO' };
  }

  // Tokenização de cartão do passageiro (Onboarding Etapa 05, BR-PASS-011) —
  // fora do contrato IPaymentProvider de propósito: nenhum outro adapter
  // implementa isto ainda (PassengerPaymentMethodsService checa
  // `adapter instanceof AsaasAdapter` antes de chamar). Nunca recebe/devolve
  // PAN/CVV brutos além desta única chamada — quem persiste só guarda o
  // `creditCardToken` devolvido aqui.
  async tokenizeCard(
    credentials: PaymentProviderCredentials,
    params: {
      customerId?: string; customerName: string; customerDocument: string; customerEmail?: string;
      holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string; remoteIp: string;
    },
  ): Promise<{ customerId: string; creditCardToken: string; creditCardNumber: string; creditCardBrand: string }> {
    const customerId = params.customerId ?? await this.ensureCustomer(credentials, {
      externalReference: '', value: 0, dueDate: '',
      customerName: params.customerName, customerDocument: params.customerDocument, customerEmail: params.customerEmail,
    });

    const key = credentials.secretKey?.trim();
    if (!key) {
      this.logger.warn('[DRY-RUN] Asaas sem secretKey configurada — tokenizeCreditCard');
      return {
        customerId,
        creditCardToken: `dry_token_${Date.now()}`,
        creditCardNumber: `**** **** **** ${params.number.slice(-4)}`,
        creditCardBrand: 'DESCONHECIDA',
      };
    }

    const result = await this.request<{ creditCardToken: string; creditCardNumber: string; creditCardBrand: string }>(
      credentials, 'POST', `/customers/${customerId}/tokenizeCreditCard`,
      {
        creditCard: {
          holderName: params.holderName, number: params.number,
          expiryMonth: params.expiryMonth, expiryYear: params.expiryYear, ccv: params.ccv,
        },
        creditCardHolderInfo: { name: params.holderName, email: params.customerEmail, cpfCnpj: params.customerDocument },
        remoteIp: params.remoteIp,
      },
    );
    return { customerId, ...result };
  }

  // Cobrança real de cartão usando um token já emitido por tokenizeCard()
  // (Onboarding/Formas de Pagamento) — fora do contrato IPaymentProvider de
  // propósito, mesma razão de tokenizeCard logo acima (nenhum outro adapter
  // tem cartão tokenizado funcionando; PaymentsService checa
  // `instanceof AsaasAdapter` antes de chamar). Diferente de createCharge():
  // não chama ensureCustomer (o customerId já existe, veio da tokenização) e
  // manda `creditCardToken` no corpo — sem isso a Asaas rejeita cobrança de
  // cartão (exige creditCard OU creditCardToken, nunca nenhum dos dois).
  async chargeWithToken(
    credentials: PaymentProviderCredentials,
    customerId: string,
    creditCardToken: string,
    params: { externalReference: string; value: number; description?: string },
    billingType: 'CREDIT_CARD' | 'DEBIT_CARD',
  ): Promise<ChargeResult> {
    const payment = await this.request<any>(credentials, 'POST', '/payments', {
      customer: customerId,
      billingType,
      value: params.value,
      dueDate: new Date().toISOString().split('T')[0],
      description: params.description,
      externalReference: params.externalReference,
      creditCardToken,
    });
    return { externalId: payment.id, status: payment.status };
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
    return { externalId: payload.payment.id, externalReference: payload.payment.externalReference, status };
  }
}
