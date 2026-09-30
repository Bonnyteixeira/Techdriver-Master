import { defer, lastValueFrom, of } from 'rxjs';
import { Role } from '../../roles/roles.enum';

// RLS Fase B/C — o patch mexe no protótipo do PostgresQueryRunner. Cada arquivo
// de teste do Jest tem o próprio registro de módulos, então os stubs abaixo não
// vazam para outras suítes; ainda assim os originais são restaurados no fim.
describe('RLS — contexto declarado, interceptor e patch do QueryRunner', () => {
  let PostgresQueryRunner: any;
  let rls: any;
  let RlsInterceptor: any;
  let RlsMiddleware: any;
  let RLS_CONTEXTO_ROTA: string;
  let chamadas: Array<{ q: string; p?: unknown[] }>;
  const originais: Record<string, unknown> = {};
  const A = '11111111-1111-4111-8111-111111111111';
  const U = '22222222-2222-4222-8222-222222222222';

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
      rls = require('./rls-context');
      ({ RlsInterceptor, RlsMiddleware, RLS_CONTEXTO_ROTA } = require('./rls.interceptor'));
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
  const semContexto = async (origem: string) => {
    const m = await rls.rlsQueriesSemContexto.get();
    return m.values.find((v: any) => v.labels.origem === origem)?.value ?? 0;
  };

  beforeEach(() => { chamadas = []; delete process.env.DB_RLS_ENFORCED; jest.spyOn(console, 'warn').mockImplementation(() => undefined); });
  afterEach(() => jest.restoreAllMocks());

  describe('sqlDoContexto — o SET LOCAL de cada tipo', () => {
    it('tenant: bypass off + tenant do JWT, sem usuário/papel/grants/posse', () => {
      const sql = rls.sqlDoContexto({ tipo: 'tenant', tenantId: A });
      expect(sql).toContain(`set_config('app.bypass_rls', 'off', true)`);
      expect(sql).toContain(`set_config('app.current_tenant', '${A}', true)`);
      expect(sql).toContain(`set_config('app.grant_tenants', '', true)`);
      expect(sql).toContain(`set_config('app.current_owner', '', true)`);
    });

    it('tenant com usuário: grava app.current_user (regras por participação, ex.: conversas)', () => {
      expect(rls.sqlDoContexto({ tipo: 'tenant', tenantId: A, userId: U })).toContain(`set_config('app.current_user', '${U}', true)`);
    });

    it('formato da Fase B ({ tenantId } sem tipo) continua sendo tenant', () => {
      expect(rls.sqlDoContexto({ tenantId: A })).toBe(rls.sqlDoContexto({ tipo: 'tenant', tenantId: A }));
    });

    it.each(['rede', 'autenticacao'])('%s: bypass DECLARADO (on), nenhum tenant', (tipo) => {
      const sql = rls.sqlDoContexto({ tipo });
      expect(sql).toContain(`set_config('app.bypass_rls', 'on', true)`);
      expect(sql).toContain(`set_config('app.current_tenant', '', true)`);
    });

    it('contador: sem tenant próprio; as franquias vêm dos grants, calculadas pelo banco', () => {
      const sql = rls.sqlDoContexto({ tipo: 'contador', userId: U, papel: Role.CONTADOR });
      expect(sql).toContain(`set_config('app.bypass_rls', 'off', true)`);
      expect(sql).toContain(`set_config('app.current_tenant', '', true)`);
      expect(sql).toContain(`set_config('app.grant_tenants', app_contador_tenants('${U}'), true)`);
    });

    it('posse: tenant do perfil + perfil calculado pelo banco a partir do usuário', () => {
      const sql = rls.sqlDoContexto({ tipo: 'posse', tenantId: A, userId: U, papel: Role.DRIVER });
      expect(sql).toContain(`set_config('app.current_tenant', '${A}', true)`);
      expect(sql).toContain(`set_config('app.current_owner', app_perfil_do_usuario('${U}', 'DRIVER'), true)`);
    });

    it('valor fora do formato (não-UUID, papel com aspas) vira \'\' — nunca entra no SQL', () => {
      const sql = rls.sqlDoContexto({ tipo: 'posse', tenantId: `x'; DROP TABLE t; --`, userId: 'nao-uuid', papel: `DRIVER'` });
      expect(sql).not.toMatch(/DROP|nao-uuid|DRIVER'/);
      expect(sql).toContain(`set_config('app.current_tenant', '', true)`);
    });

    it('indefinido: nenhum SET (roda com o padrão do papel e conta como sem contexto)', () => {
      expect(rls.sqlDoContexto({ tipo: 'indefinido' })).toBeNull();
    });
  });

  describe('patch do QueryRunner', () => {
    it('sem contexto: query passa direto, sem BEGIN, e entra no contador de sem contexto', async () => {
      const antes = await semContexto('sem-contexto:desconhecida');
      await runner().query('SELECT 1');
      expect(chamadas.map((c) => c.q)).toEqual(['SELECT 1']);
      expect(await semContexto('sem-contexto:desconhecida')).toBe(antes + 1);
    });

    it('contexto indefinido: idem, rotulado pela origem', async () => {
      await rls.executarComContexto({ tipo: 'indefinido', origem: 'http:GET /x' }, () => runner().query('SELECT 1'));
      expect(chamadas.map((c) => c.q)).toEqual(['SELECT 1']);
      expect(await semContexto('http:GET /x')).toBe(1);
    });

    it('com contexto: BEGIN + SET LOCAL num envio → query → COMMIT, na mesma conexão', async () => {
      await rls.rlsStore.run({ tenantId: A }, () => runner().query('SELECT * FROM corridas', ['x']));
      expect(chamadas).toEqual([
        { q: `BEGIN; ${rls.sqlDoContexto({ tenantId: A })}`, p: undefined },
        { q: 'SELECT * FROM corridas', p: ['x'] },
        { q: 'COMMIT', p: undefined },
      ]);
    });

    it('rede (Matriz/job): o bypass é declarado com SET LOCAL, não herdado', async () => {
      await rls.executarComoRede('job:x', () => runner().query('SELECT 1'));
      expect(chamadas[0].q).toBe(`BEGIN; ${rls.sqlDoContexto({ tipo: 'rede' })}`);
      expect(await semContexto('job:x')).toBe(0);
    });

    it('erro na query: ROLLBACK e o erro original propaga (nada fica pendurado)', async () => {
      await expect(rls.rlsStore.run({ tenantId: A }, () => runner().query('SELECT boom'))).rejects.toThrow('falha simulada');
      expect(chamadas.map((c) => c.q)).toEqual([`BEGIN; ${rls.sqlDoContexto({ tenantId: A })}`, 'SELECT boom', 'ROLLBACK']);
    });

    it('dentro de transação já aberta: não reabre BEGIN (o SET LOCAL já foi feito no início dela)', async () => {
      await rls.rlsStore.run({ tenantId: A }, () => runner(true, 1).query('UPDATE wallets SET x = 1'));
      expect(chamadas.map((c) => c.q)).toEqual(['UPDATE wallets SET x = 1']);
    });

    it('transação da aplicação: SET LOCAL logo após o START TRANSACTION, só na raiz', async () => {
      const r = runner();
      await rls.rlsStore.run({ tenantId: A }, async () => {
        await r.startTransaction();
        await r.startTransaction(); // aninhada (savepoint) — não repete
      });
      expect(chamadas).toEqual([
        { q: 'START TRANSACTION', p: undefined },
        { q: rls.sqlDoContexto({ tenantId: A }), p: undefined },
      ]);
    });

    it('DB_RLS_ENFORCED=false é o interruptor de emergência: nenhum SET', async () => {
      process.env.DB_RLS_ENFORCED = 'false';
      await rls.rlsStore.run({ tenantId: A }, () => runner().query('SELECT 1'));
      expect(chamadas.map((c) => c.q)).toEqual(['SELECT 1']);
    });

    it('@ContextoDeRede: o método inteiro roda no contexto de rede declarado', async () => {
      class Job { @rls.ContextoDeRede('job:teste') async process() { return rls.contextoRls(); } }
      expect(await new Job().process()).toEqual({ tipo: 'rede', origem: 'job:teste' });
    });
  });

  describe('RlsInterceptor / RlsMiddleware', () => {
    const ctxHttp = (user: unknown, meta?: unknown) => ({
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => ({ user, method: 'GET', route: { path: '/api/v1/x' } }) }),
      getHandler: () => function h() { return undefined; },
      getClass: () => class C {},
      __meta: meta,
    }) as any;
    const ctxWs = (data: unknown) => ({
      getType: () => 'ws',
      switchToWs: () => ({ getClient: () => ({ data }), getPattern: () => 'ride.accept' }),
      getHandler: () => function h() { return undefined; },
    }) as any;
    const lerContexto = { handle: () => defer(() => of(rls.contextoRls())) };
    const reflector = (valor?: unknown) => ({ getAllAndOverride: (chave: string) => (chave === RLS_CONTEXTO_ROTA ? valor : undefined) });
    const interceptor = (valor?: unknown) => new RlsInterceptor(reflector(valor));

    it.each([Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE, Role.ATTENDANT])('%s → tenant do JWT', async (role) => {
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role, tenantId: 't-A' }), lerContexto));
      expect(visto).toMatchObject({ tipo: 'tenant', tenantId: 't-A', origem: 'http:GET /api/v1/x' });
    });

    it('papel de franquia sem tenant → tenant vazio (o banco não mostra nada)', async () => {
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role: Role.MANAGER, tenantId: null }), lerContexto));
      expect(visto).toMatchObject({ tipo: 'tenant', tenantId: '' });
    });

    it.each([Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN])(
      '%s (Matriz) → rede: bypass DECLARADO, não herdado do papel do banco', async (role) => {
        const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role, tenantId: null }), lerContexto));
        expect(visto).toMatchObject({ tipo: 'rede' });
      });

    it('CONTADOR → contador (grants resolvidos no banco pelo usuário)', async () => {
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role: Role.CONTADOR, sub: U, tenantId: null }), lerContexto));
      expect(visto).toMatchObject({ tipo: 'contador', userId: U, papel: Role.CONTADOR });
    });

    it.each([Role.DRIVER, Role.PASSENGER])('%s → posse (tenant do perfil + próprio perfil)', async (role) => {
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role, sub: U, tenantId: 't-A' }), lerContexto));
      expect(visto).toMatchObject({ tipo: 'posse', tenantId: 't-A', userId: U, papel: role });
    });

    it('rota pública com @ContextoRlsDaRota → o contexto declarado', async () => {
      const visto = await lastValueFrom(interceptor({ tipo: 'rede', motivo: 'webhook' }).intercept(ctxHttp(undefined), lerContexto));
      expect(visto).toMatchObject({ tipo: 'rede', origem: 'http:GET /api/v1/x (webhook)' });
    });

    it('rota pública SEM declaração → indefinido (conta no contador)', async () => {
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp(undefined), lerContexto));
      expect(visto).toMatchObject({ tipo: 'indefinido', origem: 'http:GET /api/v1/x' });
    });

    it('mensagem WebSocket → contexto do papel do handshake (client.data)', async () => {
      const visto = await lastValueFrom(interceptor().intercept(ctxWs({ role: Role.DRIVER, tenantId: 't-A', userId: U }), lerContexto));
      expect(visto).toMatchObject({ tipo: 'posse', tenantId: 't-A', userId: U, origem: 'ws:ride.accept' });
      const anonimo = await lastValueFrom(interceptor().intercept(ctxWs({}), lerContexto));
      expect(anonimo).toMatchObject({ tipo: 'indefinido', origem: 'ws:ride.accept' });
    });

    it('o contexto acompanha o trabalho assíncrono disparado pelo handler (ex.: auditoria fire-and-forget)', async () => {
      const assinc = { handle: () => defer(async () => { await new Promise((r) => setTimeout(r, 5)); return rls.contextoRls(); }) };
      const visto = await lastValueFrom(interceptor().intercept(ctxHttp({ role: Role.TENANT_ADMIN, tenantId: 't-C' }), assinc));
      expect(visto).toMatchObject({ tipo: 'tenant', tenantId: 't-C' });
    });

    it('RlsMiddleware: a fase dos guards roda em `autenticacao` declarado', () => {
      let visto: unknown;
      new RlsMiddleware().use({}, {}, () => { visto = rls.contextoRls(); });
      expect(visto).toEqual({ tipo: 'autenticacao', origem: 'http:guardas' });
    });
  });
});
