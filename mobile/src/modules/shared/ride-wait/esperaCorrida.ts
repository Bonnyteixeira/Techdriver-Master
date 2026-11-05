// RN-057 / RN-058 — espera no embarque. O servidor fecha a taxa no embarque
// (CorridasService.iniciar → calcularTaxaEspera); aqui a mesma conta só para
// o contador ao vivo do motorista e do passageiro. Lógica pura (jest-expo).

export interface EsperaEmbarque {
  toleranciaMin: number;
  valorPorMinuto: number;
  maxMinutos: number;
  /** Valor fechado pelo servidor no embarque; null antes dele. */
  taxaEspera: number | null;
}

export interface SituacaoEspera {
  decorridoMs: number;
  /** ms até acabar a tolerância (0 = já acabou). */
  restanteGratisMs: number;
  minutosCobrados: number;
  valor: number;
}

export function situacaoEspera(waitingStartedAt: string | null | undefined, agoraMs: number, regra: EsperaEmbarque | null | undefined): SituacaoEspera {
  const inicio = waitingStartedAt ? new Date(waitingStartedAt).getTime() : agoraMs;
  const decorridoMs = Math.max(0, agoraMs - inicio);
  const tolMs = Math.max(0, regra?.toleranciaMin ?? 0) * 60_000;
  const porMin = Math.max(0, regra?.valorPorMinuto ?? 0);
  let minutos = porMin > 0 ? Math.max(0, Math.floor(decorridoMs / 60_000) - (regra?.toleranciaMin ?? 0)) : 0;
  const max = Math.max(0, regra?.maxMinutos ?? 0);
  if (max > 0) minutos = Math.min(minutos, max);
  return {
    decorridoMs,
    restanteGratisMs: Math.max(0, tolMs - decorridoMs),
    minutosCobrados: minutos,
    valor: Math.round(minutos * porMin * 100) / 100,
  };
}

export function formatMMSS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(totalSec / 60)).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`;
}

const brl = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;

// Linha mostrada ao passageiro com o motorista no local.
export function textoEsperaPassageiro(sit: SituacaoEspera, regra: EsperaEmbarque | null | undefined): string {
  const base = `O motorista está aguardando há ${formatMMSS(sit.decorridoMs)}.`;
  if (!regra || regra.valorPorMinuto <= 0) return base;
  if (sit.restanteGratisMs > 0) {
    return `${base} Sem taxa de espera por mais ${formatMMSS(sit.restanteGratisMs)}; depois, ${brl(regra.valorPorMinuto)} por minuto.`;
  }
  return `${base} Taxa de espera até agora: ${brl(sit.valor)}.`;
}
