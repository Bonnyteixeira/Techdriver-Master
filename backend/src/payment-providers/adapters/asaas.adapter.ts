import { Injectable, Logger } from '@nestjs/common';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, CreateSubscriptionParams, ChargeResult, WebhookResult,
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
