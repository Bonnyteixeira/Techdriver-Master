// Tipos do motor analítico do Marketplace TechDriver. Não há chat nem
// chamada a um LLM aqui — regras determinísticas cruzam produtos, serviços,
// parceiros, benefícios, ofertas e pedidos (mock + o parceiro real) e
// produzem recomendações prontas de leitura, mesmo padrão de "inteligência
// derivada de dados" usado em Segurança, Marketing & Promoções e Central de
// Suporte.

export type CategoriaInsightMarketplace =
  | "PRODUTO_MAIS_VENDIDO" | "SERVICO_MAIS_CONTRATADO" | "PARCEIRO_RENTAVEL"
  | "OPORTUNIDADE_COMERCIAL" | "SUGESTAO_CAMPANHA" | "COMPORTAMENTO_COMPRA";

export type PrioridadeInsight = "ALTA" | "MEDIA" | "BAIXA";

export interface InsightMarketplace {
  id: string;
  categoria: CategoriaInsightMarketplace;
  prioridade: PrioridadeInsight;
  titulo: string;
  descricao: string;
  geradoEm: string;
}
