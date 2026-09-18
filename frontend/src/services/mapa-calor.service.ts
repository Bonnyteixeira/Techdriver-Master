// Módulo Mapa de Calor — real (GET /heatmap, backend/src/heatmap HeatmapService).
//
// Gate Mapa de Calor Enterprise: o endpoint agora lê `heatmap_snapshots`
// (grade fixa de células agregadas por dia/hora) + só o dia corrente ao vivo —
// nunca varre a tabela `corridas` inteira. Os 3 modos (Rede Completa /
// Franquia Específica / Comparativo) e as camadas (Franquias / Motoristas /
// Passageiros) são atendidos por /heatmap e /heatmap/comparativo.
//
// "Região" é a franquia (tenant) real. O isolamento multi-tenant é resolvido
// server-side: um papel de franquia tem qualquer ?tenantId= ignorado.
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
  receita?: number;
  centro: { lat: number; lng: number };
  horariosPico: string[];
}

/** Totais agregados no backend — o consumidor NÃO soma `franquias`. */
export interface HeatmapTotais {
  corridas: number;
  finalizadas: number;
  canceladas: number;
  motoristasEnvolvidos: number;
  passageirosEnvolvidos: number;
  receita?: number;
  regioesAtivas: number;
}

export type StatusOperacionalMotorista = "DISPONIVEL" | "EM_CORRIDA" | "EM_DESLOCAMENTO" | "OFFLINE";

export interface MotoristaMarker {
  lat: number;
  lng: number;
  nome: string;
  status: string | null;
  statusOperacional: StatusOperacionalMotorista;
  categoria: string | null;
  cidade: string | null;
  tenantId: string | null;
}

export interface PassageiroMarker {
  lat: number;
  lng: number;
  nome: string;
  cidade: string | null;
  tenantId: string;
}

export interface GeoCluster {
  lat: number;
  lng: number;
  count: number;
}

// Gate Final — escopo de franquia: marcadores individuais (o mapa usa
// MarkerClusterer). Escopo de rede / > 12k pontos: clusters geográficos
// pré-agregados pelo servidor (nunca 100k marcadores no payload).
export type CamadaMarkers<T> =
  | { tipo: "markers"; itens: T[]; total: number; porStatusOperacional?: Record<StatusOperacionalMotorista, number> }
  | { tipo: "clusters"; clusters: GeoCluster[]; total: number; porStatusOperacional?: Record<StatusOperacionalMotorista, number> };

export interface HeatmapMeta {
  fonte: "snapshot" | "live" | "mista";
  modo: "rede" | "franquia";
  janela: { de: string; ate: string };
  gapDiasAoVivo?: number;
  uniquesFonte?: "window" | "daily" | "soma-diaria";
  aproximado?: boolean;
  cacheHit?: boolean;
  ms?: number;
}

/** Achados 6/7 — cadastro completo (nunca tracking): MASTER vê a rede
 * inteira, franquia só o próprio tenant. Motorista/passageiro não têm
 * coordenada de cadastro no schema — por isso é contagem real por
 * franquia/status, nunca uma posição fabricada no mapa. */
export interface CadastroPorFranquia {
  total: number;
  porFranquia: { tenantId: string; total: number; porStatus: Record<string, number> }[];
}

export interface HeatmapData {
  points: HeatPoint[];
  franquias: FranquiaHeatStats[];
  totais: HeatmapTotais;
  diaMaisMovimentado: string | null;
  camadas?: {
    motoristas?: CamadaMarkers<MotoristaMarker>;
    passageiros?: CamadaMarkers<PassageiroMarker>;
    motoristasCadastrados?: CadastroPorFranquia;
    passageirosCadastrados?: CadastroPorFranquia;
  };
  meta?: HeatmapMeta;
}

export interface ComparativoFranquia {
  tenantId: string;
  nome: string;
  corridas: number;
  finalizadas: number;
  canceladas: number;
  taxaCancelamento: number;
  receita: number;
  motoristas: number;
  passageiros: number;
  diaMaisMovimentado: string | null;
}

export interface ComparativoData {
  janela: { de: string; ate: string };
  franquias: ComparativoFranquia[];
}

export type PeriodoFiltro = "Hoje" | "Ontem" | "Últimos 7 Dias" | "Últimos 15 Dias" | "Últimos 30 Dias" | "Personalizado";
export const PERIODOS: PeriodoFiltro[] = ["Hoje", "Ontem", "Últimos 7 Dias", "Últimos 15 Dias", "Últimos 30 Dias", "Personalizado"];

export type TipoVisualizacao = "Todas as Corridas" | "Corridas Finalizadas" | "Corridas Canceladas";
export const TIPOS_VISUALIZACAO: TipoVisualizacao[] = ["Todas as Corridas", "Corridas Finalizadas", "Corridas Canceladas"];

export type ModoVisualizacao = "Rede Completa" | "Franquia Específica" | "Comparativo";
export const MODOS_MATRIZ: ModoVisualizacao[] = ["Rede Completa", "Franquia Específica", "Comparativo"];

export type CamadaMapa = "franquias" | "motoristas" | "passageiros" | "motoristas-cadastrados" | "passageiros-cadastrados";
export const CAMADAS: { id: CamadaMapa; label: string; icone: string }[] = [
  { id: "franquias", label: "Franquias", icone: "🏢" },
  { id: "motoristas", label: "Motoristas em rota", icone: "🚗" },
  { id: "passageiros", label: "Passageiros ativos", icone: "👤" },
  { id: "motoristas-cadastrados", label: "Motoristas cadastrados", icone: "📋" },
  { id: "passageiros-cadastrados", label: "Passageiros cadastrados", icone: "📋" },
];

function inicioDoDia(d: Date): Date {
  const novo = new Date(d);
  novo.setHours(0, 0, 0, 0);
  return novo;
}

// Exportado — mesmo cálculo de intervalo reaproveitado pelo filtro de período
// de "Atividades Recentes" (dashboard-corporativo.service.ts).
export function periodoParaIntervalo(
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
    camadas?: CamadaMapa[];
  }): Promise<HeatmapData> {
    const { dataInicial, dataFinal } = periodoParaIntervalo(params.periodo, params.dataInicial, params.dataFinal);
    const status = tipoVisualizacaoParaStatus(params.tipoVisualizacao);
    const query: Record<string, string> = {};
    if (params.tenantId) query.tenantId = params.tenantId;
    if (dataInicial) query.dataInicial = dataInicial;
    if (dataFinal) query.dataFinal = dataFinal;
    if (status) query.status = status;
    const camadas = params.camadas?.length ? params.camadas : ["franquias"];
    query.layers = camadas.join(",");

    const { data } = await api.get("/heatmap", { params: query });
    return data.data;
  },

  async getComparativo(params: {
    tenantIds: string[];
    periodo: PeriodoFiltro;
    dataInicial?: string;
    dataFinal?: string;
  }): Promise<ComparativoData> {
    const { dataInicial, dataFinal } = periodoParaIntervalo(params.periodo, params.dataInicial, params.dataFinal);
    const query: Record<string, string> = { tenantIds: params.tenantIds.join(",") };
    if (dataInicial) query.dataInicial = dataInicial;
    if (dataFinal) query.dataFinal = dataFinal;
    const { data } = await api.get("/heatmap/comparativo", { params: query });
    return data.data;
  },
};
