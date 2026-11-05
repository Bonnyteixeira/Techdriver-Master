import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// RN-076 / D7 — avaliação pulável com lembrete. Pular não descarta nada: a
// corrida fica pendente no servidor (GET /ratings/pendentes) até ser avaliada
// ou o prazo de 7 dias acabar. O passageiro recebe UM lembrete na próxima
// abertura do app por corrida; o motorista avalia depois pela lista
// (TELA-37, DRIVER_RATE_PASSENGER_LATER).
export interface AvaliacaoPendente {
  rideId: string;
  alvo: 'DRIVER' | 'PASSENGER';
  nome: string | null;
  origemEndereco: string;
  destinoEndereco: string;
  valorTotal: number | null;
  finalizadoAt: string;
  prazoAte: string;
}

const CHAVE_LEMBRADAS = '@techdriver:avaliacao-lembretes-v1';
const MAX_LEMBRADAS = 50;

// "Próxima abertura": uma verificação por execução do app, não a cada foco da Home.
let verificadoNestaSessao = false;

export const pendingRatingsService = {
  async listar(): Promise<AvaliacaoPendente[]> {
    const { data } = await api.get(Endpoints.RATINGS_PENDENTES);
    return (data?.data ?? []) as AvaliacaoPendente[];
  },
};

/** Primeira pendente (mais recente) que ainda não ganhou lembrete. */
export function escolherLembrete(pendentes: AvaliacaoPendente[], jaLembradas: string[]): AvaliacaoPendente | null {
  const vistas = new Set(jaLembradas);
  return pendentes.find((p) => !vistas.has(p.rideId)) ?? null;
}

async function lerLembradas(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(CHAVE_LEMBRADAS);
    const lista = raw ? JSON.parse(raw) : [];
    return Array.isArray(lista) ? lista.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function marcarLembrada(rideId: string): Promise<void> {
  const atual = await lerLembradas();
  const nova = [rideId, ...atual.filter((x) => x !== rideId)].slice(0, MAX_LEMBRADAS);
  await AsyncStorage.setItem(CHAVE_LEMBRADAS, JSON.stringify(nova)).catch(() => {});
}

/**
 * Devolve a avaliação a lembrar nesta abertura do app (no máximo uma vez por
 * sessão e uma vez por corrida), já marcando como lembrada. Falha de rede ou
 * de armazenamento nunca bloqueia a Home: só não lembra.
 */
export async function lembreteDaAbertura(): Promise<AvaliacaoPendente | null> {
  if (verificadoNestaSessao) return null;
  verificadoNestaSessao = true;
  try {
    const [pendentes, lembradas] = await Promise.all([pendingRatingsService.listar(), lerLembradas()]);
    const alvo = escolherLembrete(pendentes, lembradas);
    if (alvo) await marcarLembrada(alvo.rideId);
    return alvo;
  } catch {
    return null;
  }
}

/** Só para testes. */
export function __resetSessaoLembrete(): void {
  verificadoNestaSessao = false;
}
