import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type EarningsPeriod = 'today' | 'week' | 'month';

export interface ResumoGanhos {
  period: EarningsPeriod;
  total: number;
  corridas: number;
  ticketMedio: number;
  km: number;
  taxaCancelamento: number;
  porCategoria: { categoriaId: string; nome: string; total: number; corridas: number; pct: number }[];
  porServico: { servicoId: string; nome: string; total: number; corridas: number }[];
  comparativoSemana: { atual: number; anterior: number };
  series: { label: string; value: number }[];
}

export const earningsService = {
  async getResumo(period: EarningsPeriod = 'week'): Promise<ResumoGanhos> {
    const { data } = await api.get(Endpoints.CORRIDA_MINHAS_GANHOS, { params: { period } });
    return data.data as ResumoGanhos;
  },
};
