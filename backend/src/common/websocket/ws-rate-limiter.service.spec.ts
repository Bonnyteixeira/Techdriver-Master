import { WsRateLimiterService } from './ws-rate-limiter.service';

// Certificação de produção (Gestão Operacional — 3ª passada, achado
// explicitamente cobrado: "implemente rate limiting por evento de
// WebSocket"). NODE_ENV=test (setado pelo próprio Jest) → o serviço nem cria
// cliente Redis, usa o fallback em memória — mesmo padrão de
// LoginThrottleService.spec.ts.
describe('WsRateLimiterService (achado cobrado — implementado nesta passada)', () => {
  let svc: WsRateLimiterService;
  const original = process.env.WS_RATE_LIMIT_DISABLE;

  beforeEach(() => {
    delete process.env.WS_RATE_LIMIT_DISABLE;
    svc = new WsRateLimiterService();
  });

  afterEach(async () => {
    if (original === undefined) delete process.env.WS_RATE_LIMIT_DISABLE;
    else process.env.WS_RATE_LIMIT_DISABLE = original;
    await svc.onModuleDestroy();
  });

  it('permite requisições dentro do limite', async () => {
    for (let i = 0; i < 5; i++) {
      await expect(svc.permitir('user-1:ride.request', 5, 60)).resolves.toBe(true);
    }
  });

  it('bloqueia a partir da requisição que excede o limite', async () => {
    for (let i = 0; i < 5; i++) await svc.permitir('user-1:ride.request', 5, 60);
    await expect(svc.permitir('user-1:ride.request', 5, 60)).resolves.toBe(false);
  });

  it('cada (usuário, evento) tem seu próprio orçamento — um não consome o do outro', async () => {
    for (let i = 0; i < 5; i++) await svc.permitir('user-1:ride.request', 5, 60);
    await expect(svc.permitir('user-1:ride.request', 5, 60)).resolves.toBe(false); // user-1 esgotado
    await expect(svc.permitir('user-2:ride.request', 5, 60)).resolves.toBe(true); // user-2 intacto
    await expect(svc.permitir('user-1:chat.send', 5, 60)).resolves.toBe(true); // outro evento, mesmo usuário, intacto
  });

  it('múltiplos "sockets" do mesmo usuário compartilham o mesmo orçamento (chave por userId, não por socket)', async () => {
    // Simula 2 sockets do mesmo usuário chamando com a MESMA chave (userId:evento) —
    // é responsabilidade do chamador (gateway) montar a chave por userId, nunca por
    // socket.id, exatamente pra impedir bypass abrindo múltiplas conexões.
    for (let i = 0; i < 5; i++) await svc.permitir('user-1:driver.location.update', 5, 60);
    await expect(svc.permitir('user-1:driver.location.update', 5, 60)).resolves.toBe(false);
  });

  it('WS_RATE_LIMIT_DISABLE=1 desliga tudo (sempre permite)', async () => {
    process.env.WS_RATE_LIMIT_DISABLE = '1';
    const off = new WsRateLimiterService();
    for (let i = 0; i < 50; i++) {
      expect(await off.permitir('user-x:qualquer', 1, 60)).toBe(true);
    }
    await off.onModuleDestroy();
  });
});
