import { PerUserThrottlerGuard } from './per-user-throttler.guard';

// Achado real (P2 — certificação nacional): pendência CGNAT — acessa o
// método protegido via cast pra testar isoladamente, sem subir o módulo
// inteiro do Throttler (que exige storage/options completos).
function getTracker(guard: PerUserThrottlerGuard, req: Record<string, any>): Promise<string> {
  return (guard as any).getTracker(req);
}

describe('PerUserThrottlerGuard (achado real — CGNAT throttla usuários não-relacionados)', () => {
  const guard = Object.create(PerUserThrottlerGuard.prototype) as PerUserThrottlerGuard;

  function makeToken(payload: Record<string, unknown>): string {
    const b64 = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64').replace(/=+$/, '');
    return `${b64({ alg: 'HS256' })}.${b64(payload)}.fakesignature`;
  }

  it('rastreia por usuário (JWT sub) quando o Authorization header tem um Bearer token válido', async () => {
    const token = makeToken({ sub: 'user-123', role: 'TENANT_ADMIN' });
    const tracker = await getTracker(guard, { headers: { authorization: `Bearer ${token}` }, ip: '203.0.113.5' });
    expect(tracker).toBe('user:user-123');
  });

  it('cai para IP quando não há Authorization header (rota pública/login)', async () => {
    const tracker = await getTracker(guard, { headers: {}, ip: '203.0.113.5' });
    expect(tracker).toBe('ip:203.0.113.5');
  });

  it('cai para IP quando o token é ilegível/malformado (nunca derruba a requisição)', async () => {
    const tracker = await getTracker(guard, { headers: { authorization: 'Bearer lixo.nao.jwt' }, ip: '203.0.113.5' });
    expect(tracker).toBe('ip:203.0.113.5');
  });

  it('dois usuários diferentes atrás do mesmo IP (CGNAT) recebem chaves de rate-limit distintas', async () => {
    const tokenA = makeToken({ sub: 'user-A' });
    const tokenB = makeToken({ sub: 'user-B' });
    const trackerA = await getTracker(guard, { headers: { authorization: `Bearer ${tokenA}` }, ip: '203.0.113.5' });
    const trackerB = await getTracker(guard, { headers: { authorization: `Bearer ${tokenB}` }, ip: '203.0.113.5' });
    expect(trackerA).not.toBe(trackerB);
  });

  it('usa o primeiro IP de req.ips quando disponível (atrás de proxy)', async () => {
    const tracker = await getTracker(guard, { headers: {}, ip: '10.0.0.1', ips: ['198.51.100.9', '10.0.0.1'] });
    expect(tracker).toBe('ip:198.51.100.9');
  });
});
