// F7-09 — utilitários compartilhados de Objetos Perdidos (passageiro e
// motorista). A consulta é paginada no servidor (`meta` da resposta) e a taxa
// de devolução vem sempre do servidor (configuração da franquia) — o app só
// exibe.

export interface PaginaMeta {
  total: number;
  page: number;
  limit: number;
}

/** Ainda há protocolos no servidor além dos que já estão na tela? */
export function temMaisPaginas(meta: PaginaMeta | null | undefined, carregados: number): boolean {
  if (!meta) return false;
  return carregados < meta.total;
}

/** Junta a página nova à lista, sem duplicar protocolo que mudou de posição entre as páginas. */
export function mesclarPagina<T extends { id: string }>(atual: T[], nova: T[]): T[] {
  const vistos = new Set(atual.map((i) => i.id));
  return [...atual, ...nova.filter((i) => !vistos.has(i.id))];
}

/** "R$ 15,00" — ou null quando não há taxa (retirada, ou franquia sem taxa configurada). */
export function formatarTaxaDevolucao(cents: number | null | undefined): string | null {
  if (!cents || cents <= 0) return null;
  return `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;
}
