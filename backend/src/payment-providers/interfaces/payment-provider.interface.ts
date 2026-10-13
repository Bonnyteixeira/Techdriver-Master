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

// ─── Repasse / saque (transferência para a conta do motorista) ──────────
// Só os adapters com API real de envio implementam (Asaas /v3/transfers, Efí
// Pix-envio). Nunca há "dry-run" de transferência: sem credencial o adapter
// recusa (podeTransferir=false) — um saque jamais aparece como concluído sem
// confirmação real do gateway.
export type DestinoTransferencia =
  | { tipo: 'PIX'; chaveTipo: 'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM'; chave: string }
  | {
    tipo: 'CONTA'; bankCode: string; agency: string; account: string; accountDigit: string | null;
    holderName: string; holderCpf: string; accountType: 'CORRENTE' | 'POUPANCA';
  };

export interface TransferParams {
  /** Id do saque (WithdrawalRequest.id) — chave de conciliação no gateway. */
  externalReference: string;
  value: number;
  description: string;
  destino: DestinoTransferencia;
}

/** Status normalizado: CONCLUIDA (dinheiro enviado), PENDENTE (em processamento no gateway/banco), FALHOU (não enviado). */
export type TransferStatus = 'CONCLUIDA' | 'PENDENTE' | 'FALHOU';

export interface TransferResult {
  externalId: string;
  status: TransferStatus;
  gatewayStatus: string;
  motivoFalha?: string | null;
  comprovanteUrl?: string | null;
}

export interface TransferWebhookResult extends TransferResult {
  externalReference?: string | null;
}

/**
 * O gateway RECUSOU a transferência de forma definitiva (resposta 4xx /
 * validação) — com certeza nada foi enviado, o saldo pode ser devolvido.
 * Qualquer outro erro (timeout, 5xx, rede) é resultado INCERTO: o saque fica
 * em processamento para conciliação, nunca devolve o saldo às cegas.
 */
export class TransferenciaRecusadaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransferenciaRecusadaError';
  }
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

  // Repasse/saque — opcionais (só adapters com API real de envio).
  /** Credenciais suficientes para transferir de verdade? (false = saque automático indisponível neste gateway) */
  podeTransferir?(credentials: PaymentProviderCredentials, destino: DestinoTransferencia): boolean;
  transfer?(credentials: PaymentProviderCredentials, params: TransferParams): Promise<TransferResult>;
  getTransfer?(credentials: PaymentProviderCredentials, externalId: string): Promise<TransferResult>;
  processTransferWebhook?(payload: unknown): TransferWebhookResult | null;
}
