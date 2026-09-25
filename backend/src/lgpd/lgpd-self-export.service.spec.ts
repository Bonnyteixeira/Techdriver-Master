import { HttpException, UnauthorizedException } from '@nestjs/common';
import { LgpdSelfExportService, COTA_EXPORTS_24H, MAX_TENTATIVAS_DESAFIO, mascararEmail } from './lgpd-self-export.service';
import { MetodoSegundoFator } from './entities/lgpd-export-challenge.entity';

jest.mock('../common/utils/password.util', () => ({
  verifyPassword: jest.fn(async (_hash: string, pw: string) => pw === 'SenhaCerta!1'),
}));

// Monta o serviço com dependências falsas controláveis por teste. O caminho
// real contra Postgres (cota concorrente, consumo atômico) é provado pela
// varredura em scripts/audit/lgpd-sweep.
function montar(opts: { mfa?: boolean; exportsNas24h?: number; consumido?: boolean } = {}) {
  const user = { id: 'u1', tenantId: 't1', email: 'titular@exemplo.com', name: 'Titular', mfaEnabled: !!opts.mfa, passwordHash: 'h' };
  const desafiosDb = new Map<string, any>();
  const desafios: any = {
    update: jest.fn(async (crit: any, patch: any) => {
      if (typeof crit === 'string') Object.assign(desafiosDb.get(crit), patch);
    }),
    create: jest.fn((x: any) => ({ ...x })),
    save: jest.fn(async (x: any) => { const d = { ...x, id: `d${desafiosDb.size + 1}`, tentativas: 0, usadoEm: null }; desafiosDb.set(d.id, d); return d; }),
    findOne: jest.fn(async ({ where }: any) => {
      const d = desafiosDb.get(where.id);
      return d && d.userId === where.userId ? d : null;
    }),
    increment: jest.fn(async ({ id }: any) => { desafiosDb.get(id).tentativas += 1; }),
  };
  const qb: any = { addSelect: () => qb, where: () => qb, getOne: async () => user };
  const users: any = { createQueryBuilder: () => qb, findOne: async () => user };
  const pacote = { formato: 'techdriver.lgpd.portabilidade/v1', resumo: { secoes: 1, registros: 2, truncadas: [] }, secoes: [{ tabela: 'users', vinculo: 'id', registros: [{}, {}] }] };
  const lgpd: any = { resolverTitular: jest.fn(async () => ({ U: ['u1'], M: [], P: [], H: [], TODOS: ['u1'] })), montarPacotePortabilidade: jest.fn(async () => pacote) };
  const mfa: any = { validateCode: jest.fn(async (_u: string, c: string) => c === '123456') };
  const throttle: any = { assertNaoBloqueado: jest.fn(), registrarFalha: jest.fn(async () => 0), registrarSucesso: jest.fn() };
  let codigoEnviado = '';
  const email: any = { otpVerificacao: jest.fn(async (_to: string, _n: string, codigo: string) => { codigoEnviado = codigo; }) };
  const audit: any = { log: jest.fn() };
  const auditTx: any[] = [];
  const reqRepo = { create: (x: any) => x, save: async (x: any) => ({ ...x, id: 'abcdef12-0000-0000-0000-000000000000' }), update: jest.fn() };
  const auditRepo = { create: (x: any) => x, save: async (x: any) => { auditTx.push(x); return x; } };
  const manager: any = {
    query: jest.fn(async (sql: string) => (sql.includes('count(*)') ? [{ n: opts.exportsNas24h ?? 0 }] : [])),
    getRepository: (ent: any) => (ent.name === 'AuditLog' ? auditRepo : reqRepo),
  };
  const dataSource: any = {
    query: jest.fn(async () => (opts.consumido === false ? [[], 0] : [[{ id: 'x' }], 1])),
    transaction: jest.fn(async (cb: any) => cb(manager)),
  };
  const svc = new LgpdSelfExportService(desafios, users, lgpd, mfa, throttle, email, audit, dataSource);
  return { svc, desafiosDb, email, audit, auditTx, throttle, mfa, lgpd, codigo: () => codigoEnviado };
}

describe('LgpdSelfExportService — portabilidade em autoatendimento', () => {
  it('senha errada: 401, conta falha no lockout e audita; nenhum desafio criado', async () => {
    const t = montar();
    await expect(t.svc.iniciarDesafio('u1', 'errada')).rejects.toThrow(UnauthorizedException);
    expect(t.throttle.registrarFalha).toHaveBeenCalledWith('lgpd-export:u1');
    expect(t.audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'DATA_EXPORT_SELF_FAILED', metadata: expect.objectContaining({ etapa: 'senha' }) }));
    expect(t.desafiosDb.size).toBe(0);
  });

  it('conta SEM MFA: 2º fator por e-mail — código enviado, só o hash gravado, e-mail mascarado', async () => {
    const t = montar({ mfa: false });
    const r = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    expect(r.metodo).toBe(MetodoSegundoFator.EMAIL);
    expect(r.destino).toBe('ti*****@exemplo.com');
    expect(t.codigo()).toMatch(/^\d{6}$/);
    const d = t.desafiosDb.get(r.challengeId);
    expect(d.codigoHash).toMatch(/^[0-9a-f]{64}$/);
    expect(d.codigoHash).not.toContain(t.codigo());
  });

  it('conta COM MFA: 2º fator é TOTP, nenhum e-mail enviado', async () => {
    const t = montar({ mfa: true });
    const r = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    expect(r.metodo).toBe(MetodoSegundoFator.TOTP);
    expect(t.email.otpVerificacao).not.toHaveBeenCalled();
  });

  it('e-mail: código certo exporta; auditoria na transação tem protocolo, sha256 e linhas por tabela', async () => {
    const t = montar();
    const { challengeId } = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    const r = await t.svc.exportar('u1', challengeId, t.codigo(), '10.0.0.1', 'jest');
    expect(r.protocolo).toMatch(/^POR-\d{8}-ABCDEF12$/);
    expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(t.auditTx).toHaveLength(1);
    expect(t.auditTx[0]).toMatchObject({
      action: 'DATA_EXPORT_SELF', userId: 'u1', ip: '10.0.0.1',
      metadata: expect.objectContaining({ protocolo: r.protocolo, sha256: r.sha256, metodoSegundoFator: 'EMAIL', porTabela: { 'users.id': 2 } }),
    });
  });

  it('e-mail: código errado → 401 e incrementa tentativas; após o máximo, nem o código certo passa', async () => {
    const t = montar();
    const { challengeId } = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    const errado = t.codigo() === '000000' ? '111111' : '000000';
    for (let i = 0; i < MAX_TENTATIVAS_DESAFIO; i++) {
      await expect(t.svc.exportar('u1', challengeId, errado)).rejects.toThrow('Código inválido');
    }
    await expect(t.svc.exportar('u1', challengeId, t.codigo())).rejects.toThrow(/Desafio inválido/);
  });

  it('TOTP: código inválido → 401; válido → exporta', async () => {
    const t = montar({ mfa: true });
    const { challengeId } = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    await expect(t.svc.exportar('u1', challengeId, '999999')).rejects.toThrow('Código inválido');
    await expect(t.svc.exportar('u1', challengeId, '123456')).resolves.toMatchObject({ protocolo: expect.any(String) });
  });

  it('desafio de OUTRO usuário não serve (não vaza nem valida)', async () => {
    const t = montar();
    const { challengeId } = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    await expect(t.svc.exportar('u2', challengeId, t.codigo())).rejects.toThrow(/Desafio inválido/);
  });

  it('desafio expirado é recusado', async () => {
    const t = montar();
    const { challengeId } = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    t.desafiosDb.get(challengeId).expiraEm = new Date(Date.now() - 1000);
    await expect(t.svc.exportar('u1', challengeId, t.codigo())).rejects.toThrow(/Desafio inválido/);
  });

  it('replay: perdeu a corrida do consumo atômico → 401, nada exportado', async () => {
    const t = montar({ consumido: false });
    const { challengeId } = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    await expect(t.svc.exportar('u1', challengeId, t.codigo())).rejects.toThrow(/já utilizado/);
    expect(t.lgpd.montarPacotePortabilidade).not.toHaveBeenCalled();
  });

  it(`cota: ${COTA_EXPORTS_24H} exports em 24h → 429, nada montado`, async () => {
    const t = montar({ exportsNas24h: COTA_EXPORTS_24H });
    const { challengeId } = await t.svc.iniciarDesafio('u1', 'SenhaCerta!1');
    const err = await t.svc.exportar('u1', challengeId, t.codigo()).catch((e) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect(err.getStatus()).toBe(429);
    expect(t.lgpd.montarPacotePortabilidade).not.toHaveBeenCalled();
  });

  it('conta bloqueada pelo lockout não chega nem a verificar a senha', async () => {
    const t = montar();
    t.throttle.assertNaoBloqueado.mockRejectedValueOnce(new HttpException('bloqueado', 429));
    await expect(t.svc.iniciarDesafio('u1', 'SenhaCerta!1')).rejects.toThrow('bloqueado');
    expect(t.desafiosDb.size).toBe(0);
  });

  it('mascararEmail', () => {
    expect(mascararEmail('ab@x.com')).toBe('ab*@x.com');
    expect(mascararEmail('invalido')).toBe('***');
  });
});
