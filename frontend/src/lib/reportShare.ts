export function imprimirRelatorio(): void {
  window.print();
}

export function compartilharRelatorioPorEmail(titulo: string, corpo: string): void {
  window.location.href = `mailto:?subject=${encodeURIComponent(titulo)}&body=${encodeURIComponent(corpo)}`;
}

/** Monta um corpo de e-mail em texto simples a partir de uma tabela de relatório, limitando o número de linhas (URLs mailto: têm limite prático de tamanho em vários clientes de e-mail). */
export function corpoEmailTabela(titulo: string, header: string[], rows: (string | number)[][], limite = 25): string {
  const cabecalho = `${titulo}\nGerado em ${new Date().toLocaleString("pt-BR")}\n\n${header.join(" | ")}`;
  const linhas = rows.slice(0, limite).map((r) => r.map(String).join(" | ")).join("\n");
  const rodape = rows.length > limite ? `\n\n… e mais ${rows.length - limite} registro(s).` : "";
  return `${cabecalho}\n${"-".repeat(Math.min(header.join(" | ").length, 60))}\n${linhas || "Sem dados."}${rodape}`;
}
