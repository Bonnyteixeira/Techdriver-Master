import { haversineKm } from '../../common/utils/haversine.util';
import { FATOR_ROTA_LINHA_RETA } from '../cotacao/rota-estimativa.service';

// ─────────────────────────────────────────────────────────────────────────────
//  P0-10 / T-05 / RN-042 (parte fechamento) — distância e duração do
//  FECHAMENTO medidas no servidor, nunca vindas do app.
//
//  Antes: o app mandava `distanciaKm`/`duracaoMinutos` (a ESTIMATIVA do aceite,
//  RideLifecycleContainer) e o servidor só capava contra a linha reta.
//  Agora:
//   • duração  = relógio do servidor, `iniciado_at` → instante do fechamento;
//   • distância = trilha de GPS gravada durante a viagem (`tracking_locations`
//     com o `ride_id`, pings do motorista atribuído, já resolvidos pelo JWT),
//     limpa de saltos de GPS e de ruído parado; lacuna longa sem ping vira
//     trecho em linha reta × FATOR_ROTA_LINHA_RETA (mesmo fator da estimativa);
//   • sem trilha utilizável (app fechado, poucos pings) → rota real
//     origem→paradas→destino (Google Routes, RotaEstimativaService), que por
//     sua vez cai no fallback declarado de linha reta;
//   • a trilha é capada por um teto relativo à rota planejada (os pings também
//     saem do aparelho): ninguém fecha 300 km numa corrida de 5 km.
//  A fonte usada fica gravada na corrida (`fonte_distancia_fechamento`).
// ─────────────────────────────────────────────────────────────────────────────

export type FonteDistanciaFechamento = 'TRILHA_GPS' | 'ROTA_REAL' | 'ESTIMATIVA_LINHA_RETA';

export interface PontoTrilha { lat: number; lng: number; em: Date }

/** Velocidade acima disto entre dois pings é salto de GPS, não deslocamento. */
export const VELOCIDADE_MAXIMA_PLAUSIVEL_KMH = 180;
/** Deslocamento menor que isto (parado no semáforo, ruído) não soma distância. */
export const RUIDO_GPS_KM = 0.015;
/** Intervalo sem ping acima disto é lacuna: o trecho vale linha reta × fator de rota. */
export const LACUNA_TRILHA_SEG = 120;
/** Trilha só é usada com ao menos isto de pings válidos... */
export const MINIMO_PONTOS_TRILHA = 3;
/** ...cobrindo ao menos esta fração da duração da viagem. */
export const COBERTURA_MINIMA_TRILHA = 0.5;
/** Teto da distância medida: max(planejada × fator, piso) e nunca acima do teto absoluto. */
export const TETO_FATOR_SOBRE_PLANEJADA = 2.5;
export const TETO_PISO_KM = 5;
export const TETO_ABSOLUTO_KM = 300;
export const TETO_DURACAO_MIN = 600;

export interface ResultadoTrilha {
  distanciaKm: number;
  pontosUsados: number;
  descartados: number;
  lacunas: number;
  /** Segundos entre o primeiro e o último ping usados. */
  coberturaSeg: number;
}

export function distanciaDaTrilha(pontos: PontoTrilha[]): ResultadoTrilha {
  const validos = pontos
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0) && p.em instanceof Date && !isNaN(p.em.getTime()))
    .sort((a, b) => a.em.getTime() - b.em.getTime());
  if (validos.length === 0) return { distanciaKm: 0, pontosUsados: 0, descartados: 0, lacunas: 0, coberturaSeg: 0 };

  let ancora = validos[0];
  let total = 0;
  let usados = 1;
  let descartados = 0;
  let lacunas = 0;
  let ultimoUsado = ancora;
  for (let i = 1; i < validos.length; i++) {
    const p = validos[i];
    const dtSeg = (p.em.getTime() - ancora.em.getTime()) / 1000;
    if (dtSeg <= 0) continue;
    const d = haversineKm(ancora.lat, ancora.lng, p.lat, p.lng);
    if (d / (dtSeg / 3600) > VELOCIDADE_MAXIMA_PLAUSIVEL_KMH) { descartados++; continue; }
    if (d < RUIDO_GPS_KM) continue;
    if (dtSeg > LACUNA_TRILHA_SEG) { total += d * FATOR_ROTA_LINHA_RETA; lacunas++; } else total += d;
    ancora = p;
    ultimoUsado = p;
    usados++;
  }
  return {
    distanciaKm: +total.toFixed(2),
    pontosUsados: usados,
    descartados,
    lacunas,
    coberturaSeg: Math.max(0, (ultimoUsado.em.getTime() - validos[0].em.getTime()) / 1000),
  };
}

/** A trilha cobre a viagem o bastante para valer como medição? */
export function trilhaUtilizavel(t: ResultadoTrilha, duracaoMin: number): boolean {
  if (t.pontosUsados < MINIMO_PONTOS_TRILHA) return false;
  if (duracaoMin < 2) return t.distanciaKm > 0;
  return t.coberturaSeg >= duracaoMin * 60 * COBERTURA_MINIMA_TRILHA;
}

export function tetoDistanciaKm(planejadaKm: number): number {
  if (!(planejadaKm > 0)) return TETO_ABSOLUTO_KM;
  return Math.min(TETO_ABSOLUTO_KM, Math.max(planejadaKm * TETO_FATOR_SOBRE_PLANEJADA, TETO_PISO_KM));
}
