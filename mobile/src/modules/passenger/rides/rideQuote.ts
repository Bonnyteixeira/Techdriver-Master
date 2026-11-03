import { RideEstimateDto } from '../types/rideRequest.types';

// RN-041 / P0-12 — cotação travada. A estimativa do servidor devolve um
// `quoteId` com validade curta; POST /corridas exige esse `quoteId` e cobra o
// preço travado nele (o app nunca manda valor). Aqui só a decisão de quando a
// cotação que o passageiro está vendo ainda serve para confirmar.

/** Margem para a cotação não vencer no caminho até o servidor. */
export const MARGEM_VALIDADE_MS = 15_000;

/** Códigos de recusa da cotação no create (CotacaoService no backend). */
const CODIGOS_COTACAO = ['COTACAO_OBRIGATORIA', 'COTACAO_INVALIDA', 'COTACAO_EXPIRADA', 'COTACAO_JA_USADA', 'COTACAO_DIVERGENTE'];

export const normalizarCupom = (c?: string | null) => (c ? c.trim().toUpperCase() : undefined);

/**
 * A cotação `estimate` (emitida com `cupomCotado`) ainda pode ser usada para
 * criar a corrida com `cupomAtual`? Sem quoteId, vencendo ou com cupom
 * diferente do que foi cotado → precisa de uma cotação nova.
 */
export function precisaNovaCotacao(
  estimate: RideEstimateDto | null, cupomCotado: string | undefined, cupomAtual: string | undefined, agora = Date.now(),
): boolean {
  if (!estimate?.quoteId || !estimate.expiraEm) return true;
  if (new Date(estimate.expiraEm).getTime() - agora < MARGEM_VALIDADE_MS) return true;
  return normalizarCupom(cupomCotado) !== normalizarCupom(cupomAtual);
}

/** O erro do create foi recusa da cotação (refazer a estimativa resolve)? */
export function erroDeCotacao(err: any): boolean {
  const code = err?.response?.data?.code ?? err?.response?.data?.message?.code;
  return typeof code === 'string' && CODIGOS_COTACAO.includes(code);
}

/** A cotação nova mudou o valor que o passageiro viu (centavos)? */
export function precoMudou(anterior: RideEstimateDto | null, nova: RideEstimateDto): boolean {
  return Math.round((anterior?.total ?? -1) * 100) !== Math.round(nova.total * 100);
}
