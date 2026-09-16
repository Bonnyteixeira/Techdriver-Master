// Gate Enterprise Gold Definitivo (Marketing & Promoções) — achado real: a
// mesma função `exportarCsv` estava duplicada em 15 módulos do Painel Master
// (financeiro, contabilidade, recursos-humanos, marketplace, analytics,
// central-atendimento, central-comunicacao, central-suporte,
// juridico-contratos, multi-empresa, pagamentos, seguranca-risco,
// servicos-personalizados, marketing/cupons, AuditoriaConsolidada), e pelo
// menos 8 das 15 cópias nunca neutralizavam CSV/Formula Injection (OWASP) —
// só escapavam aspas, não um valor livre (nome de cliente, campanha,
// fornecedor, observação...) começando com =/+/-/@, que o Excel/Sheets
// executa como fórmula ao abrir o arquivo exportado. Corrigir cada cópia
// separadamente deixaria a próxima cópia (módulo 16, 17...) vulnerável de
// novo — a correção real é UMA função raiz que todo módulo importa, não 15
// correções pontuais.
const GATILHOS_FORMULA = ['=', '+', '-', '@', '\t', '\r'];

export function neutralizarFormula(valor: string): string {
  return GATILHOS_FORMULA.some((g) => valor.startsWith(g)) ? `'${valor}` : valor;
}

function baixarBlob(blob: Blob, nomeArquivo: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportarCsv(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${neutralizarFormula(String(cell)).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  // BOM (﻿) — Excel só reconhece UTF-8 sem isso quando o CSV tem acentos.
  baixarBlob(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' }), `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.csv`);
}
