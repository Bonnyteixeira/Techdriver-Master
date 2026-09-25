/**
 * Trava anti-produção dos scripts de auditoria/fixture
 * (scripts/audit/_guard/production-guard.cjs). Esses scripts criam contas com
 * senha de fixture versionada — inclusive MASTER_ADMIN (g3-master_admin@x.test)
 * — e nunca podem rodar contra produção.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// .cjs sem tipos, compartilhado com scripts .mjs/.ts — por isso require.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const guard = require('../../../scripts/audit/_guard/production-guard.cjs');

describe('audit production guard', () => {
  const local = { NODE_ENV: 'development', DB_HOST: 'localhost', API: 'http://localhost:3001/api/v1' };

  it('libera o ambiente local padrão', () => {
    expect(guard.evaluate(local)).toEqual({ ok: true, reasons: [] });
  });

  it('libera os hosts de serviço do docker-compose e socket unix', () => {
    expect(guard.evaluate({ DB_HOST: 'pgbouncer', DB_MIGRATION_HOST: 'postgres', PGHOST: '/var/run/postgresql' }).ok).toBe(true);
  });

  it.each(['production', 'PRODUCTION', ' production '])('recusa NODE_ENV=%j', (v) => {
    const r = guard.evaluate({ ...local, NODE_ENV: v });
    expect(r.ok).toBe(false);
    expect(r.reasons).toContain('NODE_ENV=production');
  });

  it('recusa APP_ENV=production mesmo com NODE_ENV de dev', () => {
    expect(guard.evaluate({ ...local, APP_ENV: 'production' }).ok).toBe(false);
  });

  it.each([
    ['DB_HOST', 'db.techdriver.com.br'],
    ['DB_MIGRATION_HOST', '10.0.0.5'],
    ['PGHOST', 'techdriver-prod.abc.sa-east-1.rds.amazonaws.com'],
    ['DATABASE_URL', 'postgres://u:p@db.techdriver.com.br:5432/techdriver_db'],
    ['API', 'https://api.techdriver.com.br/api/v1'],
  ])('recusa %s não-local (%s) — fail-closed', (k, v) => {
    const r = guard.evaluate({ ...local, [k]: v });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toContain(k);
  });

  it('AUDIT_ALLOWED_HOSTS libera um host descartável explícito', () => {
    expect(guard.evaluate({ ...local, DB_HOST: 'staging-db', AUDIT_ALLOWED_HOSTS: 'staging-db' }).ok).toBe(true);
  });

  it('PRODUCTION_DB_HOSTS vence o allowlist', () => {
    const r = guard.evaluate({ ...local, DB_HOST: 'staging-db', AUDIT_ALLOWED_HOSTS: 'staging-db', PRODUCTION_DB_HOSTS: 'staging-db' });
    expect(r.ok).toBe(false);
    expect(r.reasons[0]).toContain('PRODUCTION_DB_HOSTS');
  });

  it('extrai host de URL com IPv6 e credenciais', () => {
    expect(guard.hostOf('postgres://u:p@[::1]:5432/db')).toBe('::1');
    expect(guard.hostOf('')).toBeNull();
  });

  describe('ambiente efetivo (process.env por cima do .env)', () => {
    let dir: string;
    beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-')); });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    it('pega NODE_ENV=production vindo SÓ do .env que o script vai carregar', () => {
      const f = path.join(dir, '.env');
      fs.writeFileSync(f, '# c\nNODE_ENV="production"\nDB_HOST=localhost\n');
      expect(guard.evaluate(guard.effectiveEnv({}, [f])).ok).toBe(false);
    });

    it('process.env vence o .env (mesma precedência do dotenv)', () => {
      const f = path.join(dir, '.env');
      fs.writeFileSync(f, 'DB_HOST=db.techdriver.com.br\r\n');
      expect(guard.evaluate(guard.effectiveEnv({ DB_HOST: 'localhost' }, [f])).ok).toBe(true);
    });

    it('arquivo .env ausente não quebra a avaliação', () => {
      expect(guard.evaluate(guard.effectiveEnv(local, [path.join(dir, 'nao-existe')])).ok).toBe(true);
    });
  });
});
