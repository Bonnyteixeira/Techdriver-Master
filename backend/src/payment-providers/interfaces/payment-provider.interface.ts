// Contrato único que todo adapter de gateway implementa — o PaymentRouterService
// e o PaymentsService só conhecem esta interface, nunca uma classe concreta
// (AsaasAdapter/MercadoPagoAdapter/...) diretamente. RN oficial: Tenant →
// Regras → Payment Router → Gateway, nunca Tenant → Gateway.
export interface PaymentProviderCredentials {
  ambiente: 'Sandbox' | 'Produção';
  publicKey?: string | null;
  secretKey?: string | null;
  accessToken?: string | null;
  webhookSecret?: string | null;
  // Específico da Efí — a API Pix exige certificado mTLS (.p12/.pem em
  // base64) em toda requisição, e a cobrança PIX exige a chave Pix já
  // registrada na conta do tenant. Nenhum outro gateway usa estes campos.
  certificado?: string | null;
  chavePix?: string | null;
}

export interface CreateChargeParams {
  externalReference: string;
  value: number;
  dueDate: string;
  description?: string;
  customerName: string;
  customerDocument?: string;
  customerEmail?: string;
}

export interface ChargeResult {
  externalId: string;
  status: string;
  pixQrCode?: string;
  pixPayload?: string;
  boletoUrl?: string;
  boletoLinhaDigitavel?: string;
}

export interface WebhookResult {
  externalId: string;
  externalReference?: string;
  status: 'APROVADO' | 'RECUSADO' | 'ESTORNADO' | 'CANCELADO' | 'PENDENTE' | 'IGNORAR';
}

export interface CreateSubscriptionParams extends CreateChargeParams {
  cycle: 'WEEKLY' | 'MONTHLY';
}

export interface IPaymentProvider {
  readonly code: string;

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult>;
  createCreditCard(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult>;
  createDebitCard(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult>;
  createBoleto(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult>;
  createSubscription(credentials: PaymentProviderCredentials, params: CreateSubscriptionParams): Promise<ChargeResult>;
  getStatus(credentials: PaymentProviderCredentials, externalId: string): Promise<{ status: string; value: number }>;
  refund(credentials: PaymentProviderCredentials, externalId: string): Promise<{ status: string }>;
  cancel(credentials: PaymentProviderCredentials, externalId: string): Promise<{ status: string }>;
  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean;
  processWebhook(payload: unknown): WebhookResult | null;
}
