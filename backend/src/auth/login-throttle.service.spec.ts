import { HttpException } from '@nestjs/common';
import { LoginThrottleService } from './login-throttle.service';

// TD-M06: lockout progressivo de conta. Sem Redis (LOGIN_THROTTLE_DISABLE não
// setado, mas ioredis não conecta em teste → cai no fallback em memória).
describe('LoginThrottleService (TD-M06)', () => {
  let svc: LoginThrottleService;
  const original = process.env.LOGIN_THROTTLE_DISABLE;

  beforeEach(() => {
    delete process.env.LOGIN_THROTTLE_DISABLE;
    // NODE_ENV=test → o serviço nem cria cliente Redis, usa fallback em memória.
    svc = new LoginThrottleService();
  });

  afterEach(async () => {
    if (original === undefined) delete process.env.LOGIN_THROTTLE_DISABLE;
    else process.env.LOGIN_THROTTLE_DISABLE = original;
    await svc.onModuleDestroy();
  });

  it('não bloqueia antes de 5 falhas', async () => {
    for (let i = 0; i < 4; i++) {
      const lock = await svc.registrarFalha('a@b.com');
      expect(lock).toBe(0);
    }
    await expect(svc.assertNaoBloqueado('a@b.com')).resolves.toBeUndefined();
  });

  it('bloqueia por ~15 min na 5ª falha', async () => {
    let lock = 0;
    for (let i = 0; i < 5; i++) lock = await svc.registrarFalha('a@b.com');
    expect(lock).toBe(15 * 60 * 1000);
    await expect(svc.assertNaoBloqueado('a@b.com')).rejects.toThrow(HttpException);
  });

  it('bloqueio progressivo: 10ª falha → 1h, 15ª → 24h', async () => {
    let lock = 0;
    for (let i = 0; i < 10; i++) lock = await svc.registrarFalha('c@d.com');
    expect(lock).toBe(60 * 60 * 1000);
    for (let i = 0; i < 5; i++) lock = await svc.registrarFalha('c@d.com');
    expect(lock).toBe(24 * 60 * 60 * 1000);
  });

  it('login bem-sucedido zera o contador', async () => {
    for (let i = 0; i < 5; i++) await svc.registrarFalha('e@f.com');
    await expect(svc.assertNaoBloqueado('e@f.com')).rejects.toThrow(HttpException);
    await svc.registrarSucesso('e@f.com');
    await expect(svc.assertNaoBloqueado('e@f.com')).resolves.toBeUndefined();
  });

  it('e-mail é normalizado (case/trim) na chave', async () => {
    for (let i = 0; i < 5; i++) await svc.registrarFalha('  User@Example.com ');
    await expect(svc.assertNaoBloqueado('user@example.com')).rejects.toThrow(HttpException);
  });

  it('LOGIN_THROTTLE_DISABLE=1 desliga tudo', async () => {
    process.env.LOGIN_THROTTLE_DISABLE = '1';
    const off = new LoginThrottleService();
    for (let i = 0; i < 20; i++) expect(await off.registrarFalha('x@y.com')).toBe(0);
    await expect(off.assertNaoBloqueado('x@y.com')).resolves.toBeUndefined();
    await off.onModuleDestroy();
  });
});
