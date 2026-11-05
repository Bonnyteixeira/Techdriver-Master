import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// MEN-05/MEN-10/MEN-11 · DIA-01 — "Meu Plano e Pagamentos" do motorista. Tudo
// vem do servidor (modalidades que a franquia configurou, valores, meios,
// parcelas, boletos e o Pix da diária); o app nunca decide valor ou gateway.

export type MeioMensalidade = 'BOLETO' | 'PIX' | 'CREDITO' | 'DEBITO';
export type BillingType = 'COMMISSION' | 'DAILY_FEE' | 'MONTHLY_SUBSCRIPTION' | 'HYBRID';
export type ParcelaStatus = 'PENDENTE' | 'PAGA' | 'ATRASADA' | 'CANCELADA';

export interface ModalidadeDto {
  id: string;
  nome: string;
  billingType: BillingType;
  valor: number;
  percentual: number | null;
  meios: { meio: MeioMensalidade; maxParcelas: number }[];
  liberacaoAutomatica: boolean;
}

export interface MeuPlanoDto {
  planoAtualId: string | null;
  modalidades: ModalidadeDto[];
  assinatura: { id: string; planId: string; meio: MeioMensalidade | null; parcelas: number; status: string; expiresAt: string | null } | null;
}

export interface ParcelaDto {
  id: string;
  ciclo: number;
  numero: number;
  totalParcelas: number;
  meio: MeioMensalidade;
  valor: number;
  custoBoleto: number;
  valorTotal: number;
  vencimento: string;
  status: ParcelaStatus;
  paidAt: string | null;
  boletoUrl: string | null;
  boletoLinhaDigitavel: string | null;
  pixPayload: string | null;
  pixQrCode: string | null;
  pendencia: string | null;
}

export interface DiariaDto {
  referenceDate: string;
  exigeDiaria: boolean;
  valor: number | null;
  status: 'PAGA' | 'PENDENTE' | 'ATRASADA' | null;
  pagamentoStatus: string | null;
  liberacaoAutomatica: boolean;
  pixPayload: string | null;
  pixQrCode: string | null;
  pixExpiraEm: string | null;
}

export const planoService = {
  async meuPlano(): Promise<MeuPlanoDto> {
    const { data } = await api.get(Endpoints.DRIVER_PLANO);
    return data.data;
  },
  async trocarModalidade(planId: string, meio?: MeioMensalidade, parcelas?: number): Promise<MeuPlanoDto> {
    const { data } = await api.patch(Endpoints.DRIVER_PLANO, { planId, ...(meio ? { meio } : {}), ...(parcelas ? { parcelas } : {}) });
    return data.data;
  },
  async parcelas(): Promise<ParcelaDto[]> {
    const { data } = await api.get(Endpoints.DRIVER_MENSALIDADE_PARCELAS);
    return data.data;
  },
  async gerarCobrancaParcela(id: string): Promise<ParcelaDto> {
    const { data } = await api.post(Endpoints.DRIVER_MENSALIDADE_PARCELA_COBRANCA(id));
    return data.data;
  },
  async diaria(): Promise<DiariaDto> {
    const { data } = await api.get(Endpoints.DRIVER_DIARIA);
    return data.data;
  },
  async gerarPixDiaria(): Promise<DiariaDto> {
    const { data } = await api.post(Endpoints.DRIVER_DIARIA_PIX);
    return data.data;
  },
};

// ─── Regras de tela (puras, testadas) ───────────────────────────────────────

export const ROTULO_MODALIDADE: Record<BillingType, string> = {
  MONTHLY_SUBSCRIPTION: 'Assinatura mensal', DAILY_FEE: 'Diária', HYBRID: 'Híbrido', COMMISSION: 'Comissão por corrida',
};

export const ROTULO_MEIO: Record<MeioMensalidade, string> = {
  BOLETO: 'Boleto', PIX: 'Pix', CREDITO: 'Cartão de crédito', DEBITO: 'Cartão de débito',
};

export const temMensalidade = (t: BillingType) => t === 'MONTHLY_SUBSCRIPTION' || t === 'HYBRID';

/** Parcelas em aberto (a pagar) × histórico (pagas/canceladas). */
export function separarParcelas(parcelas: ParcelaDto[]): { abertas: ParcelaDto[]; historico: ParcelaDto[] } {
  const abertas = parcelas.filter((p) => p.status === 'PENDENTE' || p.status === 'ATRASADA')
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const historico = parcelas.filter((p) => p.status === 'PAGA' || p.status === 'CANCELADA');
  return { abertas, historico };
}

/** Rótulo de status da parcela para o app. */
export function rotuloParcela(p: Pick<ParcelaDto, 'status' | 'numero' | 'totalParcelas'>): string {
  const n = p.totalParcelas > 1 ? `Parcela ${p.numero}/${p.totalParcelas}` : 'Mensalidade';
  const st = { PENDENTE: 'em aberto', ATRASADA: 'vencida', PAGA: 'paga', CANCELADA: 'cancelada' }[p.status];
  return `${n} · ${st}`;
}

/** DIA-01 — o que mostrar na seção da diária. */
export function estadoDiaria(d: DiariaDto | null): 'NAO_SE_APLICA' | 'PAGA' | 'AGUARDANDO_LIBERACAO' | 'PAGAR' | 'GERAR' {
  if (!d || !d.exigeDiaria) return 'NAO_SE_APLICA';
  if (d.status === 'PAGA') return 'PAGA';
  if (d.pagamentoStatus === 'APROVADO') return 'AGUARDANDO_LIBERACAO';
  if (d.pixPayload) return 'PAGAR';
  return 'GERAR';
}

export function dataBR(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
