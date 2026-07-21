// Tipos do motor analítico do módulo Corporativo. Não há chat nem chamada a
// um LLM aqui — regras determinísticas cruzam empresas, contratos, corridas
// corporativas e faturas (todos mock) e produzem recomendações prontas de
// leitura, mesmo padrão de "inteligência derivada de dados" usado em
// Segurança, Marketing & Promoções, Central de Suporte e Marketplace.

export type CategoriaInsightCorporativo =
  | "PREVISAO_CONSUMO" | "EMPRESA_RENTAVEL" | "RISCO_CANCELAMENTO" | "ANALISE_CUSTOS" | "OPORTUNIDADE_COMERCIAL";

export type PrioridadeInsight = "ALTA" | "MEDIA" | "BAIXA";

export interface InsightCorporativo {
  id: string;
  categoria: CategoriaInsightCorporativo;
  prioridade: PrioridadeInsight;
  titulo: string;
  descricao: string;
  geradoEm: string;
}
