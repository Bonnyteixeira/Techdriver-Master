import type { CriteriosDesempenho, PoliticaProgressao, RespostaPolitica, SecaoPolitica } from '../../../../services/progressao.service';

export const valorSecao = <K extends keyof PoliticaProgressao>(p: RespostaPolitica, k: K): PoliticaProgressao[K] =>
  (p.escopo === 'MATRIZ' ? p.padrao : p.efetiva)[k];

export const personalizada = (p: RespostaPolitica, s: SecaoPolitica) => p.escopo === 'FRANQUIA' && p.secoesPersonalizadas.includes(s);

export const resumoCriterios = (c: CriteriosDesempenho | null): string => {
  if (!c) return 'Sem regra automática (só liberação manual)';
  const partes: string[] = [];
  if (c.minCorridas) partes.push(`${c.minCorridas} corridas`);
  if (c.diasMin) partes.push(`${c.diasMin} dias`);
  if (c.notaMin) partes.push(`nota ≥ ${c.notaMin.toFixed(2)}`);
  if (c.aceitacaoMin) partes.push(`aceitação ≥ ${c.aceitacaoMin}%`);
  if (c.cancelamentoMax < 100) partes.push(`cancelamento ≤ ${c.cancelamentoMax}%`);
  return partes.length ? partes.join(' · ') : 'Sem exigência';
};

export const dataHoraBR = (v?: string | null) => (v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const dataBR = (v?: string | null) => (v ? new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString('pt-BR') : '—');

export const TIPO_EVENTO: Record<string, { rotulo: string; cor: string }> = {
  ENTRADA: { rotulo: 'Entrada', cor: 'text-sky-300' },
  PROMOVIDO: { rotulo: 'Promoção', cor: 'text-emerald-300' },
  AVISO: { rotulo: 'Aviso', cor: 'text-amber-300' },
  RECUPERADO: { rotulo: 'Recuperado', cor: 'text-emerald-300' },
  REBAIXADO: { rotulo: 'Rebaixado', cor: 'text-red-300' },
  CONCEDIDO_MANUAL: { rotulo: 'Liberado (manual)', cor: 'text-blue-300' },
  REMOVIDO_MANUAL: { rotulo: 'Removido (manual)', cor: 'text-red-300' },
  NIVEL_SUBIU: { rotulo: 'Subiu de nível', cor: 'text-emerald-300' },
  NIVEL_CAIU: { rotulo: 'Nível alterado', cor: 'text-neutral-300' },
};
