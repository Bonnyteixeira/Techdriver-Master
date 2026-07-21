// Tipos do motor analítico de Segurança. Não há chat nem
// chamada a um LLM aqui — regras determinísticas cruzam os dados já
// registrados no módulo (ocorrências, fraudes, incidentes, pânico, bloqueios)
// e produzem cards prontos de leitura, mesmo padrão de "inteligência
// derivada de dados" usado em IA & Insights (ver ia-insights/engine).

export type CategoriaInsightSeguranca =
  | "PADRAO_SUSPEITO" | "RISCO_OPERACIONAL" | "FRAUDE_RECORRENTE" | "PREVISAO_INCIDENTE" | "ANALISE_COMPORTAMENTAL";

export type PrioridadeInsight = "CRITICA" | "ALTA" | "MEDIA" | "BAIXA";

export interface InsightSeguranca {
  id: string;
  categoria: CategoriaInsightSeguranca;
  prioridade: PrioridadeInsight;
  titulo: string;
  descricao: string;
  geradoEm: string;
}
