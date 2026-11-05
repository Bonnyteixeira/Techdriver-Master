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
  /**
   * CAP-14 — validade do Pix em MINUTOS (não por dia). Adapter com
   * `capacidades().expiracaoPixMinutos` aplica no gateway; os demais caem na
   * expiração por dia (`dueDate`) e o servidor expira pela coluna
   * `pix_expira_em` (job de expiração) — nunca confia só no gateway.
   */
  expiraEmMinutos?: number;
  /**
   * RN-051 / CAP-06 — chave determinística da operação (ex.: `<payment.id>:pix:1`).
   * Repassada ao gateway que suporta (Stripe `Idempotency-Key`, Mercado Pago
   * `X-Idempotency-Key`, PagBank `x-idempotency-key`): retry da mesma operação
   * nunca cobra duas vezes.
   */
  idempotencyKey?: string;
}

export interface ChargeResult {
  externalId: string;
  status: string;
  pixQrCode?: string;
  pixPayload?: string;
  boletoUrl?: string;
  boletoLinhaDigitavel?: string;
}

export type SituacaoGateway = 'APROVADO' | 'RECUSADO' | 'ESTORNADO' | 'CANCELADO' | 'PENDENTE' | 'IGNORAR'
  // CAP-04/CAP-08 — cartão pré-autorizado (valor reservado, ainda não capturado).
  | 'AUTORIZADO'
  // CAP-05/CAP-08 — estorno de parte do valor capturado.
  | 'ESTORNADO_PARCIAL';

export interface WebhookResult {
  externalId: string;
  externalReference?: string;
  status: SituacaoGateway;
  /** RN-051 — id do EVENTO no gateway (Stripe `evt_…`, Asaas `evt_…`), base da deduplicação em `webhook_events`. */
  eventId?: string;
  /** CAP-08 — estorno parcial: valor estornado acumulado (R$). */
  valorEstornado?: number;
}

/** Status de uma consulta ao gateway — `situacao` normalizada (CAP-12: confirmação por consulta). */
export interface StatusGateway {
  status: string;
  value: number;
  situacao?: SituacaoGateway;
}

// ─── CAP-01 — capacidades declaradas por adapter ────────────────────────────
// O roteador nunca descobre uma capacidade ausente pelo erro genérico do
// adapter: cada gateway declara o que faz; sem a capacidade, o roteador pula
// para o próximo da cadeia (failover antes do envio) ou recusa explicitamente.
export interface CapacidadesGateway {
  pix: boolean;
  boleto: boolean;
  /** Cadastro de cartão no aparelho com chave pública (SDK do gateway) — PAN/CVV nunca passam pelo backend. */
  tokenizacaoCliente: boolean;
  /** Cobrança/pré-autorização com o cartão salvo (PaymentMethod/token). */
  cartaoSalvo: boolean;
  preAutorizacao: boolean;
  /** Captura de valor MENOR que o autorizado (o resto é liberado). */
  capturaParcial: boolean;
  estornoParcial: boolean;
  /** Webhook com assinatura criptográfica sobre o corpo (HMAC). Sem isso, confirmação só por consulta (CAP-12). */
  webhookAssinado: boolean;
  /** Repassa Idempotency-Key ao gateway. */
  idempotencia: boolean;
  expiracaoPixMinutos: boolean;
}

export type CapacidadeGateway = keyof CapacidadesGateway;

// ─── CAP-03 — cadastro de cartão pela interface ─────────────────────────────
export interface PrepararCadastroCartaoParams {
  /** Customer já existente no gateway (reaproveitado entre cartões do mesmo passageiro). */
  clienteExternoId?: string | null;
  customerName: string;
  customerEmail?: string;
  /** passageiro.id — metadado de conciliação. */
  externalReference: string;
  idempotencyKey?: string;
}

export interface CadastroCartaoPreparado {
  clienteExternoId: string;
  /** Id da intenção de cadastro no gateway (Stripe: SetupIntent `seti_…`). */
  setupId: string;
  /** Segredo de uso único entregue ao SDK do app — nunca a chave secreta do gateway. */
  clientSecret: string;
  /** Chave pública do gateway (Stripe `pk_…`) — a única credencial que sai do servidor. */
  chavePublica: string;
}

export interface CartaoCadastrado {
  clienteExternoId: string;
  /** Token reutilizável do cartão no gateway (Stripe PaymentMethod `pm_…`). */
  tokenCartao: string;
  bandeira: string | null;
  ultimos4: string | null;
  expMes: number | null;
  expAno: number | null;
  /** credit | debit | prepaid | unknown — coerência crédito × débito (F3-05). */
  funcao: string | null;
  titular: string | null;
  /** Referência gravada na intenção de cadastro (passageiro.id) — anti-IDOR na confirmação. */
  externalReference?: string | null;
}

// ─── CAP-04 — pré-autorização e captura ─────────────────────────────────────
export interface AutorizarParams {
  clienteExternoId: string;
  tokenCartao: string;
  value: number;
  externalReference: string;
  description?: string;
  idempotencyKey?: string;
}

export interface AutorizacaoResult {
  externalId: string;
  /** AUTORIZADO (reservado, aguardando captura) · APROVADO (gateway capturou direto) · PENDENTE (exige ação, ex. 3DS). */
  situacao: 'AUTORIZADO' | 'APROVADO' | 'PENDENTE';
  status: string;
  valorAutorizado: number;
}

export interface CapturaResult {
  status: string;
  valorCapturado: number;
}

export interface EstornoOpcoes {
  /** CAP-05 — valor a estornar (R$). Ausente = estorno total. */
  valor?: number;
  idempotencyKey?: string;
}

// ─── CAP-07 / RN-047 — erros tipados de pagamento ───────────────────────────
// Regra do failover (RN-047): a cadeia de gateways só avança quando é CERTO
// que nada foi cobrado — erro antes do envio ou recusa definitiva de
// configuração (GatewayConfiguracaoError). Recusa do meio de pagamento
// (PagamentoRecusadoError) é definitiva e não tenta outro gateway. Qualquer
// resultado incerto (timeout, 5xx, rede — PagamentoIncertoError, e todo erro
// não tipado) NUNCA dispara failover: vai para conciliação por consulta, para
// não cobrar duas vezes.

/** O gateway recusou o pagamento em si (cartão negado, saldo, antifraude). Nada foi cobrado. */
export class PagamentoRecusadoError extends Error {
  constructor(message: string, readonly codigo?: string) {
    super(message);
    this.name = 'PagamentoRecusadoError';
  }
}

/** Gateway não pode atender a operação por configuração (sem credencial, 401/403, 4xx de validação, sandbox em produção). Nada foi cobrado — failover permitido. */
export class GatewayConfiguracaoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GatewayConfiguracaoError';
  }
}

/** CAP-01 — o gateway não tem a capacidade pedida (declarada em `capacidades()`). */
export class CapacidadeAusenteError extends GatewayConfiguracaoError {
  constructor(readonly gateway: string, readonly capacidade: CapacidadeGateway) {
    super(`O gateway ${gateway} não oferece a capacidade "${capacidade}".`);
    this.name = 'CapacidadeAusenteError';
  }
}

/** Resultado incerto (timeout, 5xx, rede): pode ou não ter sido cobrado. Conciliação, nunca failover. */
export class PagamentoIncertoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PagamentoIncertoError';
  }
}

/** Failover só para erro em que é certo que nada foi cobrado. */
export function permiteFailover(err: unknown): boolean {
  return err instanceof GatewayConfiguracaoError;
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

  /** CAP-01 — o que este gateway realmente faz. */
  capacidades(): CapacidadesGateway;

  createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult>;
  createCreditCard(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult>;
  createDebitCard(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult>;
  createBoleto(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult>;
  createSubscription(credentials: PaymentProviderCredentials, params: CreateSubscriptionParams): Promise<ChargeResult>;
  getStatus(credentials: PaymentProviderCredentials, externalId: string): Promise<StatusGateway>;
  /** CAP-05 — `opcoes.valor` estorna só parte (adapter sem `estornoParcial` recusa com CapacidadeAusenteError). */
  refund(credentials: PaymentProviderCredentials, externalId: string, opcoes?: EstornoOpcoes): Promise<{ status: string }>;
  cancel(credentials: PaymentProviderCredentials, externalId: string): Promise<{ status: string }>;
  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean;
  processWebhook(payload: unknown): WebhookResult | null;

  // CAP-03 — cadastro de cartão (só adapters com `tokenizacaoCliente`).
  prepararCadastroCartao?(credentials: PaymentProviderCredentials, params: PrepararCadastroCartaoParams): Promise<CadastroCartaoPreparado>;
  confirmarCadastroCartao?(credentials: PaymentProviderCredentials, setupId: string): Promise<CartaoCadastrado>;
  removerCartao?(credentials: PaymentProviderCredentials, tokenCartao: string): Promise<void>;

  // CAP-04 — pré-autorização e captura (só adapters com `preAutorizacao`).
  autorizar?(credentials: PaymentProviderCredentials, params: AutorizarParams): Promise<AutorizacaoResult>;
  /** `valor` ≤ autorizado (sem `capturaParcial`, só o valor cheio). Ausente = captura o autorizado. */
  capturar?(credentials: PaymentProviderCredentials, externalId: string, valor?: number, idempotencyKey?: string): Promise<CapturaResult>;
  cancelarAutorizacao?(credentials: PaymentProviderCredentials, externalId: string, idempotencyKey?: string): Promise<{ status: string }>;

  // Repasse/saque — opcionais (só adapters com API real de envio).
  /** Credenciais suficientes para transferir de verdade? (false = saque automático indisponível neste gateway) */
  podeTransferir?(credentials: PaymentProviderCredentials, destino: DestinoTransferencia): boolean;
  transfer?(credentials: PaymentProviderCredentials, params: TransferParams): Promise<TransferResult>;
  getTransfer?(credentials: PaymentProviderCredentials, externalId: string): Promise<TransferResult>;
  processTransferWebhook?(payload: unknown): TransferWebhookResult | null;
}
