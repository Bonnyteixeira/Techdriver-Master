import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// "Avaliar viagem" — POST /ratings (backend/src/ratings). fromUserId/
// toUserId/tenantId nunca são enviados daqui: o backend os resolve do JWT +
// dos participantes reais da corrida (ver RatingsService.create — P7
// hardening), então o cliente só manda o que ele realmente decide.
export const ratingsService = {
  async avaliarMotorista(rideId: string, score: number, comment?: string, tags?: string[]): Promise<void> {
    // F7-03: tags só vão quando há alguma (o servidor valida contra o catálogo).
    await api.post(Endpoints.RATINGS, { rideId, target: 'DRIVER', score, comment, ...(tags?.length ? { tags } : {}) });
  },

  async jaAvaliei(rideId: string): Promise<boolean> {
    const { data } = await api.get(Endpoints.RATINGS, { params: { rideId, target: 'DRIVER', limit: 1 } });
    return Array.isArray(data?.data) && data.data.length > 0;
  },
};

// P1-07: a tela mostrava "Avaliação enviada!" mesmo quando o POST falhava.
// 409 = já existe avaliação desta corrida (outro aparelho, toque duplo) — para
// o passageiro isso é sucesso. Qualquer outra falha fica visível e a nota não
// é dada como enviada.
export type ResultadoFalhaAvaliacao = { jaAvaliada: true } | { jaAvaliada: false; mensagem: string };

export function classificarFalhaAvaliacao(err: unknown): ResultadoFalhaAvaliacao {
  const resp = (err as { response?: { status?: number; data?: { message?: unknown } } })?.response;
  if (resp?.status === 409) return { jaAvaliada: true };
  const msg = resp?.data?.message;
  return {
    jaAvaliada: false,
    mensagem: typeof msg === 'string' && msg ? msg : 'Não foi possível enviar a avaliação. Verifique sua conexão e tente novamente.',
  };
}
