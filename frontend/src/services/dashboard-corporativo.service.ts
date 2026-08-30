// Dados reais do Dashboard Corporativo — agregados no backend (ver
// backend/src/dashboard) em vez de buscar listas grandes e somar no
// navegador (o antigo dashboard-corporativo-mock.service.ts truncava tudo em
// 500 registros, dando total errado em qualquer rede com mais corridas ou
// pagamentos do que isso). O módulo Analytics (ainda protótipo) continua
// usando dashboard-corporativo-mock.service.ts / analytics-mock.service.ts —
// não são tocados aqui.
import api from "./api";
import { BarDatum } from "../modules/financeiro/components/MiniBarChart";

export interface ExecutivoData {
  corridasHoje: number;
  corridasMes: number;
  motoristasAtivos: number;
  motoristasOnline: number;
  passageirosAtivos: number;
  cidadesOperando: number;
  receitaBruta: number;
  receitaLiquida: number;
  receitaPorFranquia: BarDatum[];
}

export type PeriodoEvolucao = "7D" | "30D" | "90D" | "12M";
export type GranularidadeCorridas = "HORA" | "DIA" | "SEMANA" | "MES";
export type GranularidadeReceita = "DIARIA" | "SEMANAL" | "MENSAL";
export type ModoRanking = "RECEITA" | "CRESCIMENTO" | "CORRIDAS" | "MOTORISTAS";

export interface EvolucaoRedeData {
  motoristas: BarDatum[];
  passageiros: BarDatum[];
  franquias: BarDatum[];
  cidades: BarDatum[];
}

export interface FranquiaRanking {
  tenantId: string;
  nome: string;
  cidade: string | null;
  corridas: number;
  motoristas: number;
  receita: number;
  crescimento: number | null;
}

export interface CrescimentoRedeData {
  percentual: number | null;
  atual: number;
  anterior: number;
}

export interface AlertaInteligente {
  id: string;
  tipo: "CRITICO" | "ALTO" | "MEDIO";
  titulo: string;
  descricao: string;
}

export interface AtividadeRecente {
  id: string;
  tipo: string;
  titulo: string;
  descricao: string;
  dataHora: string;
}

export interface ResumoFinanceiroData {
  receitaMes: number;
  receitaOntem: number;
  receitaHoje: number;
  ticketMedio: number;
  receitaPorCorrida: number;
}

export async function getExecutivo(tenantId?: string): Promise<ExecutivoData> {
  const { data } = await api.get("/dashboard-corporativo/executivo", { params: { tenantId } });
  return data.data;
}

export async function getEvolucaoRede(tenantId: string | undefined, periodo: PeriodoEvolucao): Promise<EvolucaoRedeData> {
  const { data } = await api.get("/dashboard-corporativo/evolucao", { params: { tenantId, periodo } });
  return data.data;
}

export async function getCorridasPorGranularidade(tenantId: string | undefined, granularidade: GranularidadeCorridas): Promise<BarDatum[]> {
  const { data } = await api.get("/dashboard-corporativo/corridas", { params: { tenantId, granularidade } });
  return data.data;
}

export async function getReceitaPorGranularidade(tenantId: string | undefined, granularidade: GranularidadeReceita): Promise<BarDatum[]> {
  const { data } = await api.get("/dashboard-corporativo/receita", { params: { tenantId, granularidade } });
  return data.data;
}

export async function getCategoriasMaisUtilizadas(tenantId?: string): Promise<BarDatum[]> {
  const { data } = await api.get("/dashboard-corporativo/categorias", { params: { tenantId } });
  return data.data;
}

export async function getRankingFranquias(modo: ModoRanking): Promise<FranquiaRanking[]> {
  const { data } = await api.get("/dashboard-corporativo/ranking-franquias", { params: { modo } });
  return data.data;
}

export async function getCrescimentoRede(tenantId?: string): Promise<CrescimentoRedeData> {
  const { data } = await api.get("/dashboard-corporativo/crescimento", { params: { tenantId } });
  return data.data;
}

export async function getResumoFinanceiro(tenantId?: string): Promise<ResumoFinanceiroData> {
  const { data } = await api.get("/dashboard-corporativo/resumo-financeiro", { params: { tenantId } });
  return data.data;
}

export async function getAlertasInteligentes(tenantId?: string): Promise<AlertaInteligente[]> {
  const { data } = await api.get("/dashboard-corporativo/alertas", { params: { tenantId } });
  return data.data;
}

export async function getAtividadesRecentes(tenantId?: string): Promise<AtividadeRecente[]> {
  const { data } = await api.get("/dashboard-corporativo/atividades", { params: { tenantId } });
  return data.data;
}
