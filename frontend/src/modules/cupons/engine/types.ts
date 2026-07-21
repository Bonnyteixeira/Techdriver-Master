// Tipos do motor analítico de Marketing & Promoções. Não há chat nem chamada
// a um LLM aqui — regras determinísticas cruzam os dados já registrados no
// módulo (campanhas, cupons, segmentos, calendário) com corridas/passageiros
// reais e produzem recomendações prontas de leitura, mesmo padrão de
// "inteligência derivada de dados" usado em IA & Insights e em Segurança.

export type CategoriaRecomendacaoMarketing =
  | "MELHOR_HORARIO" | "RISCO_ABANDONO" | "REATIVACAO" | "PROMOCAO_CIDADE" | "CAMPANHA_SAZONAL";

export type PrioridadeRecomendacao = "ALTA" | "MEDIA" | "BAIXA";

export interface RecomendacaoMarketing {
  id: string;
  categoria: CategoriaRecomendacaoMarketing;
  prioridade: PrioridadeRecomendacao;
  titulo: string;
  descricao: string;
  geradoEm: string;
}
