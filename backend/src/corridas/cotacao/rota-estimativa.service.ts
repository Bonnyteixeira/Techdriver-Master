import { Injectable } from '@nestjs/common';
import { MapsService } from '../../tracking/maps.service';
import { haversineKm } from '../../common/utils/haversine.util';

// ─── RN-042 (parte estimativa) — distância e tempo da cotação ───────────────
//
// Antes: soma de trechos em linha reta (haversine) a 30 km/h, sem nada na
// resposta dizendo que era uma aproximação — uma rua que contorna um rio
// cotava como se o carro fosse em linha reta.
//
// Agora: rota real pela Routes API do Google (MapsService.computeRoute, com as
// paradas como `intermediates`). Quando a rota real não está disponível (sem
// chave, API não habilitada no projeto — B-07 —, cota, timeout), o FALLBACK
// DOCUMENTADO é: soma haversine dos trechos × FATOR_ROTA_LINHA_RETA, tempo a
// VELOCIDADE_MEDIA_URBANA_KMH. A resposta sempre declara qual dos dois foi
// usado (`fonteRota`), e a cotação guarda isso — nunca um número aproximado
// apresentado como exato.
//
// O fechamento pelo trajeto real (tracking) é da Etapa 6 (P0-10).

export type FonteRota = 'ROTA_REAL' | 'ESTIMATIVA_LINHA_RETA';

/** Razão típica distância-por-rua / linha-reta em malha urbana brasileira. */
export const FATOR_ROTA_LINHA_RETA = 1.3;
export const VELOCIDADE_MEDIA_URBANA_KMH = 30;

export interface RotaEstimada {
  distanciaKm: number;
  tempoMin: number;
  fonteRota: FonteRota;
  /** Polyline codificada (Google) da rota real, passando pelas paradas. null no fallback. */
  polyline: string | null;
}

type Ponto = { lat: number; lng: number };

// Cache curto: a tela recalcula a estimativa a cada troca de categoria/serviço
// com os MESMOS pontos — sem isso cada toque pagaria uma rota nova no Google e
// categorias diferentes poderiam cotar distâncias diferentes.
const CACHE_TTL_MS = 2 * 60 * 1000;
const CACHE_MAX = 2000;

@Injectable()
export class RotaEstimativaService {
  private readonly cache = new Map<string, { at: number; rota: RotaEstimada }>();

  constructor(private readonly maps: MapsService) {}

  async calcular(tenantId: string, pontos: Ponto[]): Promise<RotaEstimada> {
    const chave = `${tenantId}|${pontos.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';')}`;
    const hit = this.cache.get(chave);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.rota;

    const real = await this.maps.computeRoute(pontos, tenantId).catch(() => null);
    const rota: RotaEstimada = real && real.distanceKm > 0
      ? {
        distanciaKm: +real.distanceKm.toFixed(1),
        tempoMin: Math.max(1, real.durationMinutes),
        fonteRota: 'ROTA_REAL',
        polyline: real.polyline,
      }
      : estimativaLinhaReta(pontos);

    if (this.cache.size >= CACHE_MAX) this.cache.clear();
    this.cache.set(chave, { at: Date.now(), rota });
    return rota;
  }
}

/**
 * F2-07 — tempo de CHEGADA do motorista mais próximo da categoria (não a
 * duração da viagem). A distância vem da busca de proximidade do despacho
 * (linha reta até a última posição do motorista); o tempo usa o mesmo
 * fallback declarado (× FATOR_ROTA_LINHA_RETA a VELOCIDADE_MEDIA_URBANA_KMH) —
 * uma rota paga por motorista a cada lista de categorias não compensa para
 * uma prévia. Sem motorista no raio → null.
 */
export interface EtaMotorista {
  minutos: number;
  distanciaKm: number;
  fonte: 'ESTIMATIVA_LINHA_RETA';
}

export function etaChegadaMotorista(distanciaLinhaRetaKm: number | null | undefined): EtaMotorista | null {
  if (distanciaLinhaRetaKm == null || !Number.isFinite(distanciaLinhaRetaKm) || distanciaLinhaRetaKm < 0) return null;
  const distanciaKm = +(distanciaLinhaRetaKm * FATOR_ROTA_LINHA_RETA).toFixed(1);
  return {
    minutos: Math.max(1, Math.round((distanciaKm / VELOCIDADE_MEDIA_URBANA_KMH) * 60)),
    distanciaKm,
    fonte: 'ESTIMATIVA_LINHA_RETA',
  };
}

/** Fallback documentado (RN-042): haversine × fator de rota, a velocidade média urbana. */
export function estimativaLinhaReta(pontos: Ponto[]): RotaEstimada {
  let linhaReta = 0;
  for (let i = 0; i < pontos.length - 1; i++) {
    linhaReta += haversineKm(pontos[i].lat, pontos[i].lng, pontos[i + 1].lat, pontos[i + 1].lng);
  }
  const distanciaKm = +(linhaReta * FATOR_ROTA_LINHA_RETA).toFixed(1);
  return {
    distanciaKm,
    tempoMin: Math.round((distanciaKm / VELOCIDADE_MEDIA_URBANA_KMH) * 60),
    fonteRota: 'ESTIMATIVA_LINHA_RETA',
    polyline: null,
  };
}
