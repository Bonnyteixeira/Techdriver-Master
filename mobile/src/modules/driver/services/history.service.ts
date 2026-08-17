import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type HistoryStatusFilter = 'FINALIZADA' | 'CANCELADA' | undefined;
export type HistoryPeriodo = 'hoje' | 'semana' | 'mes' | undefined;

// Mesmos filtros aceitos por GET /corridas/minhas e .../minhas/resumo-periodo
// (ver MinhasFiltros em corridas.service.ts) — `dataInicial`/`dataFinal` só
// precisam ser enviados pro filtro "Personalizado"; os demais (Hoje/Semana/
// Mês) mandam `periodo` e deixam o servidor resolver o intervalo.
export interface HistoryFiltros {
  status?: HistoryStatusFilter;
  categoriaId?: string;
  periodo?: HistoryPeriodo;
  dataInicial?: string;
  dataFinal?: string;
  search?: string;
}

export interface HistoryResumo {
  corridas: number;
  ganho: number;
  km: number;
  tempoOnlineMinutos: number;
}

export const historyService = {
  async getMinhas(filtros: HistoryFiltros, page = 1, limit = 20) {
    const { data } = await api.get(Endpoints.CORRIDA_MINHAS, { params: { ...filtros, page, limit } });
    return data as { data: any[]; meta: { total: number; page: number; limit: number; totalPages: number } };
  },

  async getResumo(filtros: HistoryFiltros) {
    const { data } = await api.get(Endpoints.CORRIDA_MINHAS_RESUMO, { params: filtros });
    return data.data as HistoryResumo;
  },
};
