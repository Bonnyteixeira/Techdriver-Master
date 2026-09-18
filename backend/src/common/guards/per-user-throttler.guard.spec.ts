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

  // Certificação de produção (Financeiro — Go-Live Gate, achado crítico
  // confirmado ao vivo com k6): a versão anterior usava `req.ips[0]` — o
  // PRIMEIRO endereço da cadeia X-Forwarded-For, que é a parte que o
  // PRÓPRIO CLIENTE escreve. Um proxy confiável só ANEXA seu IP observado ao
  // final da cadeia, nunca valida o que já estava lá — um atacante sem JWT
  // (login, webhook — os dois alvos mais sensíveis a rate limit) girava um
  // X-Forwarded-For fake a cada requisição e nunca era throttlado. Provado ao
  // vivo: 1610 requisições reais via k6 com header rotativo, 0 bloqueadas,
  // contra um grupo de controle sem o header (82% bloqueadas no mesmo
  // período). `req.ip` do Express já resolve corretamente o limite de
  // confiança configurado em `trust proxy` (main.ts) — é o endereço que o
  // proxy confiável de fato observou, não forjável pelo cliente.
  it('usa req.ip (resolvido pelo limite de confiança do Express), NUNCA req.ips[0] — que o próprio cliente escreve (achado crítico corrigido)', async () => {
    // `req.ip` é o que o Express calcula respeitando `trust proxy`; `req.ips`
    // é a lista bruta da cadeia X-Forwarded-For, cujo [0] é sempre a ponta
    // mais distante (a que o cliente escreveu por conta própria).
    const tracker = await getTracker(guard, {
      headers: {},
      ip: '198.51.100.9', // o que o Express resolveu como IP real do cliente
      ips: ['10.0.0.66', '198.51.100.9'], // [0] = forjado pelo atacante; [1] = o real
    });
    expect(tracker).toBe('ip:198.51.100.9');
    expect(tracker).not.toBe('ip:10.0.0.66');
  });

  it('cada valor forjado de X-Forwarded-For (simulado por req.ips[0] variando) não muda a chave de rate-limit — só req.ip importa', async () => {
    const base = { headers: {}, ip: '198.51.100.9' };
    const t1 = await getTracker(guard, { ...base, ips: ['1.1.1.1', '198.51.100.9'] });
    const t2 = await getTracker(guard, { ...base, ips: ['2.2.2.2', '198.51.100.9'] });
    const t3 = await getTracker(guard, { ...base, ips: ['3.3.3.3', '198.51.100.9'] });
    expect(t1).toBe(t2);
    expect(t2).toBe(t3);
    expect(t1).toBe('ip:198.51.100.9');
  });
});
