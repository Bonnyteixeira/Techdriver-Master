import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// FINALIZADA/CANCELADA cobrem os chips de filtro do Histórico; EM_ANDAMENTO
// foi adicionado pro card "corrida em andamento" de RidesScreen.tsx — o
// backend já aceita qualquer CorridaStatus aqui (era só o tipo do mobile que
// restringia demais).
export type HistoryStatusFilter = 'FINALIZADA' | 'CANCELADA' | 'EM_ANDAMENTO' | undefined;
export type HistoryPeriodo = 'hoje' | 'semana' | 'mes' | undefined;

// Mesmos filtros aceitos por GET /corridas/minhas e .../minhas/resumo-periodo
// pro passageiro (ver findMinhasComoPassageiro em corridas.service.ts —
// mesma rota do Histórico do Motorista, o backend bifurca por role).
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
  valorGasto: number;
  km: number;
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

  // Detalhe completo (GET /corridas/:id) — campos base persistidos na
  // corrida (endereços, paradas, valores, pagamento, cupom, timestamps).
  async getDetalhe(id: string) {
    const { data } = await api.get(Endpoints.CORRIDA_DETALHE(id));
    return data.data;
  },

  // "Excluir do histórico" — soft-hide, some só da lista do próprio
  // passageiro (o registro real continua intacto pro financeiro/motorista).
  async ocultar(id: string): Promise<void> {
    await api.patch(Endpoints.CORRIDA_OCULTAR_HISTORICO(id));
  },
};
