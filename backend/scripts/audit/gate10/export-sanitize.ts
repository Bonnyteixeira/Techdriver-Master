/* eslint-disable no-console */
/**
 * GATE 10 — FASE 14 · exportações do Analytics (CSV / Excel).
 * Reproduz VERBATIM os dois helpers de sanitização que shipam em
 * frontend/src/modules/analytics/components/shared.tsx e prova que:
 *   - CSV / Formula Injection é neutralizada (= + - @ TAB CR)
 *   - a exportação "Excel" (tabela HTML) escapa & < > " '
 * Não depende de runner de frontend (o projeto não tem um).
 */

// ─── cópia exata de shared.tsx (mantenha em sincronia) ────────────────
function sanitizarCelulaCsv(cell: string | number): string {
  const s = String(cell ?? '');
  const perigosa = /^[=+\-@\t\r]/.test(s);
  return (perigosa ? `'${s}` : s).replace(/"/g, '""');
}
function escaparHtml(cell: string | number): string {
  return String(cell ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
  ));
}
// ─────────────────────────────────────────────────────────────────────

const R: Record<string, boolean> = {};
const ok = (k: string, v: boolean) => { R[k] = v; };

// FASE 14 — CSV / Formula Injection
ok('CSV: "=1+1" (fórmula) vira texto \'=1+1', sanitizarCelulaCsv('=1+1') === "'=1+1");
ok('CSV: "=HYPERLINK(...)" (nome de motorista malicioso) é neutralizado', sanitizarCelulaCsv('=HYPERLINK("http://x","clique")').startsWith("'="));
ok('CSV: "+55 11..." é neutralizado (+ é gatilho de fórmula)', sanitizarCelulaCsv('+55 11 99999') === "'+55 11 99999");
ok('CSV: "-2+3" é neutralizado', sanitizarCelulaCsv('-2+3') === "'-2+3");
ok('CSV: "@SUM(A1:A9)" é neutralizado', sanitizarCelulaCsv('@SUM(A1:A9)') === "'@SUM(A1:A9)");
ok('CSV: TAB/CR no início são neutralizados', sanitizarCelulaCsv('\t=cmd') === "'\t=cmd" && sanitizarCelulaCsv('\r=cmd') === "'\r=cmd");
ok('CSV: valor normal ("Centro") NÃO é alterado', sanitizarCelulaCsv('Centro') === 'Centro');
ok('CSV: número normal NÃO é alterado', sanitizarCelulaCsv(1234.5) === '1234.5');
ok('CSV: aspas internas continuam escapadas ("" → """")', sanitizarCelulaCsv('a"b') === 'a""b');
ok('CSV: "R$ 1.234,00" (com hífen ausente) intacto', sanitizarCelulaCsv('R$ 1.234,00') === 'R$ 1.234,00');

// FASE 14 — Excel (HTML) / XSS
ok('XLS: "<script>alert(1)</script>" é escapado', escaparHtml('<script>alert(1)</script>') === '&lt;script&gt;alert(1)&lt;/script&gt;');
ok('XLS: "</td><td>injeção" não quebra a célula', !escaparHtml('</td><td>x').includes('<td>'));
ok('XLS: aspas e & escapados', escaparHtml('a & "b" \'c\'') === 'a &amp; &quot;b&quot; &#39;c&#39;');
ok('XLS: texto normal intacto', escaparHtml('Cidade de São Paulo') === 'Cidade de São Paulo');
ok('XLS: <img onerror> neutralizado', escaparHtml('<img src=x onerror=alert(1)>') === '&lt;img src=x onerror=alert(1)&gt;');

console.log(`\n${'═'.repeat(78)}\n  GATE 10 · FASE 14 — EXPORTAÇÕES (CSV / EXCEL) — INJEÇÃO NEUTRALIZADA\n${'═'.repeat(78)}`);
let all = true;
for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
console.log('═'.repeat(78));
console.log(`  ${all ? '🟢 CSV/FORMULA INJECTION NEUTRALIZADA · HTML ESCAPADO NA EXPORTAÇÃO EXCEL' : '❌ FALHA'}`);
process.exit(all ? 0 : 1);
