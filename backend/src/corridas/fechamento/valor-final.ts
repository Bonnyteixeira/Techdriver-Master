// ─────────────────────────────────────────────────────────────────────────────
//  P0-10 / RN-042 (fechamento) — relação entre o valor COTADO (RN-041, preço
//  travado na solicitação, com a dinâmica — inclusive por demanda e a do
//  horário do agendamento) e o valor FINAL.
//
//   • Trajeto real dentro da tolerância da cotação → vale o preço travado: a
//     corrida é precificada com a distância/tempo e a tarifa base da cotação.
//   • Fora da tolerância (desvio, destino trocado no caminho, trânsito muito
//     acima do previsto) → recalculado pela distância/tempo MEDIDOS no
//     servidor, mas com a MESMA dinâmica da cotação (nunca a do instante do
//     fim da corrida — a demanda do momento não reprecifica uma corrida já
//     cotada).
//   • Sem cotação (painel/atendimento) → recalculado pelo medido, com a
//     dinâmica do instante da solicitação.
//  Pedágio e taxa de espera somam por fora; o cupom é aplicado no fechamento
//  (RN-041/RN-063).
// ─────────────────────────────────────────────────────────────────────────────

export type CriterioValorFinal = 'COTACAO' | 'TRAJETO_REAL' | 'SEM_COTACAO';

/** Distância real pode divergir da cotada em até max(15%, 1 km). */
export const TOLERANCIA_DISTANCIA_PCT = 15;
export const TOLERANCIA_DISTANCIA_MIN_KM = 1;
/** Duração real pode passar da cotada em até 50% + 10 min (trânsito comum não reprecifica). */
export const TOLERANCIA_TEMPO_PCT = 50;
export const TOLERANCIA_TEMPO_MIN = 10;

export function trajetoDentroDaCotacao(
  cotada: { distanciaKm: number; tempoMin: number },
  real: { distanciaKm: number; duracaoMinutos: number },
): boolean {
  const dCot = Math.max(0, Number(cotada.distanciaKm) || 0);
  const tCot = Math.max(0, Number(cotada.tempoMin) || 0);
  const folgaKm = Math.max(dCot * TOLERANCIA_DISTANCIA_PCT / 100, TOLERANCIA_DISTANCIA_MIN_KM);
  if (Math.abs(real.distanciaKm - dCot) > folgaKm) return false;
  return real.duracaoMinutos <= tCot * (1 + TOLERANCIA_TEMPO_PCT / 100) + TOLERANCIA_TEMPO_MIN;
}

/**
 * Dinâmica travada na cotação. Cotação anterior às colunas
 * `acrescimo_percentual`/`acrescimo_fixo` → deriva o percentual de
 * taxasAdicionais ÷ tarifaBase (fixo 0), a mesma conta do motor de tarifa.
 */
export function dinamicaDaCotacao(c: {
  acrescimoPercentual?: number | null; acrescimoFixo?: number | null; taxasAdicionais?: number | null; tarifaBase?: number | null;
}): { percentual: number; fixo: number } {
  if (c.acrescimoPercentual != null || c.acrescimoFixo != null) {
    return { percentual: Number(c.acrescimoPercentual) || 0, fixo: Number(c.acrescimoFixo) || 0 };
  }
  const base = Number(c.tarifaBase) || 0;
  const taxas = Number(c.taxasAdicionais) || 0;
  return { percentual: base > 0 ? +((taxas / base) * 100).toFixed(4) : 0, fixo: 0 };
}

// ─── F6-02 — taxa de espera calculada no servidor ──────────────────────────
// Antes vinha digitada pelo motorista. Agora: minutos entre o início da espera
// no embarque (`waiting_started_at`, ou o "CHEGUEI" — `arrived_at`) e o início
// da viagem (`iniciado_at`), menos o tempo de espera gratuito da franquia
// (CORRIDAS_CONFIG.tempoMaximoEsperaMinutos), × preço por minuto da categoria
// (preço do Franqueado). Sem preço por minuto na categoria = sem taxa.
export const TAXA_ESPERA_MAX = 200;
export const ESPERA_MAX_MINUTOS_COBRADOS = 60;

export function taxaEsperaServidor(p: {
  inicioEspera: Date | string | null | undefined; embarque: Date | string | null | undefined;
  gratuitoMin: number; precoMinuto: number;
}): { minutosCobrados: number; valor: number } {
  const ini = p.inicioEspera ? new Date(p.inicioEspera).getTime() : NaN;
  const fim = p.embarque ? new Date(p.embarque).getTime() : NaN;
  const preco = Math.max(0, Number(p.precoMinuto) || 0);
  if (!Number.isFinite(ini) || !Number.isFinite(fim) || fim <= ini || !(preco > 0)) return { minutosCobrados: 0, valor: 0 };
  const esperados = (fim - ini) / 60_000;
  const minutosCobrados = Math.min(ESPERA_MAX_MINUTOS_COBRADOS, Math.max(0, Math.floor(esperados - Math.max(0, Number(p.gratuitoMin) || 0))));
  return { minutosCobrados, valor: Math.min(TAXA_ESPERA_MAX, +(minutosCobrados * preco).toFixed(2)) };
}

// ─── F6-02 — pedágio declarado pelo motorista ──────────────────────────────
// Não há fonte automática de pedágio: o motorista declara, o servidor valida
// (número finito, ≥ 0, 2 casas, teto da franquia —
// CORRIDAS_CONFIG.pedagioMaximoPorCorrida, padrão R$ 100,00) e o valor aparece
// destacado no recibo do passageiro (contestável — RN-068). Acima do teto é
// limitado e gera SECURITY_EVENT.
export const PEDAGIO_MAXIMO_PADRAO = 100;

export function pedagioValidado(declarado: unknown, teto: number): { valor: number; limitado: boolean } {
  const n = Number(declarado);
  if (!Number.isFinite(n) || n <= 0) return { valor: 0, limitado: n < 0 };
  const limite = Math.max(0, Number(teto) || 0);
  const valor = +Math.min(n, limite).toFixed(2);
  return { valor, limitado: valor !== +n.toFixed(2) };
}
