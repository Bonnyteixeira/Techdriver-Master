import type { EffectiveDispatchConfig } from '../dispatch/dispatch.service';

// P0-08 / RN-053 — regras puras da janela de busca e do timer por oferta.
//
// Antes, a janela inteira era `tempoAceiteSeg` contado de `created_at`: uma
// corrida Pix (que espera o webhook) ou com aprovação operacional (que
// espera o gestor) chegava ao despacho com a janela já gasta, e mesmo no
// caminho feliz cabia no máximo UMA expansão de raio (15 s de janela contra
// 10 s entre expansões). Agora são dois relógios distintos, ambos medidos
// pelo Postgres (nunca `Date.now()` contra coluna lida pelo TypeORM — ver
// CorridasService.tempoDoDespacho):
//   • janela de BUSCA — começa em `despacho_iniciado_at` e cabe todas as
//     expansões configuradas + um tempo de aceite inteiro pra última onda;
//   • timer da OFERTA — cada motorista convocado tem o seu próprio
//     `tempoAceiteSeg`, a partir do instante em que a oferta chegou a ele
//     (`ofertas_enviadas_em`). Oferta vencida sai da lista de convocados e
//     a corrida passa ao próximo (P1-02).
// Nenhum campo novo no painel: a janela deriva só da configuração que a
// Central de Despacho já tem (raio inicial/máximo, incremento, tempo entre
// expansões, tempo de aceite).

/** Quantas expansões de raio cabem entre o raio inicial e o máximo. */
export function totalExpansoes(cfg: Pick<EffectiveDispatchConfig, 'expandirAutomatico' | 'raioInicialKm' | 'raioMaximoKm' | 'incrementoKm'>): number {
  if (!cfg.expandirAutomatico) return 0;
  const faixa = Number(cfg.raioMaximoKm) - Number(cfg.raioInicialKm);
  const passo = Number(cfg.incrementoKm);
  if (!(faixa > 0) || !(passo > 0)) return 0;
  return Math.ceil(faixa / passo - 1e-9);
}

/** Duração total da busca, em segundos, contada do início do despacho. */
export function janelaBuscaSeg(cfg: Pick<EffectiveDispatchConfig, 'expandirAutomatico' | 'raioInicialKm' | 'raioMaximoKm' | 'incrementoKm' | 'tempoEntreExpansoesSeg' | 'tempoAceiteSeg'>): number {
  return totalExpansoes(cfg) * Math.max(1, Number(cfg.tempoEntreExpansoesSeg)) + Math.max(1, Number(cfg.tempoAceiteSeg));
}

/** Raio da onda `onda` (0 = raio inicial), nunca acima do teto. */
export function raioDaOnda(cfg: Pick<EffectiveDispatchConfig, 'raioInicialKm' | 'raioMaximoKm' | 'incrementoKm'>, onda: number): number {
  return Math.min(Number(cfg.raioInicialKm) + onda * Number(cfg.incrementoKm), Number(cfg.raioMaximoKm));
}

/** Onda de expansão devida no instante `decorridoSeg` da busca. */
export function ondaDevida(cfg: Pick<EffectiveDispatchConfig, 'expandirAutomatico' | 'raioInicialKm' | 'raioMaximoKm' | 'incrementoKm' | 'tempoEntreExpansoesSeg'>, decorridoSeg: number): number {
  const total = totalExpansoes(cfg);
  if (total === 0) return 0;
  return Math.min(total, Math.floor(Math.max(0, decorridoSeg) / Math.max(1, Number(cfg.tempoEntreExpansoesSeg))));
}

export type OfertasEnviadasEm = Record<string, number>;

/**
 * Instante (epoch em segundos, relógio do Postgres) em que a oferta chegou ao
 * motorista. Corrida anterior a esta mudança não tem o mapa: vale o início do
 * despacho (`inicioEpoch`), que é o comportamento antigo.
 */
export function ofertaEnviadaEm(ofertas: OfertasEnviadasEm | null | undefined, motoristaId: string, inicioEpoch: number): number {
  const v = ofertas?.[motoristaId];
  return typeof v === 'number' && Number.isFinite(v) ? v : inicioEpoch;
}

/**
 * Segundos que ainda restam na oferta de um motorista — limitada também pelo
 * fim da janela de busca (oferta repassada no último segundo não estica a
 * busca). Negativo/zero = vencida.
 */
export function segundosRestantesOferta(params: {
  ofertas: OfertasEnviadasEm | null | undefined; motoristaId: string;
  agoraEpoch: number; inicioEpoch: number; tempoAceiteSeg: number; janelaSeg: number;
}): number {
  const enviada = ofertaEnviadaEm(params.ofertas, params.motoristaId, params.inicioEpoch);
  const fimOferta = enviada + params.tempoAceiteSeg;
  const fimJanela = params.inicioEpoch + params.janelaSeg;
  return Math.min(fimOferta, fimJanela) - params.agoraEpoch;
}

/** Separa os convocados em oferta ainda válida × oferta vencida. */
export function particionarConvocados(params: {
  convocados: string[]; ofertas: OfertasEnviadasEm | null | undefined;
  agoraEpoch: number; inicioEpoch: number; tempoAceiteSeg: number; janelaSeg: number;
}): { ativos: string[]; vencidos: string[] } {
  const ativos: string[] = [];
  const vencidos: string[] = [];
  for (const motoristaId of params.convocados) {
    const restante = segundosRestantesOferta({ ...params, motoristaId });
    (restante > 0 ? ativos : vencidos).push(motoristaId);
  }
  return { ativos, vencidos };
}
