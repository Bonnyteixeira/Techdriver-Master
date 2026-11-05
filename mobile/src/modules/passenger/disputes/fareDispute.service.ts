import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// P1-09 / RN-068 — contestação de valor da corrida (backend/src/contestacoes).
// O valor da corrida e o teto do valor contestado são conferidos no servidor;
// o app só manda o que o passageiro decide.
export type ContestacaoMotivo =
  | 'COBRANCA_INDEVIDA' | 'ROTA_MAIS_LONGA' | 'TAXA_ESPERA' | 'PEDAGIO'
  | 'CUPOM_NAO_APLICADO' | 'CORRIDA_NAO_REALIZADA' | 'OUTRO';
export type ContestacaoStatus = 'ABERTA' | 'EM_ANALISE' | 'PROCEDENTE' | 'IMPROCEDENTE';

export interface Contestacao {
  id: string;
  corridaId: string;
  motivo: ContestacaoMotivo;
  descricao: string;
  valorCorrida: number;
  valorContestado: number | null;
  status: ContestacaoStatus;
  resposta: string | null;
  valorReembolso: number | null;
  decididaAt: string | null;
  reembolsadaAt: string | null;
  createdAt: string;
}

export const MOTIVO_LABEL: Record<ContestacaoMotivo, string> = {
  COBRANCA_INDEVIDA: 'Cobrança indevida',
  ROTA_MAIS_LONGA: 'Rota mais longa que o necessário',
  TAXA_ESPERA: 'Taxa de espera',
  PEDAGIO: 'Pedágio',
  CUPOM_NAO_APLICADO: 'Cupom não aplicado',
  CORRIDA_NAO_REALIZADA: 'Corrida não realizada',
  OUTRO: 'Outro',
};

export const STATUS_LABEL: Record<ContestacaoStatus, string> = {
  ABERTA: 'Recebida',
  EM_ANALISE: 'Em análise',
  PROCEDENTE: 'Aceita',
  IMPROCEDENTE: 'Não aceita',
};

/** "12,50" / "12.5" → 12.5; vazio → undefined; inválido → NaN (a tela mostra o erro). */
export function parseValorContestado(texto: string): number | undefined {
  const t = texto.trim();
  if (!t) return undefined;
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

export const fareDisputeService = {
  async daCorrida(corridaId: string): Promise<Contestacao | null> {
    const { data } = await api.get(Endpoints.CONTESTACAO_CORRIDA(corridaId));
    return (data?.data ?? null) as Contestacao | null;
  },

  async abrir(corridaId: string, payload: { motivo: ContestacaoMotivo; descricao: string; valorContestado?: number }): Promise<Contestacao> {
    const { data } = await api.post(Endpoints.CONTESTACAO_CORRIDA(corridaId), payload);
    return data.data as Contestacao;
  },
};
