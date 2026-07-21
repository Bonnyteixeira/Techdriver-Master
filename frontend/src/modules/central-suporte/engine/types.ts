// Tipos do motor analítico de Central de Suporte. Não há chat nem chamada a
// um LLM aqui — regras determinísticas cruzam os chamados/incidentes reais
// (backend/src/support) com o SLA configurado e produzem recomendações
// prontas de leitura, mesmo padrão de "inteligência derivada de dados" usado
// em Segurança e Marketing & Promoções.

export type CategoriaInsightSuporte = "PROBLEMA_RECORRENTE" | "GARGALO" | "SLA" | "PRIORIZACAO";

export type PrioridadeInsight = "CRITICA" | "ALTA" | "MEDIA" | "BAIXA";

export interface InsightSuporte {
  id: string;
  categoria: CategoriaInsightSuporte;
  prioridade: PrioridadeInsight;
  titulo: string;
  descricao: string;
  geradoEm: string;
}
