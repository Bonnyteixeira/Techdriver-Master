import { Oferta, Pedido, Produto, Servico } from "../../../services/marketplace-mock.service";
import { InsightMarketplace } from "./types";

function id(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const agora = () => new Date().toISOString();

export interface AnaliseMarketplaceInput {
  pedidos: Pedido[];
  produtos: Produto[];
  servicos: Servico[];
  ofertas: Oferta[];
}

export function analisarMarketplace(input: AnaliseMarketplaceInput): InsightMarketplace[] {
  const out: InsightMarketplace[] = [];
  const geradoEm = agora();
  const concluidos = input.pedidos.filter((p) => p.status === "CONCLUIDO" || p.status === "PAGO");

  /* ─── Produtos mais vendidos ─── */
  const vendasPorProduto = new Map<string, { nome: string; qtd: number }>();
  concluidos.filter((p) => p.tipoItem === "PRODUTO").forEach((p) => {
    const atual = vendasPorProduto.get(p.itemId) ?? { nome: p.itemNome, qtd: 0 };
    atual.qtd += 1;
    vendasPorProduto.set(p.itemId, atual);
  });
  const topProduto = Array.from(vendasPorProduto.values()).sort((a, b) => b.qtd - a.qtd)[0];
  if (topProduto && topProduto.qtd >= 3) {
    out.push({
      id: id("prod"), categoria: "PRODUTO_MAIS_VENDIDO", prioridade: "MEDIA", geradoEm,
      titulo: `Produto em destaque: ${topProduto.nome}`,
      descricao: `${topProduto.qtd} vendas concluídas — considere garantir estoque e destacar esse produto nas ofertas.`,
    });
  }

  /* ─── Serviços mais contratados ─── */
  const contratosPorServico = new Map<string, { nome: string; qtd: number }>();
  concluidos.filter((p) => p.tipoItem === "SERVICO").forEach((p) => {
    const atual = contratosPorServico.get(p.itemId) ?? { nome: p.itemNome, qtd: 0 };
    atual.qtd += 1;
    contratosPorServico.set(p.itemId, atual);
  });
  const topServico = Array.from(contratosPorServico.values()).sort((a, b) => b.qtd - a.qtd)[0];
  if (topServico && topServico.qtd >= 3) {
    out.push({
      id: id("serv"), categoria: "SERVICO_MAIS_CONTRATADO", prioridade: "MEDIA", geradoEm,
      titulo: `Serviço em destaque: ${topServico.nome}`,
      descricao: `${topServico.qtd} contratações concluídas — bom candidato para uma campanha comercial dedicada.`,
    });
  }

  /* ─── Parceiros mais rentáveis ─── */
  const receitaPorParceiro = new Map<string, { nome: string; total: number }>();
  concluidos.filter((p) => p.parceiroId).forEach((p) => {
    const atual = receitaPorParceiro.get(p.parceiroId!) ?? { nome: p.parceiroNome ?? "—", total: 0 };
    atual.total += p.valor;
    receitaPorParceiro.set(p.parceiroId!, atual);
  });
  const topParceiro = Array.from(receitaPorParceiro.values()).sort((a, b) => b.total - a.total)[0];
  if (topParceiro && topParceiro.total > 0) {
    out.push({
      id: id("parc"), categoria: "PARCEIRO_RENTAVEL", prioridade: "MEDIA", geradoEm,
      titulo: `Parceiro mais rentável: ${topParceiro.nome}`,
      descricao: `Maior receita gerada entre os parceiros do marketplace — avalie estreitar a parceria ou negociar condições melhores.`,
    });
  }

  /* ─── Oportunidades comerciais: categorias de produto sem vendas recentes ─── */
  const TRINTA_DIAS_MS = 30 * 24 * 3600 * 1000;
  const agoraMs = Date.now();
  const categoriasComVenda = new Set(
    concluidos.filter((p) => p.tipoItem === "PRODUTO" && agoraMs - new Date(p.createdAt).getTime() <= TRINTA_DIAS_MS)
      .map((p) => input.produtos.find((prod) => prod.id === p.itemId)?.categoria)
      .filter(Boolean)
  );
  const categoriasSemVenda = Array.from(new Set(input.produtos.filter((p) => p.status === "ATIVO").map((p) => p.categoria)))
    .filter((c) => !categoriasComVenda.has(c));
  if (categoriasSemVenda.length > 0) {
    out.push({
      id: id("op"), categoria: "OPORTUNIDADE_COMERCIAL", prioridade: "BAIXA", geradoEm,
      titulo: `Categorias sem vendas nos últimos 30 dias`,
      descricao: `${categoriasSemVenda.slice(0, 3).join(", ")} — considere uma oferta específica para reativar o interesse.`,
    });
  }

  /* ─── Sugestão de campanhas: nenhuma oferta ativa ─── */
  const ofertasAtivas = input.ofertas.filter((o) => o.status === "ATIVO" && new Date(o.validade) >= new Date());
  if (ofertasAtivas.length === 0 && input.produtos.length + input.servicos.length > 0) {
    out.push({
      id: id("camp"), categoria: "SUGESTAO_CAMPANHA", prioridade: "MEDIA", geradoEm,
      titulo: "Nenhuma oferta ativa no momento",
      descricao: "O marketplace não tem nenhuma oferta em vigor — campanhas com desconto costumam aumentar a conversão de produtos e serviços parados.",
    });
  }

  /* ─── Comportamento de compra: forma de pagamento predominante ─── */
  const contagemPagamento = new Map<string, number>();
  input.pedidos.forEach((p) => contagemPagamento.set(p.formaPagamento, (contagemPagamento.get(p.formaPagamento) ?? 0) + 1));
  const topPagamento = Array.from(contagemPagamento.entries()).sort((a, b) => b[1] - a[1])[0];
  if (topPagamento && input.pedidos.length >= 5) {
    const percentual = (topPagamento[1] / input.pedidos.length) * 100;
    out.push({
      id: id("comp"), categoria: "COMPORTAMENTO_COMPRA", prioridade: "BAIXA", geradoEm,
      titulo: `Forma de pagamento preferida: ${topPagamento[0].replace(/_/g, " ")}`,
      descricao: `${percentual.toFixed(0)}% dos pedidos usam esse meio de pagamento — priorize garantir a melhor experiência nesse fluxo.`,
    });
  }

  return out.sort((a, b) => {
    const peso: Record<string, number> = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
    return peso[a.prioridade] - peso[b.prioridade];
  });
}
