// Analytics real — agregado no backend (backend/src/analytics), sem o limite
// de 500 registros do antigo analytics-mock.service.ts. Cobre as telas cujo
// dado de origem já é 100% real (Dashboard, Operacional, Motoristas,
// Passageiros, Franquias, Comparativos) e a fatia real de Financeiro/Corridas
// (o resto dessas duas ainda depende de módulos sem backend próprio —
// Controladoria/despesas, Corridas Agendadas/Corporativas, Serviços
// Personalizados — e continua vindo de analytics-mock.service.ts, mesclado
// nas páginas). Corporativo, Marketing, Marketplace, Serviços Personalizados
// e Segurança não têm equivalente aqui ainda.
import api from "./api";
import { BarDatum } from "../modules/financeiro/components/MiniBarChart";

export interface ExecutivoData {
  corridasHoje: number;
  corridasMes: number;
  motoristasAtivos: number;
  motoristasOnline: number;
  passageirosAtivos: number;
  receitaBruta: number;
  receitaLiquida: number;
  ticketMedio: number;
  taxaAceitacao: number;
  taxaCancelamento: number;
  tempoMedioEspera: number;
  tempoMedioCorrida: number;
  corridasPorHora: BarDatum[];
  corridasPorDia: BarDatum[];
  receitaPorDia: BarDatum[];
  receitaPorCidade: BarDatum[];
  receitaPorFranquia: BarDatum[];
  formasPagamento: BarDatum[];
  comparativoMensal: BarDatum[];
}

export interface OperacionalData {
  solicitadas: number;
  aceitas: number;
  concluidas: number;
  canceladas: number;
  tempoAtendimento: number;
  tempoEspera: number;
  tempoMedioViagem: number;
  fluxoOperacional: BarDatum[];
  aceitacaoPorHora: BarDatum[];
  cancelamentosPorMotivo: BarDatum[];
}

export interface DreLinha {
  conta: string;
  valor: number;
  grupo?: string;
  origem?: string;
}

/** DRE oficial da Controladoria (mesmo motor de GET /controladoria/dre) — Gate 10. */
export interface AnalyticsDre {
  periodo: string;
  regime: "competencia" | "caixa";
  escopo: "TENANT" | "REDE";
  receitaBrutaPlataforma: number;
  impostos: number;
  estornos: number;
  deducoes: number;
  receitaLiquida: number;
  custos: number;
  despesas: number;
  resultadoOperacional: number;
  margemOperacional: number;
  aliquotaImpostos: number;
  linhas: DreLinha[];
}

export interface FinanceiroRealData {
  /** Volume transacionado no período (GMV, SUM payments APROVADO) — não é a receita da plataforma. */
  receitaBruta: number;
  receitaLiquida: number;
  receitaMensal: BarDatum[];
  receitaPorFranquia: BarDatum[];
  receitaPorCidade: BarDatum[];
  /** DRE oficial do mês corrente — calculada 100% no backend. */
  dre: AnalyticsDre;
}

export interface CorridasRealData {
  total: number;
  concluidas: number;
  canceladas: number;
  porFormaPagamento: BarDatum[];
  porHorario: BarDatum[];
  porDiaSemana: BarDatum[];
}

export interface MotoristasAnalyticsData {
  ativos: number;
  inativos: number;
  online: number;
  taxaAceitacao: number;
  taxaCancelamento: number;
  avaliacaoMedia: number;
  topFaturamento: BarDatum[];
  topCorridas: BarDatum[];
  topAvaliacoes: BarDatum[];
}

export interface PassageirosAnalyticsData {
  ativos: number;
  novosCadastros: number;
  inativos: number;
  ticketMedio: number;
  crescimentoBase: BarDatum[];
  frequenciaUso: BarDatum[];
}

export interface FranquiasAnalyticsData {
  franquiasAtivas: number;
  receitaPorFranquia: BarDatum[];
  corridasPorFranquia: BarDatum[];
  motoristasPorFranquia: BarDatum[];
  passageirosPorFranquia: BarDatum[];
}

export interface ComparativoFranquia {
  nome: string;
  corridas: number;
  receita: number;
  motoristas: number;
  passageiros: number;
}

export async function getExecutivo(tenantId?: string): Promise<ExecutivoData> {
  const { data } = await api.get("/analytics/executivo", { params: { tenantId } });
  return data.data;
}

export async function getOperacional(tenantId?: string): Promise<OperacionalData> {
  const { data } = await api.get("/analytics/operacional", { params: { tenantId } });
  return data.data;
}

export async function getFinanceiroReal(tenantId?: string): Promise<FinanceiroRealData> {
  const { data } = await api.get("/analytics/financeiro", { params: { tenantId } });
  return data.data;
}

export async function getCorridasReal(tenantId?: string): Promise<CorridasRealData> {
  const { data } = await api.get("/analytics/corridas", { params: { tenantId } });
  return data.data;
}

export async function getMotoristasAnalytics(tenantId?: string): Promise<MotoristasAnalyticsData> {
  const { data } = await api.get("/analytics/motoristas", { params: { tenantId } });
  return data.data;
}

export async function getPassageirosAnalytics(tenantId?: string): Promise<PassageirosAnalyticsData> {
  const { data } = await api.get("/analytics/passageiros", { params: { tenantId } });
  return data.data;
}

export async function getFranquiasAnalytics(): Promise<FranquiasAnalyticsData> {
  const { data } = await api.get("/analytics/franquias");
  return data.data;
}

export async function getComparativos(): Promise<ComparativoFranquia[]> {
  const { data } = await api.get("/analytics/comparativos");
  return data.data;
}
