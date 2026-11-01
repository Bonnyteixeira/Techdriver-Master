import * as Location from 'expo-location';
import { FranchiseLocation } from '../onboarding.types';
import { brazilianStateName } from '@shared/constants/brazilianStates';

// COMP-F0-01 (PRD) — detecção da cidade por GPS no onboarding. Só SUGERE uma
// cidade entre as que têm franquia ATIVA (GET /public/franchise-locations);
// a escolha continua sendo do usuário, e nada é enviado ao backend além do
// que a Localização já enviava (o tenantId escolhido).

function normalizar(v: string | null | undefined): string {
  return String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

// region do reverse geocode pode vir como sigla ("SP") ou nome ("São Paulo").
export function casarCidade(
  locations: FranchiseLocation[],
  endereco: { city?: string | null; subregion?: string | null; region?: string | null; isoCountryCode?: string | null },
): FranchiseLocation | null {
  const cidades = [endereco.city, endereco.subregion].map(normalizar).filter(Boolean);
  const regiao = normalizar(endereco.region);
  const pais = (endereco.isoCountryCode ?? '').toUpperCase();
  return locations.find((l) => {
    if (pais && l.pais && l.pais.toUpperCase() !== pais) return false;
    if (!cidades.includes(normalizar(l.cidade))) return false;
    if (!regiao) return true;
    return normalizar(l.estado) === regiao || normalizar(l.pais === 'BR' ? brazilianStateName(l.estado) : l.estado) === regiao;
  }) ?? null;
}

export type ResultadoGps =
  | { status: 'encontrada'; location: FranchiseLocation }
  | { status: 'nao_atendida' | 'sem_permissao' | 'erro'; mensagem: string };

export async function detectarCidadePorGps(locations: FranchiseLocation[]): Promise<ResultadoGps> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return { status: 'sem_permissao', mensagem: 'Sem permissão de localização — escolha a cidade na lista.' };
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const [end] = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
    const achada = end ? casarCidade(locations, end) : null;
    if (achada) return { status: 'encontrada', location: achada };
    return { status: 'nao_atendida', mensagem: end?.city ? `Ainda não atendemos ${end.city}. Escolha uma cidade da lista.` : 'Não identificamos sua cidade. Escolha na lista.' };
  } catch {
    return { status: 'erro', mensagem: 'Não foi possível obter sua localização. Escolha a cidade na lista.' };
  }
}
