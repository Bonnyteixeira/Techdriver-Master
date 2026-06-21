import { api } from './api';
import type {
  Corrida,
  CorridaEstimativa,
  HistoricoCorrida,
  Coordenada,
  CategoriaCorrida,
  FormaPagamento,
  DadosAvaliacao,
} from '../types';

interface SolicitarCorridaInput {
  origemCoordenadas: Coordenada;
  origemNome: string;
  destinoCoordenadas: Coordenada;
  destinoNome: string;
  categoria: CategoriaCorrida;
  formaPagamento: FormaPagamento;
}

export const corridasService = {
  async calcularEstimativa(
    origem: Coordenada,
    destino: Coordenada,
  ): Promise<CorridaEstimativa[]> {
    const { data } = await api.post<CorridaEstimativa[]>('/rides/estimate', {
      origem,
      destino,
    });
    return data;
  },

  async solicitar(dados: SolicitarCorridaInput): Promise<Corrida> {
    const { data } = await api.post<Corrida>('/rides', dados);
    return data;
  },

  async buscarAtual(): Promise<Corrida | null> {
    try {
      const { data } = await api.get<Corrida>('/rides/current');
      return data;
    } catch {
      return null;
    }
  },

  async buscarPorId(id: string): Promise<Corrida> {
    const { data } = await api.get<Corrida>(`/rides/${id}`);
    return data;
  },

  async cancelar(id: string, motivo: string): Promise<void> {
    await api.post(`/rides/${id}/cancel`, { motivo });
  },

  // ── Motorista ─────────────────────────────────────────────────────────────

  async aceitar(id: string): Promise<Corrida> {
    const { data } = await api.post<Corrida>(`/rides/${id}/accept`);
    return data;
  },

  async recusar(id: string): Promise<void> {
    await api.post(`/rides/${id}/reject`);
  },

  async iniciar(id: string): Promise<Corrida> {
    const { data } = await api.post<Corrida>(`/rides/${id}/start`);
    return data;
  },

  async finalizar(id: string): Promise<Corrida> {
    const { data } = await api.post<Corrida>(`/rides/${id}/finish`);
    return data;
  },

  async atualizarLocalizacao(rideId: string, coordenada: Coordenada): Promise<void> {
    await api.post(`/tracking/location`, { rideId, ...coordenada });
  },

  // ── Avaliação ─────────────────────────────────────────────────────────────

  async avaliar(dados: DadosAvaliacao): Promise<void> {
    await api.post('/ratings', dados);
  },

  // ── Histórico ─────────────────────────────────────────────────────────────

  async historico(pagina = 1, limite = 20): Promise<HistoricoCorrida[]> {
    const { data } = await api.get<HistoricoCorrida[]>('/rides/history', {
      params: { page: pagina, limit: limite },
    });
    return data;
  },
};
