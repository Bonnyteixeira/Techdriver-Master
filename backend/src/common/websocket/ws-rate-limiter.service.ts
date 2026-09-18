import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

// Certificação de produção (Gestão Operacional — 3ª passada, achado
// explicitamente cobrado pelo prompt de hardening: "NÃO IMPLEMENTADO — rate
// limiting específico de eventos WebSocket" da passada anterior). Mesmo
// padrão já estabelecido em LoginThrottleService — Redis como fonte
// coordenada entre réplicas (INCR é atômico, ao contrário do read-then-write
// do lockout de login — aqui a exatidão sob concorrência importa mais,
// porque é a única defesa contra flood), com fallback em memória local se o
// Redis cair (nunca derruba o evento por causa da própria infra de rate
// limit estar fora — mesma filosofia fail-open documentada em
// ClamAV/Sentry/alertas neste projeto). NUNCA usar só memória local como
// mecanismo primário: um atacante com múltiplos sockets (ou o backend
// rodando em múltiplas réplicas) bypassaria um limiter por-processo.
@Injectable()
export class WsRateLimiterService implements OnModuleDestroy {
  private readonly logger = new Logger('WsRateLimiter');
  private redis: Redis | null = null;
  private readonly local = new Map<string, { count: number; resetAt: number }>();
  private readonly desligado = process.env.WS_RATE_LIMIT_DISABLE === '1';

  constructor() {
    if (this.desligado || process.env.NODE_ENV === 'test') return;
    try {
      this.redis = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        connectTimeout: 3000,
        commandTimeout: 800, // GATE 6 (F-09): Redis congelado nunca pendura o evento
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: false,
        retryStrategy: (times) => Math.min(times * 500, 5000),
      });
      this.redis.on('error', (err: Error) => {
        this.logger.warn(`Redis indisponível — rate limit de WebSocket em fallback local. Causa: ${err.message}`);
      });
    } catch (err) {
      this.logger.warn(`Não foi possível iniciar o Redis do rate limiter de WebSocket: ${(err as Error).message}. Fallback local.`);
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try { await this.redis?.quit(); } catch { /* já caiu */ }
  }

  /**
   * Janela fixa. `key` já deve identificar unicamente o par (identidade,
   * evento) — ex.: `ws:driver-1:driver.location.update`. Devolve true se a
   * chamada é PERMITIDA, false se o limite da janela já foi atingido.
   */
  async permitir(key: string, limite: number, janelaSegundos: number): Promise<boolean> {
    if (this.desligado) return true;
    const fullKey = `wsrl:${key}`;
    if (this.redis) {
      try {
        // INCR é atômico no Redis — múltiplas réplicas do backend, ou
        // múltiplos sockets do mesmo usuário, nunca perdem incremento entre
        // si (diferente de um contador em memória por processo).
        // GATE 6 (F-09): Promise.race como teto absoluto — Redis congelado
        // cai no fallback local em vez de pendurar o handler do socket.
        const race = <T>(p: Promise<T>) => Promise.race([
          p, new Promise<T>((_, r) => setTimeout(() => r(new Error('redis timeout')), 900)),
        ]);
        const count = await race(this.redis.incr(fullKey));
        if (count === 1) await race(this.redis.expire(fullKey, janelaSegundos));
        return count <= limite;
      } catch {
        // cai no fallback local abaixo — nunca bloqueia o evento por causa
        // do Redis estar fora.
      }
    }
    const now = Date.now();
    const entry = this.local.get(fullKey);
    if (!entry || entry.resetAt <= now) {
      this.local.set(fullKey, { count: 1, resetAt: now + janelaSegundos * 1000 });
      return true;
    }
    entry.count += 1;
    return entry.count <= limite;
  }
}
