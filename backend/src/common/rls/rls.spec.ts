import { defer, lastValueFrom, of } from 'rxjs';
import { Role } from '../../roles/roles.enum';

// RLS Fase B — o patch mexe no protótipo do PostgresQueryRunner. Cada arquivo
// de teste do Jest tem o próprio registro de módulos, então os stubs abaixo não
// vazam para outras suítes; ainda assim os originais são restaurados no fim.
describe('RLS Fase B — contexto, interceptor e patch do QueryRunner', () => {
  let PostgresQueryRunner: any;
  let rlsStore: any;
  let SQL_TENANT_LOCAL: string;
  let RlsInterceptor: any;
  let contextoRls: () => any;
  let chamadas: Array<{ q: string; p?: unknown[] }>;
  const originais: Record<string, unknown> = {};

  beforeAll(() => {
    // require() de propósito: os módulos têm de ser carregados DENTRO do
    // isolateModules, depois dos stubs, para o patch capturar os stubs.
    /* eslint-disable @typescript-eslint/no-require-imports */
    jest.isolateModules(() => {
      ({ PostgresQueryRunner } = require('typeorm/driver/postgres/PostgresQueryRunner'));
      const proto = PostgresQueryRunner.prototype;
      originais.query = proto.query;
      originais.startTransaction = proto.startTransaction;
      proto.query = async function (q: string, p?: unknown[]) {
        chamadas.push({ q, p });
        if (q === 'SELECT boom') throw new Error('falha simulada');
        return [{ ok: true }];
      };
      proto.startTransaction = async function () {
        this.isTransactionActive = true;
        if (this.transactionDepth === 0) await this.query('START TRANSACTION');
        this.transactionDepth += 1;
      };
      ({ rlsStore, SQL_TENANT_LOCAL, contextoRls } = require('./rls-context'));
      ({ RlsInterceptor } = require('./rls.interceptor'));
      new RlsInterceptor(); // instala o patch sobre os stubs
    });
    /* eslint-enable @typescript-eslint/no-require-imports */
  });

  afterAll(() => {
    Object.assign(PostgresQueryRunner.prototype, originais);
  });

  const runner = (ativo = false, depth = 0) => {
    const r = Object.create(PostgresQueryRunner.prototype);
    r.isTransactionActive = ativo;
    r.transactionDepth = depth;
    return r;
  };

  beforeEach(() => { chamadas = []; delete process.env.DB_RLS_ENFORCED; });

  it('sem contexto (Matriz, jobs, rotas públicas): query passa direto, sem BEGIN', async () => {
    await runner().query('SELECT 1');
    expect(chamadas.map((c) => c.q)).toEqual(['SELECT 1']);
  });

  it('com contexto: BEGIN → SET LOCAL do tenant → query → COMMIT na mesma conexão', async () => {
    await rlsStore.run({ tenantId: 't-A' }, () => runner().query('SELECT * FROM corridas', ['x']));
    expect(chamadas).toEqual([
      { q: 'BEGIN', p: undefined },
      { q: SQL_TENANT_LOCAL, p: ['t-A'] },
      { q: 'SELECT * FROM corridas', p: ['x'] },
      { q: 'COMMIT', p: undefined },
    ]);
    expect(SQL_TENANT_LOCAL).toMatch(/set_config\('app\.bypass_rls', 'off', true\)/);
    expect(SQL_TENANT_LOCAL).toMatch(/set_config\('app\.current_tenant', \$1, true\)/);
  });

  it('erro na query: ROLLBACK e o erro original propaga (nada fica pendurado)', async () => {
    await expect(rlsStore.run({ tenantId: 't-A' }, () => runner().query('SELECT boom'))).rejects.toThrow('falha simulada');
    expect(chamadas.map((c) => c.q)).toEqual(['BEGIN', SQL_TENANT_LOCAL, 'SELECT boom', 'ROLLBACK']);
  });

  it('dentro de transação já aberta: não reabre BEGIN (o SET LOCAL já foi feito no início dela)', async () => {
    await rlsStore.run({ tenantId: 't-A' }, () => runner(true, 1).query('UPDATE wallets SET x = 1'));
    expect(chamadas.map((c) => c.q)).toEqual(['UPDATE wallets SET x = 1']);
  });

  it('transação da aplicação: SET LOCAL logo após o START TRANSACTION, só na raiz', async () => {
    const r = runner();
    await rlsStore.run({ tenantId: 't-B' }, async () => {
      await r.startTransaction();
      await r.startTransaction(); // aninhada (savepoint) — não repete
    });
    expect(chamadas).toEqual([
      { q: 'START TRANSACTION', p: undefined },
      { q: SQL_TENANT_LOCAL, p: ['t-B'] },
    ]);
  });

  describe('RlsInterceptor', () => {
    const ctxHttp = (user: unknown, tipo = 'http') => ({
      getType: () => tipo,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as any;
    const lerContexto = { handle: () => defer(() => of(contextoRls())) };
    const interceptor = () => new RlsInterceptor();

    it.each([Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE, Role.ATTENDANT])('%s: handler roda com o tenant do JWT no contexto', async (role) => {
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role, tenantId: 't-A' }), lerContexto));
      expect(visto).toEqual({ tenantId: 't-A' });
    });

    it('papel travado sem tenant → contexto com tenant vazio (o banco não mostra nada)', async () => {
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role: Role.MANAGER, tenantId: null }), lerContexto));
      expect(visto).toEqual({ tenantId: '' });
    });

    it.each([Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.CONTADOR, Role.DRIVER, Role.PASSENGER])(
      '%s: fora da Fase B — sem contexto (bypass padrão do papel)', async (role) => {
        const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role, tenantId: 't-A' }), lerContexto));
        expect(visto).toBeUndefined();
      });

    it('sem usuário (rota pública) e WebSocket: sem contexto', async () => {
      expect(await lastValueFrom(interceptor().intercept(ctxHttp(undefined), lerContexto))).toBeUndefined();
      expect(await lastValueFrom(interceptor().intercept(ctxHttp({ role: Role.TENANT_ADMIN, tenantId: 't' }, 'ws'), lerContexto))).toBeUndefined();
    });

    it('DB_RLS_ENFORCED=false é o interruptor de emergência', async () => {
      process.env.DB_RLS_ENFORCED = 'false';
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role: Role.TENANT_ADMIN, tenantId: 't-A' }), lerContexto));
      expect(visto).toBeUndefined();
    });

    it('o contexto acompanha o trabalho assíncrono disparado pelo handler (ex.: auditoria fire-and-forget)', async () => {
      const assinc = { handle: () => defer(async () => { await new Promise((r) => setTimeout(r, 5)); return contextoRls(); }) };
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role: Role.TENANT_ADMIN, tenantId: 't-C' }), assinc));
      expect(visto).toEqual({ tenantId: 't-C' });
    });
  });
});
