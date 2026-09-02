// FASE 2 — Motor de Controladoria REAL. Toda a DRE / fluxo de caixa /
// indicadores / consolidação agora vem AGREGADA DO BACKEND em SQL
// (backend/src/controladoria/controladoria-aggregation.service.ts), sem
// `limit:500`, sem cálculo no navegador, sem `new Date()` como competência.
// Substitui `controladoria-mock.service.ts` `montarReceitasAutomaticas` +
// `calc.ts` `calcularDRE` para os NÚMEROS OFICIAIS. Os CRUDs de lançamentos
// manuais / centros de custo continuam em controladoria-mock.service.ts.
import api from "./api";

export type RegimeContabil = "competencia" | "caixa";

export interface DreLinha { conta: string; valor: number; grupo?: string; origem?: string; }
export interface DreResultado {
  escopo: "TENANT" | "REDE";
  tenantId: string | null;
  periodo: string;
  regime: RegimeContabil;
  receitaBruta: number;
  deducoes: number;
  impostos: number;
  estornos: number;
  receitaLiquida: number;
  custos: number;
  despesas: number;
  resultadoOperacional: number;
  ebitda: number;
  lucroLiquido: number;
  margemBruta: number;
  margemOperacional: number;
  margemLiquida: number;
  aliquotaImpostos: number;
  linhas: DreLinha[];
}

export interface FluxoCaixaResultado {
  periodo: string;
  saldoInicial: number;
  entradas: number;
  saidas: number;
  saldoFinal: number;
  linhas: { grupo: string; descricao: string; valor: number }[];
}

export interface IndicadoresResultado {
  periodo: string;
  regime: RegimeContabil;
  receitaBruta: number;
  receitaLiquida: number;
  custos: number;
  despesas: number;
  resultadoOperacional: number;
  ebitda: number;
  margemBruta: number;
  margemOperacional: number;
  margemLiquida: number;
  corridasFinalizadas: number;
  motoristasAtivos: number;
  ticketMedio: number;
  receitaPorMotorista: number;
  pontoEquilibrio: number;
}

export interface ConsolidacaoResultado {
  periodo: string;
  regime: RegimeContabil;
  franquias: { tenantId: string; nome: string; dre: DreResultado }[];
  matriz: DreResultado;
  eliminacoes: { descricao: string; valor: number }[];
  consolidado: { receitaBruta: number; receitaLiquida: number; custos: number; despesas: number; resultadoOperacional: number };
}

export type StatusPeriodo = "ABERTO" | "EM_FECHAMENTO" | "FECHADO";
export interface PeriodoContabil {
  id: string;
  tenantId: string | null;
  ano: number;
  mes: number;
  status: StatusPeriodo;
  fechadoPor: string | null;
  fechadoEm: string | null;
  reabertoPor: string | null;
  reabertoEm: string | null;
  motivoReabertura: string | null;
}

const params = (ano: number, mes: number, regime: RegimeContabil, tenantId?: string) => ({
  ano, mes, regime, ...(tenantId ? { tenantId } : {}),
});

export const controladoriaMotorService = {
  async dre(ano: number, mes: number, regime: RegimeContabil, tenantId?: string): Promise<DreResultado> {
    const { data } = await api.get("/controladoria/dre", { params: params(ano, mes, regime, tenantId) });
    return data.data;
  },
  async fluxoCaixa(ano: number, mes: number, tenantId?: string): Promise<FluxoCaixaResultado> {
    const { data } = await api.get("/controladoria/fluxo-caixa", { params: { ano, mes, ...(tenantId ? { tenantId } : {}) } });
    return data.data;
  },
  async indicadores(ano: number, mes: number, regime: RegimeContabil, tenantId?: string): Promise<IndicadoresResultado> {
    const { data } = await api.get("/controladoria/indicadores", { params: params(ano, mes, regime, tenantId) });
    return data.data;
  },
  async consolidacao(ano: number, mes: number, regime: RegimeContabil): Promise<ConsolidacaoResultado> {
    const { data } = await api.get("/controladoria/consolidacao", { params: { ano, mes, regime } });
    return data.data;
  },
  async reconciliacao(ano: number, mes: number, regime: RegimeContabil, tenantId?: string) {
    const { data } = await api.get("/controladoria/reconciliacao", { params: params(ano, mes, regime, tenantId) });
    return data.data as { periodo: string; status: "RECONCILIADO" | "DIVERGENTE"; itens: { indicador: string; controladoria: number; origem: number; diferenca: number; status: "OK" | "DIVERGENTE" }[] };
  },
  async listPeriodos(tenantId?: string): Promise<PeriodoContabil[]> {
    const { data } = await api.get("/controladoria/periodos", { params: tenantId ? { tenantId } : undefined });
    return data.data ?? [];
  },
  async fecharPeriodo(ano: number, mes: number, tenantId?: string | null): Promise<PeriodoContabil> {
    const { data } = await api.post("/controladoria/periodos/fechar", { ano, mes, tenantId: tenantId ?? null });
    return data.data;
  },
  async reabrirPeriodo(id: string, motivo: string): Promise<PeriodoContabil> {
    const { data } = await api.post(`/controladoria/periodos/${id}/reabrir`, { motivo });
    return data.data;
  },
};
