import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { findProductionSecretProblem, KNOWN_PUBLIC_SECRET_SHA256, KNOWN_WEAK_SECRETS } from './production-secrets';

describe('findProductionSecretProblem (boot em produção)', () => {
  const forte = (c: string) => c.repeat(64);
  const ok = { JWT_SECRET: forte('a'), JWT_REFRESH_SECRET: forte('b'), ENCRYPTION_KEY: forte('c'), DB_PASSWORD: forte('d') };

  it('aceita segredos fortes, distintos e não-placeholder', () => {
    expect(findProductionSecretProblem(ok)).toBeNull();
  });

  it.each(KNOWN_WEAK_SECRETS)('recusa valor conhecido de dev/exemplo %j', (weak) => {
    expect(findProductionSecretProblem({ ...ok, ENCRYPTION_KEY: weak })).toMatch(/ENCRYPTION_KEY está usando um valor de exemplo/);
  });

  it('recusa os placeholders REAIS do .env.production.example (JWT e ENCRYPTION_KEY)', () => {
    const exemplo = fs.readFileSync(path.resolve(__dirname, '../../../../.env.production.example'), 'utf8');
    const val = (k: string) => (exemplo.match(new RegExp(`^${k}=(.*)$`, 'm')) as RegExpMatchArray)[1].trim();
    for (const k of ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'ENCRYPTION_KEY']) {
      const v = val(k);
      expect(v.length).toBeGreaterThanOrEqual(32); // por isso passava na checagem de tamanho
      expect(findProductionSecretProblem({ ...ok, [k]: v })).toMatch(new RegExp(`^${k} ainda está com o placeholder`));
    }
  });

  it('placeholder é detectado sem diferenciar caixa nem espaços', () => {
    expect(findProductionSecretProblem({ ...ok, DB_PASSWORD: '  substituir_por_senha_forte_de_banco_aqui  ' })).toMatch(/placeholder/);
  });

  it.each(['JWT_SECRET', 'JWT_REFRESH_SECRET'])('recusa %s com menos de 32 caracteres', (k) => {
    expect(findProductionSecretProblem({ ...ok, [k]: 'x'.repeat(31) })).toMatch(new RegExp(`^${k} tem menos de 32`));
    expect(findProductionSecretProblem({ ...ok, [k]: 'y'.repeat(32) })).toBeNull();
  });

  it('recusa JWT_SECRET igual ao JWT_REFRESH_SECRET', () => {
    expect(findProductionSecretProblem({ ...ok, JWT_REFRESH_SECRET: ok.JWT_SECRET })).toMatch(/são iguais/);
  });

  it('recusa a antiga "senha padrão" do Redis documentada no exemplo', () => {
    expect(findProductionSecretProblem({ ...ok, REDIS_PASSWORD: 'techdriver_redis' })).toMatch(/^REDIS_PASSWORD está usando um valor de exemplo/);
  });

  it('recusa valor cujo sha256 está em KNOWN_PUBLIC_SECRET_SHA256 (segredo já publicado)', () => {
    const vazado = 'valor-que-vazou-num-script-de-auditoria-0123456789';
    const h = createHash('sha256').update(vazado).digest('hex');
    expect(findProductionSecretProblem({ ...ok, METRICS_TOKEN: vazado })).toBeNull();
    KNOWN_PUBLIC_SECRET_SHA256.push(h);
    try {
      expect(findProductionSecretProblem({ ...ok, METRICS_TOKEN: vazado })).toMatch(/^METRICS_TOKEN usa um valor que já está publicado/);
      expect(findProductionSecretProblem({ ...ok, REDIS_PASSWORD: vazado })).toMatch(/^REDIS_PASSWORD usa um valor que já está publicado/);
    } finally {
      KNOWN_PUBLIC_SECRET_SHA256.pop();
    }
  });

  it('a lista de hashes públicos só contém sha256 válidos', () => {
    for (const h of KNOWN_PUBLIC_SECRET_SHA256) expect(h).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each(['APP_DB_PASSWORD', 'REDIS_PASSWORD', 'METRICS_TOKEN'])('%s agora também passa pelas checagens', (k) => {
    expect(findProductionSecretProblem({ ...ok, [k]: 'changeme' })).toMatch(new RegExp(`^${k} `));
    expect(findProductionSecretProblem({ ...ok, [k]: 'SUBSTITUIR_POR_ALGO_AQUI' })).toMatch(/placeholder/);
  });

  it('variáveis ausentes são problema de outra checagem (REQUIRED_ENV_VARS), não desta', () => {
    expect(findProductionSecretProblem({})).toBeNull();
  });
});
