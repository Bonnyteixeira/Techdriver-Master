// F5-02 — ETA real do motorista (GET /corridas/:id/eta). Antes a corrida
// aceita não mostrava tempo nenhum. Lógica pura (jest-expo).

export interface EtaCorrida {
  alvo: 'EMBARQUE' | 'PARADA' | 'DESTINO';
  minutos: number;
  distanciaKm: number;
  fonte: 'ROTA_REAL' | 'ESTIMATIVA_LINHA_RETA';
  /** F5-08 — rota real codificada (Google); null no fallback. */
  polyline?: string | null;
  calculadoAt: string;
}

/** Intervalo de atualização do ETA (o endpoint é limitado a 12/min). */
export const ETA_INTERVALO_MS = 30_000;

export function textoEta(eta: EtaCorrida | null | undefined): string | null {
  if (!eta) return null;
  const km = eta.distanciaKm.toFixed(1).replace('.', ',');
  const aprox = eta.fonte === 'ROTA_REAL' ? '' : 'cerca de ';
  const tempo = eta.minutos <= 1 ? 'menos de 1 min' : `${aprox}${eta.minutos} min`;
  switch (eta.alvo) {
    case 'EMBARQUE': return `Motorista chega em ${tempo} (${km} km)`;
    case 'PARADA': return `Próxima parada em ${tempo} (${km} km)`;
    default: return `Chegada ao destino em ${tempo} (${km} km)`;
  }
}
