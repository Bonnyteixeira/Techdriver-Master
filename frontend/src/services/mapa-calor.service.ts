// Módulo Mapa de Calor — real (GET /corridas/heatmap, backend/src/corridas
// CorridasService.getHeatmapData). "Região" é a franquia (tenant) real — não existem
// sub-áreas (Centro/Zona Norte/...) nem categoria vinculada à corrida nos dados reais,
// então esse recorte não aparece aqui (ver doc/ROADMAP.md). Também consumido por
// Analytics → Geográfico (modules/analytics/pages/geografico) — o gerador fictício antigo
// em modules/mapa-calor/pages/data.ts não tem mais consumidor nenhum.
import api from "./api";

export interface HeatPoint {
  lat: number;
  lng: number;
  weight: number;
}

export interface FranquiaHeatStats {
  tenantId: string;
  nome: string;
  corridas: number;
  finalizadas: number;
  canceladas: number;
  motoristasEnvolvidos: number;
  passageirosEnvolvidos: number;
  centro: { lat: number; lng: number };
  horariosPico: string[];
}

/** Totais agregados no backend (Gate 10) — o consumidor NÃO soma `franquias`. */
export interface HeatmapTotais {
  corridas: number;
  finalizadas: number;
  canceladas: number;
  motoristasEnvolvidos: number;
  passageirosEnvolvidos: number;
  regioesAtivas: number;
}

export interface HeatmapData {
  points: HeatPoint[];
  franquias: FranquiaHeatStats[];
  totais: HeatmapTotais;
  diaMaisMovimentado: string | null;
}

export type PeriodoFiltro = "Hoje" | "Ontem" | "Últimos 7 Dias" | "Últimos 15 Dias" | "Últimos 30 Dias" | "Personalizado";
export const PERIODOS: PeriodoFiltro[] = ["Hoje", "Ontem", "Últimos 7 Dias", "Últimos 15 Dias", "Últimos 30 Dias", "Personalizado"];

export type TipoVisualizacao = "Todas as Corridas" | "Corridas Finalizadas" | "Corridas Canceladas";
export const TIPOS_VISUALIZACAO: TipoVisualizacao[] = ["Todas as Corridas", "Corridas Finalizadas", "Corridas Canceladas"];

function inicioDoDia(d: Date): Date {
  const novo = new Date(d);
  novo.setHours(0, 0, 0, 0);
  return novo;
}

function periodoParaIntervalo(
  periodo: PeriodoFiltro,
  dataInicial?: string,
  dataFinal?: string
): { dataInicial?: string; dataFinal?: string } {
  const agora = new Date();
  switch (periodo) {
    case "Hoje":
      return { dataInicial: inicioDoDia(agora).toISOString(), dataFinal: agora.toISOString() };
    case "Ontem": {
      const ontem = new Date(agora);
      ontem.setDate(ontem.getDate() - 1);
      const inicio = inicioDoDia(ontem);
      const fim = new Date(inicio);
      fim.setHours(23, 59, 59, 999);
      return { dataInicial: inicio.toISOString(), dataFinal: fim.toISOString() };
    }
    case "Últimos 7 Dias": {
      const inicio = new Date(agora);
      inicio.setDate(inicio.getDate() - 7);
      return { dataInicial: inicioDoDia(inicio).toISOString(), dataFinal: agora.toISOString() };
    }
    case "Últimos 15 Dias": {
      const inicio = new Date(agora);
      inicio.setDate(inicio.getDate() - 15);
      return { dataInicial: inicioDoDia(inicio).toISOString(), dataFinal: agora.toISOString() };
    }
    case "Últimos 30 Dias": {
      const inicio = new Date(agora);
      inicio.setDate(inicio.getDate() - 30);
      return { dataInicial: inicioDoDia(inicio).toISOString(), dataFinal: agora.toISOString() };
    }
    case "Personalizado":
      return {
        dataInicial: dataInicial ? inicioDoDia(new Date(dataInicial)).toISOString() : undefined,
        dataFinal: dataFinal ? new Date(`${dataFinal}T23:59:59.999`).toISOString() : undefined,
      };
  }
}

function tipoVisualizacaoParaStatus(tipo: TipoVisualizacao): "FINALIZADA" | "CANCELADA" | undefined {
  if (tipo === "Corridas Finalizadas") return "FINALIZADA";
  if (tipo === "Corridas Canceladas") return "CANCELADA";
  return undefined;
}

export const mapaCalorService = {
  async getHeatmapData(params: {
    tenantId?: string;
    periodo: PeriodoFiltro;
    dataInicial?: string;
    dataFinal?: string;
    tipoVisualizacao: TipoVisualizacao;
  }): Promise<HeatmapData> {
    const { dataInicial, dataFinal } = periodoParaIntervalo(params.periodo, params.dataInicial, params.dataFinal);
    const status = tipoVisualizacaoParaStatus(params.tipoVisualizacao);
    const query: Record<string, string> = {};
    if (params.tenantId) query.tenantId = params.tenantId;
    if (dataInicial) query.dataInicial = dataInicial;
    if (dataFinal) query.dataFinal = dataFinal;
    if (status) query.status = status;

    const { data } = await api.get("/corridas/heatmap", { params: query });
    return data.data;
  },
};
