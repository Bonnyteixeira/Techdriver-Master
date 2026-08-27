import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { createCache } from '@core/cache/withCache';
import { useAppStore } from '@store/app.store';

export interface StrategicPoint {
  id: string;
  nome: string;
  tipo: string;
  lat: number;
  lng: number;
  endereco: string | null;
  descricao: string | null;
}

export interface UrbanEvent {
  id: string;
  nome: string;
  tipo: string;
  dataInicio: string;
  dataFim: string;
  lat: number | null;
  lng: number | null;
  local: string | null;
  impactoEsperado: 'BAIXO' | 'MEDIO' | 'ALTO' | 'MUITO_ALTO';
}

export interface MobilidadeAvaliacao {
  id: string;
  nome: string;
  duracaoNormalMinutos: number;
  duracaoComTransitoMinutos: number;
  nivelCongestionamento: 'LEVE' | 'MODERADO' | 'INTENSO';
}

export interface ZonaComMovimento {
  id: string;
  nome: string;
  cor: string;
  corridasRecentes: number;
  nivelDemanda: 'baixa' | 'media' | 'alta';
}

export interface WeatherData {
  temperaturaC: number;
  condicao: string;
  descricao: string;
  ventoKmh: number;
  umidade: number;
  chuvaProvavel: boolean;
}

export type NivelOperacional = 'baixo' | 'moderado' | 'alto';
export interface StatusOperacional {
  nivel: NivelOperacional;
  motoristasOnline: number;
  corridasPendentes: number;
}

const withCache = createCache('@techdriver/city-center-cache/');

// A cidade escolhida no onboarding (Localização) fica só como nome/UF no
// app.store — sem o UUID de `cities`, que os endpoints de Mobilidade/Clima
// exigem. Resolvido uma única vez por sessão (cache em memória do módulo,
// cidade muda raramente — só reabrindo Localização) via GET /cities/state/:uf,
// mesma rota já aberta a qualquer autenticado usada pelo Painel Master.
let cidadeIdCache: string | null | undefined;

async function resolveCidadeId(): Promise<string | null> {
  if (cidadeIdCache !== undefined) return cidadeIdCache;
  const { city, state } = useAppStore.getState();
  let resolved: string | null = null;
  if (city && state) {
    try {
      const { data } = await api.get(Endpoints.CITIES_BY_STATE(state));
      const match = (data?.data ?? []).find((c: any) => c.name?.toLowerCase() === city.toLowerCase());
      resolved = match?.id ?? null;
    } catch {
      resolved = null;
    }
  }
  cidadeIdCache = resolved;
  return resolved;
}

export const cityCenterService = {
  resolveCidadeId,

  async getStatusOperacional(): Promise<StatusOperacional | null> {
    return withCache('status-operacional', async () => {
      const { data } = await api.get(Endpoints.CORRIDA_STATUS_OPERACIONAL);
      return (data?.data ?? null) as StatusOperacional | null;
    }).catch(() => null);
  },

  async getZonasComMovimento(): Promise<ZonaComMovimento[]> {
    return withCache('zonas', async () => {
      const { data } = await api.get(Endpoints.URBAN_ZONAS_MOVIMENTO);
      return (data?.data ?? []) as ZonaComMovimento[];
    }).catch(() => []);
  },

  async getStrategicPoints(): Promise<StrategicPoint[]> {
    return withCache('pontos', async () => {
      const { data } = await api.get(Endpoints.URBAN_STRATEGIC_POINTS);
      return (data?.data ?? []) as StrategicPoint[];
    }).catch(() => []);
  },

  async getUrbanEvents(): Promise<UrbanEvent[]> {
    return withCache('eventos', async () => {
      const { data } = await api.get(Endpoints.URBAN_EVENTS, { params: { ativo: true } });
      return (data?.data ?? []) as UrbanEvent[];
    }).catch(() => []);
  },

  async getMobilidade(): Promise<MobilidadeAvaliacao[]> {
    const cidadeId = await resolveCidadeId();
    if (!cidadeId) return [];
    return withCache('mobilidade', async () => {
      const { data } = await api.get(Endpoints.URBAN_MOBILIDADE, { params: { cidadeId } });
      return (data?.data ?? []) as MobilidadeAvaliacao[];
    }).catch(() => []);
  },

  async getWeather(): Promise<WeatherData | null> {
    const cidadeId = await resolveCidadeId();
    if (!cidadeId) return null;
    return withCache('clima', async () => {
      const { data } = await api.get(Endpoints.URBAN_WEATHER, { params: { cidadeId } });
      return (data?.data ?? null) as WeatherData | null;
    }).catch(() => null);
  },
};
