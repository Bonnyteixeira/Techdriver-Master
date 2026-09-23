import { Gate6LeastPrivilegeAndImmutableAudit1700000122000 } from './migrations/1700000122000-Gate6LeastPrivilegeAndImmutableAudit';

// Incidente real (2026-09-23): um `migration:run` sem APP_DB_PASSWORD fazia a
// Gate6 cair num fallback fixo de dev e rodar ALTER ROLE techdriver_app com
// ele — a senha do papel da aplicação (cluster inteiro) ia para um valor
// público do repositório. A migration agora aborta ANTES de qualquer SQL.
describe('Gate6 — APP_DB_PASSWORD obrigatória (fail-fast)', () => {
  const original = process.env.APP_DB_PASSWORD;
  afterEach(() => {
    if (original === undefined) delete process.env.APP_DB_PASSWORD;
    else process.env.APP_DB_PASSWORD = original;
  });

  const runner = () => ({ query: jest.fn().mockResolvedValue(undefined) });

  it.each([
    ['ausente', undefined],
    ['vazia', ''],
    ['só espaços', '   '],
  ])('aborta com mensagem clara quando APP_DB_PASSWORD está %s — sem executar nenhum SQL', async (_caso, valor) => {
    if (valor === undefined) delete process.env.APP_DB_PASSWORD;
    else process.env.APP_DB_PASSWORD = valor;
    const qr = runner();
    await expect(new Gate6LeastPrivilegeAndImmutableAudit1700000122000().up(qr as any)).rejects.toThrow(/APP_DB_PASSWORD não está definida/);
    expect(qr.query).not.toHaveBeenCalled();
  });

  it('nunca usa a senha fixa de dev: com a variável definida, o ALTER/CREATE ROLE leva exatamente o valor dela', async () => {
    process.env.APP_DB_PASSWORD = "s3nha-forte-com-'aspas";
    const qr = runner();
    await new Gate6LeastPrivilegeAndImmutableAudit1700000122000().up(qr as any);
    const sqlDoPapel = qr.query.mock.calls.map((c) => String(c[0])).find((sql) => sql.includes('ROLE techdriver_app LOGIN PASSWORD'));
    expect(sqlDoPapel).toContain("PASSWORD 's3nha-forte-com-''aspas'");
    expect(qr.query.mock.calls.some((c) => String(c[0]).includes('dev_only_change_me'))).toBe(false);
  });
});
