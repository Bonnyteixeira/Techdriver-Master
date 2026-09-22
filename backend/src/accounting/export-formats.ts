// GATE 7.3 (R-2) — formatos de exportação do Portal Contábil, sem dependência
// nova, sem fila, sem armazenamento externo. Mesma estrutura da exportação CSV:
// gera o arquivo como data URL base64, guardado em accounting_exports.arquivo.
//
//  • XLSX → SpreadsheetML 2003 (application/vnd.ms-excel). Excel / LibreOffice /
//    Google Sheets / Numbers abrem nativamente. Extensão .xls no download.
//  • PDF  → gerador mínimo (1..N páginas A4, Helvetica), tabela de texto.

type Row = Record<string, unknown>;

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

// Fechamento pra produção (2026-09-22) — achado real: nem o branch CSV nem
// o XLSX (SpreadsheetML) neutralizavam CSV/Formula Injection. Excel/
// LibreOffice/Google Sheets tratam uma célula de texto começando com
// =/+/-/@ (ou tab/CR) como fórmula ativa ao abrir — vale tanto pra CSV puro
// quanto pra uma célula `<Data ss:Type="String">` do SpreadsheetML (o
// escape de `<`/`>`/`&` do xmlEsc protege contra quebra de XML, não contra
// esse vetor, que é uma camada de sanitização diferente). Mesmo padrão já
// usado em central-atendimento.service.ts (backend) e csv-export.util.ts
// (frontend) — prefixa com aspas simples (padrão OWASP) só quando o
// primeiro caractere é um gatilho. Números de verdade (isNum) nunca passam
// por isto: um "-617,28" legítimo (valor negativo de DRE) não pode virar
// "'-617.28" — só o TEXTO livre (nome de conta, observação) é o vetor real.
const FORMULA_TRIGGERS = new Set(['=', '+', '-', '@', '\t', '\r']);
const neutralizarFormula = (v: unknown): string => {
  if (isNum(v)) return String(v);
  const raw = String(v ?? '');
  return FORMULA_TRIGGERS.has(raw[0]) ? `'${raw}` : raw;
};

const xmlEsc = (v: unknown) =>
  neutralizarFormula(v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/\r?\n/g, ' ');

/** SpreadsheetML 2003 — planilha real, aberta pelo Excel. */
export function toXlsx(rows: Row[], titulo = 'Exportação'): string {
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const cell = (v: unknown) =>
    isNum(v)
      ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>`
      : `<Cell><Data ss:Type="String">${xmlEsc(v)}</Data></Cell>`;
  const headerRow = `<Row>${cols.map((c) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${xmlEsc(c)}</Data></Cell>`).join('')}</Row>`;
  const bodyRows = rows.map((r) => `<Row>${cols.map((c) => cell(r[c])).join('')}</Row>`).join('');
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles><Style ss:ID="hdr"><Font ss:Bold="1"/></Style></Styles>
 <Worksheet ss:Name="${xmlEsc(titulo).slice(0, 31) || 'Dados'}">
  <Table>${headerRow}${bodyRows}</Table>
 </Worksheet>
</Workbook>`;
}

/** PDF mínimo, sem dependência: A4 retrato, Helvetica 9pt, paginação automática. */
export function toPdf(rows: Row[], titulo = 'Exportação'): Buffer {
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const pageW = 595.28, pageH = 841.89, margin = 40, lineH = 13, fontSize = 9;
  const usableH = pageH - margin * 2 - lineH * 2;
  const perPage = Math.max(1, Math.floor(usableH / lineH));

  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const clip = (v: unknown, n = 110) => { const s = String(v ?? '').replace(/[\r\n\t]+/g, ' '); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const linhaTexto = (r: Row) => cols.map((c) => clip(r[c], Math.floor(110 / Math.max(cols.length, 1)))).join('  |  ');

  const linhas = ['', titulo, new Date().toISOString().replace('T', ' ').slice(0, 19), '', cols.join('  |  '), '-'.repeat(90),
    ...rows.map(linhaTexto)];

  const pages: string[][] = [];
  for (let i = 0; i < linhas.length; i += perPage) pages.push(linhas.slice(i, i + perPage));
  if (pages.length === 0) pages.push(['(sem dados)']);

  const objs: string[] = [];
  const contentIds: number[] = [];
  const pageIds: number[] = [];
  // 1 = Catalog, 2 = Pages, depois font, depois (content, page) por página
  const fontId = 3;
  let nextId = 4;

  const contentStreams = pages.map((pg) => {
    let y = pageH - margin;
    let s = `BT /F1 ${fontSize} Tf ${margin} ${y} Td 12 TL\n`;
    for (const ln of pg) { s += `(${esc(ln)}) Tj T*\n`; y -= lineH; }
    s += 'ET';
    return s;
  });

  for (let p = 0; p < pages.length; p++) {
    const cId = nextId++; const pId = nextId++;
    contentIds.push(cId); pageIds.push(pId);
    objs[cId] = `${cId} 0 obj\n<< /Length ${Buffer.byteLength(contentStreams[p])} >>\nstream\n${contentStreams[p]}\nendstream\nendobj\n`;
    objs[pId] = `${pId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${cId} 0 R >>\nendobj\n`;
  }

  objs[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objs[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`;
  objs[fontId] = `${fontId} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 1; i < nextId; i++) {
    if (!objs[i]) continue;
    offsets[i] = Buffer.byteLength(pdf);
    pdf += objs[i];
  }
  const xrefPos = Buffer.byteLength(pdf);
  const count = nextId; // objetos 0..nextId-1
  pdf += `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let i = 1; i < count; i++) {
    pdf += `${String(offsets[i] ?? 0).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

export function renderExport(formato: string, rows: Row[], titulo: string): { mime: string; ext: string; buffer: Buffer } {
  const f = String(formato || 'CSV').toUpperCase();
  if (f === 'XLSX') return { mime: 'application/vnd.ms-excel', ext: 'xls', buffer: Buffer.from(toXlsx(rows, titulo), 'utf8') };
  if (f === 'PDF') return { mime: 'application/pdf', ext: 'pdf', buffer: toPdf(rows, titulo) };
  // CSV (default)
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const escC = (v: unknown) => `"${neutralizarFormula(v).replace(/"/g, '""')}"`;
  const csv = [cols.join(';'), ...rows.map((r) => cols.map((c) => escC(r[c])).join(';'))].join('\n');
  return { mime: 'text/csv', ext: 'csv', buffer: Buffer.from(csv, 'utf8') };
}
