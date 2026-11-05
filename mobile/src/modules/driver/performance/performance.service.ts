import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// RN-074 / TELA-39 — DRIVER_PERFORMANCE. Os números vêm prontos do servidor
// (GET /corridas/minhas/desempenho, janela de 30 dias); o app só formata.
// Taxa null = sem dados no período (nunca exibida como 0% ou 100%).
export interface DesempenhoMotorista {
  periodoDias: number;
  ofertasRespondidas: number;
  aceitas: number;
  recusadas: number;
  finalizadas: number;
  canceladasPeloMotorista: number;
  taxaAceitacao: number | null;
  taxaCancelamento: number | null;
  notaMedia: number | null;
  totalAvaliacoes: number;
}

export const performanceService = {
  async obter(): Promise<DesempenhoMotorista> {
    const { data } = await api.get(Endpoints.CORRIDA_MINHAS_DESEMPENHO);
    return data?.data as DesempenhoMotorista;
  },
};

export function formatarTaxa(v: number | null): string {
  return v == null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

export function formatarNota(v: number | null): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
