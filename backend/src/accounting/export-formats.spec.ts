import { renderExport, toPdf, toXlsx } from './export-formats';

describe('export-formats (Gate 7.3 R-2)', () => {
  const rows = [
    { conta: 'Receita bruta', valor: 12345.67, grupo: 'RECEITA' },
    { conta: '(-) Impostos "5%"', valor: -617.28, grupo: 'DEDUCAO' },
  ];

  it('XLSX é SpreadsheetML válido, com cabeçalho e escape de XML', () => {
    const x = toXlsx(rows, 'DRE 2026-07');
    expect(x).toContain('<?mso-application progid="Excel.Sheet"?>');
    expect(x).toContain('urn:schemas-microsoft-com:office:spreadsheet');
    expect(x).toContain('<Data ss:Type="String">conta</Data>');
    expect(x).toContain('<Data ss:Type="Number">12345.67</Data>');
    expect(x).toContain('&quot;5%&quot;'); // aspas escapadas
  });

  it('PDF começa com %PDF e termina com %%EOF e tem xref', () => {
    const buf = toPdf(rows, 'DRE');
    const s = buf.toString('latin1');
    expect(s.startsWith('%PDF-1.4')).toBe(true);
    expect(s.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(s).toContain('xref');
    expect(s).toContain('/Type /Catalog');
    expect(s).toContain('startxref');
  });

  it('PDF pagina datasets grandes (multi-página)', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ n: i, v: i * 10 }));
    const s = toPdf(many, 'grande').toString('latin1');
    expect(s).toContain('/Count 4'); // ~200 linhas / ~55 por página
  });

  it('renderExport devolve mime/ext corretos por formato', () => {
    expect(renderExport('XLSX', rows, 't').ext).toBe('xls');
    expect(renderExport('PDF', rows, 't').mime).toBe('application/pdf');
    expect(renderExport('CSV', rows, 't').ext).toBe('csv');
    expect(renderExport('qualquer', rows, 't').ext).toBe('csv'); // fallback
  });

  it('CSV mantém o formato legado (;, aspas dobradas)', () => {
    const csv = renderExport('CSV', rows, 't').buffer.toString('utf8');
    expect(csv.split('\n')[0]).toBe('conta;valor;grupo');
    expect(csv).toContain('"(-) Impostos ""5%"""');
  });

  it('CSV neutraliza CSV/Formula Injection (Fechamento pra produção 2026-09-22)', () => {
    const maliciosas = [
      { conta: '=cmd|\'/c calc\'!A1', valor: 1, grupo: 'X' },
      { conta: '+HYPERLINK("http://evil")', valor: 1, grupo: 'X' },
      { conta: '-1+1', valor: 1, grupo: 'X' },
      { conta: '@SUM(A1)', valor: 1, grupo: 'X' },
    ];
    const csv = renderExport('CSV', maliciosas, 't').buffer.toString('utf8');
    expect(csv).toContain("\"'=cmd|'/c calc'!A1\"");
    expect(csv).toContain('"\'+HYPERLINK(""http://evil"")"');
    expect(csv).toContain('"\'-1+1"');
    expect(csv).toContain('"\'@SUM(A1)"');
    // valor numérico legítimo nunca é mexido, mesmo que comece com "-"
    expect(renderExport('CSV', [{ v: -617.28 }], 't').buffer.toString('utf8')).toContain('"-617.28"');
  });

  it('XLSX neutraliza CSV/Formula Injection além do escape de XML', () => {
    const x = toXlsx([{ conta: '=cmd|\'/c calc\'!A1', valor: 1 }], 't');
    expect(x).toContain("<Data ss:Type=\"String\">'=cmd|'/c calc'!A1</Data>");
    // número legítimo continua Type="Number" intocado
    expect(x).toContain('<Data ss:Type="Number">1</Data>');
  });
});
