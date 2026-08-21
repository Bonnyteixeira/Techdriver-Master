import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export interface GeofenceOverlay {
  id: string;
  tipoDesenho: 'POLIGONO' | 'CIRCULO';
  poligono: { lat: number; lng: number }[];
  circuloCentro: { lat: number; lng: number } | null;
  circuloRaioMetros: number;
  cor: string;
}

export type StatusOperacionalNivel = 'baixo' | 'moderado' | 'alto';

export interface GasStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address: string | null;
  openNow: boolean | null;
}

export interface StatusOperacional {
  nivel: StatusOperacionalNivel;
  motoristasOnline: number;
  corridasPendentes: number;
}

// Serviços de apoio da Home ("Centro Operacional Inteligente") — mesmo
// padrão de melhor esforço silencioso já usado no resto do app (heatmap,
// GPS): nunca lança erro pra UI, sempre degrada pra null/[] em vez de
// derrubar a tela.
export const homeIntelligenceService = {
  async geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
    try {
      const { data } = await api.get(Endpoints.TRACKING_GEOCODE, { params: { address } });
      const r = data?.data;
      return r ? { lat: r.lat, lng: r.lng } : null;
    } catch {
      return null;
    }
  },

  // Cobertura da Roads API é histórica/restrita a poucos países — fora dela
  // volta null, e o velocímetro simplesmente não mostra limite (não é bug).
  async getSpeedLimitKmh(lat: number, lng: number): Promise<number | null> {
    try {
      const { data } = await api.get(Endpoints.TRACKING_SPEED_LIMIT, { params: { lat, lng } });
      return data?.data?.speedLimitKmh ?? null;
    } catch {
      return null;
    }
  },

  async getGeofences(): Promise<GeofenceOverlay[]> {
    try {
      const { data } = await api.get(Endpoints.GEOFENCES_LIST);
      return (data?.data ?? []).map((g: any) => ({
        id: g.id,
        tipoDesenho: g.tipoDesenho,
        poligono: g.poligono ?? [],
        circuloCentro: g.circuloCentro ?? null,
        circuloRaioMetros: Number(g.circuloRaioMetros ?? 0),
        cor: g.cor ?? '#0055FF',
      }));
    } catch {
      return [];
    }
  },

  async getNearbyGasStations(lat: number, lng: number): Promise<GasStation[]> {
    try {
      const { data } = await api.get(Endpoints.TRACKING_GAS_STATIONS, { params: { lat, lng } });
      return data?.data ?? [];
    } catch {
      return [];
    }
  },

  async getStatusOperacional(): Promise<StatusOperacional | null> {
    try {
      const { data } = await api.get(Endpoints.CORRIDA_STATUS_OPERACIONAL);
      return data?.data ?? null;
    } catch {
      return null;
    }
  },
};
