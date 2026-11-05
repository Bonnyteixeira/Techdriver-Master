import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { PassengerCardDto, PassengerCardTipo, RidePaymentMethod } from './payment.types';

// ─────────────────────────────────────────────────────────────────────────────
//  Pagamento da corrida no app (Etapa 2). O app só REFLETE o que o servidor
//  configurou: quais formas a cidade aceita e por qual gateway (CAP-02), o
//  status real do pagamento (F3-16) e o Pix pós-pago com a validade do
//  servidor (TELA-18/19). Nenhum valor, gateway ou prazo decidido aqui.
// ─────────────────────────────────────────────────────────────────────────────

export interface MetodoCorridaDisponivel {
  metodo: RidePaymentMethod;
  disponivel: boolean;
  motivo?: string;
}

/** CAP-02 — GET /passengers/me/payment-config (chave PÚBLICA do gateway, nunca a secreta). */
export interface ConfigPagamentoCorrida {
  metodos: MetodoCorridaDisponivel[];
  cartao: { provider: string; tenantPaymentProviderId: string; chavePublica: string | null } | null;
  pix: { provider: string; expiraEmMinutos: number } | null;
}

/** Status do `payments` da corrida (backend PaymentStatus). */
export type StatusPagamento =
  | 'PENDENTE' | 'PROCESSANDO' | 'APROVADO' | 'RECUSADO' | 'ESTORNADO' | 'CANCELADO'
  | 'AUTORIZADO' | 'ESTORNO_PENDENTE' | 'ESTORNADO_PARCIAL' | 'EXPIRADO';

/** GET /corridas/:id/pagamento — visão do passageiro dono. */
export interface PagamentoCorridaDto {
  corridaId: string;
  metodo: RidePaymentMethod | null;
  pagamentoStatus: string | null;
  status: StatusPagamento | null;
  valor: number | null;
  cartaoId: string | null;
  pixQrCode: string | null;
  pixPayload: string | null;
  pixExpiraEm: string | null;
  motivoRecusa: string | null;
  podeTentarNovamente: boolean;
}

export interface CadastroCartaoPreparado {
  provider: string;
  tenantPaymentProviderId: string;
  chavePublica: string;
  clientSecret: string;
  setupId: string;
}

export const ridePaymentService = {
  async getConfig(): Promise<ConfigPagamentoCorrida> {
    const { data } = await api.get(Endpoints.PASSENGER_PAYMENT_CONFIG);
    return data.data;
  },

  async getPagamento(corridaId: string): Promise<PagamentoCorridaDto> {
    const { data } = await api.get(Endpoints.CORRIDA_PAGAMENTO(corridaId));
    return data.data;
  },

  /** F3-13 — nova tentativa NA MESMA corrida (outro cartão, o mesmo, ou Pix pós-pago). */
  async novaTentativa(corridaId: string, metodo: RidePaymentMethod, cartaoId?: string | null): Promise<PagamentoCorridaDto> {
    const { data } = await api.post(Endpoints.CORRIDA_PAGAMENTO_NOVA_TENTATIVA(corridaId), { metodo, ...(cartaoId ? { cartaoId } : {}) });
    return data.data;
  },

  /** CAP-11 / TELA-19 — gera um novo Pix depois do vencimento. */
  async reemitirPix(corridaId: string): Promise<PagamentoCorridaDto> {
    const { data } = await api.post(Endpoints.CORRIDA_PAGAMENTO_PIX_REEMITIR(corridaId));
    return data.data;
  },

  /** P0-01 — prepara o SetupIntent no gateway resolvido para o tenant. */
  async prepararCartao(): Promise<CadastroCartaoPreparado> {
    const { data } = await api.post(Endpoints.PASSENGER_CARD_SETUP);
    return data.data;
  },

  /** P0-01 — confirma o cartão cadastrado no aparelho: só o id do SetupIntent trafega (nunca PAN/CVV). */
  async confirmarCartao(setupId: string, tipo?: PassengerCardTipo): Promise<PassengerCardDto> {
    const { data } = await api.post(Endpoints.PASSENGER_CARDS, { setupId, ...(tipo ? { tipo } : {}) });
    return data.data;
  },
};

// ─── Regras de tela (puras, testadas) ───────────────────────────────────────

/** RN-045 / CAP-02 — o app nunca oferece um método que o servidor recusaria. */
export function opcaoDisponivel(config: ConfigPagamentoCorrida | null, metodo: RidePaymentMethod): { disponivel: boolean; motivo?: string } {
  if (!config) return { disponivel: true };
  const item = config.metodos.find((m) => m.metodo === metodo);
  if (!item) return { disponivel: false, motivo: 'Forma de pagamento indisponível nesta cidade.' };
  return { disponivel: item.disponivel, motivo: item.motivo };
}

/** TELA-16 / F3-02 — cartões compatíveis com o método escolhido (crédito × débito). */
export function cartoesDoMetodo(cards: PassengerCardDto[], metodo: RidePaymentMethod): PassengerCardDto[] {
  if (metodo === 'CARTAO_CREDITO') return cards.filter((c) => c.tipo === 'CREDITO');
  if (metodo === 'CARTAO_DEBITO') return cards.filter((c) => c.tipo === 'DEBITO');
  return [];
}

/** Cartão pré-selecionado: o principal compatível, senão o primeiro compatível. */
export function cartaoInicial(cards: PassengerCardDto[], metodo: RidePaymentMethod): string | null {
  const compat = cartoesDoMetodo(cards, metodo);
  return (compat.find((c) => c.isPrincipal) ?? compat[0])?.id ?? null;
}

/** RN-051 / T-04 — chave única por TENTATIVA de solicitar (o retry da mesma tentativa reusa). */
export function novaChaveIdempotencia(agora: number = Date.now(), aleatorio: () => number = Math.random): string {
  const r = () => Math.floor(aleatorio() * 0x100000000).toString(16).padStart(8, '0');
  return `corrida-${agora.toString(36)}-${r()}${r()}`;
}

/** P0-04 / TELA-20 — depois de criar: cartão recusado vai para a tela de falha; o resto segue para a busca. */
export function destinoAposSolicitar(pagamento: { status: string } | null | undefined): 'BUSCA' | 'FALHA' {
  return pagamento?.status === 'RECUSADO' ? 'FALHA' : 'BUSCA';
}

/** F3-13 / TELA-20 — depois da nova tentativa: recusou de novo fica na tela de falha; o resto segue. */
export function aposNovaTentativa(p: Pick<PagamentoCorridaDto, 'status'>): 'BUSCA' | 'RECUSADO' {
  return p.status === 'RECUSADO' ? 'RECUSADO' : 'BUSCA';
}

/** F3-16 — etapa "Pagamento validado" com o status REAL (antes era fixa). */
export function etapaPagamento(metodo: RidePaymentMethod | null | undefined, status: StatusPagamento | null | undefined): {
  concluida: boolean; label: string;
} {
  if (!metodo || metodo === 'DINHEIRO') return { concluida: true, label: 'Pagamento em dinheiro na entrega' };
  if (metodo === 'PIX') {
    if (status === 'APROVADO') return { concluida: true, label: 'Pix pago' };
    return { concluida: true, label: 'Pix no fim da corrida' };
  }
  if (metodo === 'CARTEIRA_DIGITAL') return { concluida: true, label: 'Saldo da carteira reservado' };
  switch (status) {
    case 'AUTORIZADO':
    case 'APROVADO':
      return { concluida: true, label: 'Pagamento validado' };
    case 'RECUSADO':
      return { concluida: false, label: 'Pagamento recusado' };
    case 'ESTORNO_PENDENTE':
    case 'ESTORNADO':
    case 'ESTORNADO_PARCIAL':
      return { concluida: false, label: 'Pagamento estornado' };
    default:
      return { concluida: false, label: 'Validando pagamento…' };
  }
}

/** TELA-18/19 — estado do Pix pós-pago a partir do servidor (validade é sempre a do servidor). */
export function estadoPix(p: Pick<PagamentoCorridaDto, 'status' | 'pixPayload' | 'pixExpiraEm'> | null, agora: number = Date.now()):
  'GERANDO' | 'PAGAR' | 'EXPIRADO' | 'PAGO' | 'ESTORNADO' {
  if (!p) return 'GERANDO';
  if (p.status === 'APROVADO') return 'PAGO';
  if (p.status === 'ESTORNADO' || p.status === 'ESTORNADO_PARCIAL' || p.status === 'ESTORNO_PENDENTE') return 'ESTORNADO';
  if (p.status === 'EXPIRADO') return 'EXPIRADO';
  if (p.pixExpiraEm && new Date(p.pixExpiraEm).getTime() <= agora) return 'EXPIRADO';
  return p.pixPayload ? 'PAGAR' : 'GERANDO';
}

/** Segundos até o Pix vencer (contagem do servidor), nunca negativo. */
export function segundosRestantes(pixExpiraEm: string | null | undefined, agora: number = Date.now()): number | null {
  if (!pixExpiraEm) return null;
  return Math.max(0, Math.floor((new Date(pixExpiraEm).getTime() - agora) / 1000));
}

export function mmss(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function mensagemDeErro(err: any, padrao: string): string {
  const msg = err?.response?.data?.message;
  if (Array.isArray(msg)) return msg[0] ?? padrao;
  return typeof msg === 'string' && msg ? msg : padrao;
}
