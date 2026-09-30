import { CspReportController, normalizarRelatoriosCsp } from './csp-report.controller';

describe('Relatórios de CSP', () => {
  it('formato report-uri (application/csp-report)', () => {
    const [r] = normalizarRelatoriosCsp({
      'csp-report': {
        'document-uri': 'https://painel.x.com.br/financeiro?token=SEGREDO',
        'violated-directive': 'script-src-elem',
        'effective-directive': 'script-src-elem',
        'blocked-uri': 'https://evil.example/x.js?cpf=123',
        'source-file': 'https://painel.x.com.br/assets/index.js',
        'line-number': 42,
      },
    });
    expect(r).toEqual({
      diretiva: 'script-src-elem', bloqueado: 'https://evil.example/x.js', pagina: 'https://painel.x.com.br/financeiro',
      arquivo: 'https://painel.x.com.br/assets/index.js', linha: 42, modo: 'report',
    });
  });

  it('formato report-to (application/reports+json), com disposition enforce', () => {
    const r = normalizarRelatoriosCsp([
      { type: 'csp-violation', body: { documentURL: 'https://p/a', effectiveDirective: 'img-src', blockedURL: 'https://cdn/x.png', disposition: 'enforce' } },
      { type: 'deprecation', body: {} },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ diretiva: 'img-src', modo: 'enforce', bloqueado: 'https://cdn/x.png' });
  });

  it('nunca guarda query string (token/dado pessoal) nem valores gigantes', () => {
    const [r] = normalizarRelatoriosCsp({ 'csp-report': { 'blocked-uri': `https://a/b?t=${'x'.repeat(5000)}`, 'document-uri': 'inline' } });
    expect(r.bloqueado).toBe('https://a/b');
    expect(r.pagina).toBe('inline');
  });

  it('lixo, lista enorme e corpo vazio não quebram (máx. 20 por POST)', () => {
    expect(normalizarRelatoriosCsp(undefined)).toEqual([]);
    expect(normalizarRelatoriosCsp('texto')).toEqual([]);
    const muitos = Array.from({ length: 100 }, () => ({ type: 'csp-violation', body: { effectiveDirective: 'img-src' } }));
    expect(normalizarRelatoriosCsp(muitos)).toHaveLength(20);
  });

  it('controller: 1 métrica + 1 log por violação', () => {
    const metrics = { incCspViolation: jest.fn() } as any;
    const c = new CspReportController(metrics);
    c.receber({ 'csp-report': { 'effective-directive': 'connect-src', 'blocked-uri': 'https://x' } }, { headers: {} } as any);
    expect(metrics.incCspViolation).toHaveBeenCalledWith('connect-src', 'report');
  });

  // Rota pública: a diretiva vira rótulo de métrica — valor arbitrário criaria
  // séries sem teto (memória do processo e do Prometheus).
  it('diretiva fora da allowlist CSP vira "outra" — cardinalidade limitada', () => {
    const lixo = Array.from({ length: 20 }, (_, i) => ({ type: 'csp-violation', body: { effectiveDirective: `ataque-${i}-${'x'.repeat(40)}` } }));
    const diretivas = new Set(normalizarRelatoriosCsp(lixo).map((r) => r.diretiva));
    expect([...diretivas]).toEqual(['outra']);
    const [r] = normalizarRelatoriosCsp({ 'csp-report': { 'effective-directive': 'SCRIPT-SRC' } });
    expect(r.diretiva).toBe('script-src');
  });
});
