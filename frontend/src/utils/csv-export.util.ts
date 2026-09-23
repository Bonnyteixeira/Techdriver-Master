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

// Fechamento pra produção (2026-09-22) — um número de verdade (ex.: -617.28
// numa coluna de valor) nunca deve ser tratado como gatilho, senão todo
// valor negativo de relatório financeiro vira texto com aspas simples na
// frente ("'-617.28"); só TEXTO livre (nome, observação) é o vetor real.
export function neutralizarFormula(valor: string | number): string {
  if (typeof valor === 'number') return String(valor);
  return GATILHOS_FORMULA.some((g) => valor.startsWith(g)) ? `'${valor}` : valor;
}

// Fechamento pra produção (2026-09-22) — achado real: `exportarExcel` estava
// duplicada com dois bugs OPOSTOS em módulos diferentes. A cópia de
// `financeiro/components/shared.tsx` (reexportada por ~8 outros módulos —
// gestao-operacional, controladoria, central-despacho, central-notificacoes,
// ia-insights, plataforma-integracoes) chamava `neutralizarFormula` mas
// nunca escapava HTML: um nome/observação de cliente contendo
// `<img src=x onerror=alert(1)>` ia direto pro `<td>` sem escape — XSS
// armazenado se o .xls exportado for aberto como HTML (navegador, preview,
// ou qualquer leitor que não seja o Excel nativo). A cópia de
// `analytics/components/shared.tsx` tinha o bug espelhado: escapava HTML
// (`escaparHtml`) mas nunca chamava `neutralizarFormula` — um valor
// começando com =/+/-/@ ainda executa como fórmula ativa no Excel/
// LibreOffice, já que escapar `<`/`>`/`&` não neutraliza esse vetor (camada
// de sanitização diferente, mesma lição já documentada em
// central-atendimento.service.ts no backend). Nenhuma das duas cópias fazia
// as duas coisas. Correção na raiz: uma função única que aplica ambas, na
// ordem correta (neutraliza fórmula primeiro, escapa HTML depois).
function escaparHtml(valor: string): string {
  return valor.replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ));
}

function celulaExcelSegura(valor: string | number): string {
  return escaparHtml(neutralizarFormula(valor ?? ''));
}

export function exportarExcel(nomeArquivo: string, header: string[], rows: (string | number)[][]): void {
  const th = header.map((h) => `<th>${celulaExcelSegura(h)}</th>`).join('');
  const tr = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${celulaExcelSegura(cell)}</td>`).join('')}</tr>`)
    .join('');
  const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></body></html>`;
  baixarBlob(
    new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' }),
    `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.xls`,
  );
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
    .map((row) => row.map((cell) => `"${neutralizarFormula(cell ?? '').replace(/"/g, '""')}"`).join(';'))
    .join('\n');
  // BOM (U+FEFF) — Excel só reconhece UTF-8 sem isso quando o CSV tem acentos.
  baixarBlob(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' }), `${nomeArquivo}-${new Date().toISOString().slice(0, 10)}.csv`);
}
