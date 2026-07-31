import { encryptedColumn, encryptValue, decryptValue } from './encrypted-column.transformer';

// P7 (hardening): credenciais de gateway/WhatsApp/IA em texto puro no banco
// era um achado crítico da auditoria. Este transformer é quem fecha isso —
// testado de forma isolada da entidade, garantindo round-trip correto e
// compatibilidade com dado legado em texto puro (migração sem downtime).

describe('encryptedColumn (P7 — AES-256-GCM)', () => {
  const original = process.env.ENCRYPTION_KEY;
  beforeAll(() => { process.env.ENCRYPTION_KEY = 'chave-de-teste-bem-forte-para-o-jest'; });
  afterAll(() => { process.env.ENCRYPTION_KEY = original; });

  it('criptografa um valor e o resultado não contém o texto original', () => {
    const stored = encryptedColumn.to!('sk_live_super_secreta_123');
    expect(stored).not.toContain('sk_live_super_secreta_123');
    expect(stored).toMatch(/^enc:v1:/);
  });

  it('round-trip: decifrar o que foi cifrado devolve o valor original', () => {
    const stored = encryptedColumn.to!('minha-credencial-de-gateway');
    const back = encryptedColumn.from!(stored);
    expect(back).toBe('minha-credencial-de-gateway');
  });

  it('duas criptografias do mesmo valor produzem textos cifrados diferentes (IV aleatório)', () => {
    const a = encryptedColumn.to!('mesmo-valor');
    const b = encryptedColumn.to!('mesmo-valor');
    expect(a).not.toBe(b);
    expect(encryptedColumn.from!(a)).toBe('mesmo-valor');
    expect(encryptedColumn.from!(b)).toBe('mesmo-valor');
  });

  it('null/undefined/vazio passam direto, sem tentar cifrar', () => {
    expect(encryptedColumn.to!(null)).toBeNull();
    expect(encryptedColumn.to!(undefined)).toBeNull();
    expect(encryptedColumn.to!('')).toBe('');
    expect(encryptedColumn.from!(null)).toBeNull();
    expect(encryptedColumn.from!('')).toBe('');
  });

  it('dado legado em texto puro (sem prefixo enc:v1:) é lido normalmente, sem quebrar', () => {
    expect(encryptedColumn.from!('chave-antiga-em-texto-puro')).toBe('chave-antiga-em-texto-puro');
  });

  it('dado corrompido/chave trocada não derruba a leitura — devolve o valor bruto', () => {
    const stored = encryptedColumn.to!('valor-qualquer')!;
    const corrompido = stored.slice(0, -4) + 'AAAA';
    expect(() => encryptedColumn.from!(corrompido)).not.toThrow();
  });

  it('encryptValue/decryptValue (helpers usados fora de colunas de entidade) fazem o mesmo round-trip', () => {
    const stored = encryptValue('valor-avulso');
    expect(decryptValue(stored)).toBe('valor-avulso');
  });
});
