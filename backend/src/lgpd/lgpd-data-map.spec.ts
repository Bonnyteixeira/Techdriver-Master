import { MAPA_DADOS_PESSOAIS, REFERENCIAS_CLASSIFICADAS } from './lgpd-data-map';

// Invariantes estáticas do mapa. A cobertura contra o schema REAL (toda
// coluna que referencia pessoa está no mapa ou classificada) é provada pela
// varredura em scripts/audit/lgpd-sweep, que roda contra o Postgres.
describe('MAPA_DADOS_PESSOAIS — invariantes', () => {
  const SEGREDO = /^(password_hash|mfa_secret|refresh_token|reset_password_token|biometric_secret_hash|gateway_token|gateway_customer_id|codigo_hash|arquivo_base64|.*otp_hash)$/;

  it('nenhuma coluna exportada é segredo/credencial', () => {
    for (const r of MAPA_DADOS_PESSOAIS) {
      for (const c of r.exportar ?? []) expect(SEGREDO.test(c) ? `${r.tabela}.${c}` : null).toBeNull();
    }
  });

  it('toda regra RETER declara base legal (LGPD art. 16)', () => {
    for (const r of MAPA_DADOS_PESSOAIS.filter((x) => x.acao === 'RETER')) expect(r.baseLegal).toBeTruthy();
  });

  it('toda regra ANONIMIZAR tem pelo menos um campo no SET', () => {
    for (const r of MAPA_DADOS_PESSOAIS.filter((x) => x.acao === 'ANONIMIZAR')) {
      expect(Object.keys(r.set ?? {}).length).toBeGreaterThan(0);
    }
  });

  it('nenhuma (tabela, coluna-chave) aparece duas vezes', () => {
    const vistos = new Set<string>();
    for (const r of MAPA_DADOS_PESSOAIS) {
      for (const k of r.chaves) {
        const id = `${r.tabela}.${k.coluna}`;
        expect(vistos.has(id) ? id : null).toBeNull();
        vistos.add(id);
      }
    }
  });

  it('nenhuma referência classificada como "não-titular" também está no mapa', () => {
    const chaves = new Set(MAPA_DADOS_PESSOAIS.flatMap((r) => r.chaves.map((k) => `${r.tabela}.${k.coluna}`)));
    for (const ref of Object.keys(REFERENCIAS_CLASSIFICADAS)) expect(chaves.has(ref) ? ref : null).toBeNull();
  });

  it('identificadores SQL são só [a-z0-9_] (o motor interpola nomes de tabela/coluna)', () => {
    for (const r of MAPA_DADOS_PESSOAIS) {
      expect(r.tabela).toMatch(/^[a-z0-9_]+$/);
      for (const k of r.chaves) expect(k.coluna).toMatch(/^[a-z0-9_]+$/);
      for (const c of r.exportar ?? []) expect(c).toMatch(/^[a-z0-9_]+$/);
      for (const c of Object.keys(r.set ?? {})) expect(c).toMatch(/^[a-z0-9_]+$/);
    }
  });
});
