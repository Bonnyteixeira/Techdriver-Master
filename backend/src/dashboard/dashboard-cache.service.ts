import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

// ─── Cache do Dashboard Corporativo — Sprint Final de Hardening ──────────────
//
// Substitui o TtlCache em processo (single-instance) por um cache COMPARTILHADO
// via Redis, para o painel ser consistente entre réplicas atrás de um load
// balancer. Reaproveita a MESMA infra de Redis já usada por socket.io-adapter /
// BullMQ / health-check (REDIS_HOST/PORT/PASSWORD) — nenhuma infraestrutura nova.
//
// Garantias:
//  • Fallback seguro — Redis fora do ar NUNCA derruba o Dashboard: cai para um
//    cache local pequeno e, em último caso, executa a query direto.
//  • Anti-avalanche (stampede) — quando uma chave expira, apenas UMA computação
//    roda por instância; as demais requisições aguardam o mesmo Promise.
//  • Isolamento multi-tenant — a chave já vem montada pelo DashboardService com
//    o contexto (`executivo:<tenantId>:<isMaster>` etc.); aqui só prefixamos o
//    namespace `dash:`. Resposta de um tenant nunca serve outro.
//  • TTL curto (configurável) — nunca cache infinito.
//  • Observabilidade — hit/miss/error contados e logados de forma agregada.
//
// A invalidação por evento é opcional: o TTL de ~45s já limita a defasagem de
// qualquer indicador a menos de um minuto. `invalidateTenant()` existe para
// quem quiser zerar na hora (ex.: após um fechamento de corrida).

const REDIS_GET_TIMEOUT_MS = 200; // um GET no cache nunca pode segurar a request
const SLOW_COMPUTE_MS = 1500;     // acima disso, a agregação vira um alerta no log

interface CacheStats {
  hits: number;
  misses: number;
  errors: number;
  localFallbacks: number;
  singleFlightJoins: number;
}

@Injectable()
export class DashboardCacheService implements OnModuleDestroy {
  private readonly logger = new Logger('DashboardCache');
  private readonly ns = 'dash:';
  private redis: Redis | null = null;
  private redisHealthy = false;

  // Fallback local — só relevante quando o Redis está indisponível. Pequeno e
  // com limpeza preguiçosa; não é a camada primária.
  private readonly local = new Map<string, { value: unknown; expires: number }>();
  // Guarda anti-stampede: 1 computação por chave por vez (nesta instância).
  private readonly inflight = new Map<string, Promise<unknown>>();

  private stats: CacheStats = { hits: 0, misses: 0, errors: 0, localFallbacks: 0, singleFlightJoins: 0 };
  private lastStatsLog = Date.now();

  constructor() {
    // Escape hatch operacional / de teste: DASHBOARD_CACHE_DISABLE_REDIS=1 roda
    // só com o fallback local (útil pra ambientes sem Redis compartilhado ou
    // pra suíte de testes não abrir conexão).
    if (process.env.DASHBOARD_CACHE_DISABLE_REDIS === '1') {
      this.redis = null;
      return;
    }
    try {
      this.redis = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        // Mesmo padrão de falha-rápida usado em health.module / redis-io.adapter:
        // um Redis fora do ar não pode deixar UMA requisição HTTP pendurada.
        connectTimeout: 3000,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        retryStrategy: (times) => Math.min(times * 500, 5000),
        lazyConnect: false,
      });
      this.redis.on('ready', () => {
        if (!this.redisHealthy) this.logger.log('Redis conectado — cache do Dashboard compartilhado ativo.');
        this.redisHealthy = true;
      });
      this.redis.on('error', (err: Error) => {
        if (this.redisHealthy) {
          this.logger.warn(`Redis indisponível — cache do Dashboard em modo fallback local. Causa: ${err.message}`);
        }
        this.redisHealthy = false;
      });
      this.redis.on('end', () => { this.redisHealthy = false; });
    } catch (err) {
      this.logger.warn(`Não foi possível iniciar o cliente Redis do cache do Dashboard: ${(err as Error).message}. Seguindo só com fallback local.`);
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try { await this.redis?.quit(); } catch { /* já caiu */ }
  }

  /**
   * Executa `fn()` no máximo uma vez por chave enquanto o resultado estiver
   * fresco. Ordem de resolução: Redis → fallback local (se Redis fora) →
   * single-flight compute → grava nas duas camadas.
   */
  async wrap<T>(rawKey: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T> {
    const key = this.ns + rawKey;

    const fromRedis = await this.readRedis<T>(key);
    if (fromRedis !== undefined) { this.bump('hits'); return fromRedis; }

    // Redis fora do ar? aceita o valor local ainda-fresco pra não bater no banco
    // a cada request enquanto o Redis não volta.
    if (!this.redisHealthy) {
      const local = this.readLocal<T>(key);
      if (local !== undefined) { this.bump('localFallbacks'); return local; }
    }

    this.bump('misses');

    const running = this.inflight.get(key) as Promise<T> | undefined;
    if (running) { this.bump('singleFlightJoins'); return running; }

    const promise = (async () => {
      const started = Date.now();
      try {
        const value = await fn();
        const elapsed = Date.now() - started;
        if (elapsed > SLOW_COMPUTE_MS) {
          this.logger.warn(`agregação lenta: ${rawKey} levou ${elapsed}ms (limiar ${SLOW_COMPUTE_MS}ms)`);
        }
        this.writeLocal(key, value, ttlSeconds);
        await this.writeRedis(key, value, ttlSeconds);
        return value;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, promise);
    return promise;
  }

  /** Zera as entradas de cache de um tenant (best-effort). `undefined` = visão Matriz/global. */
  async invalidateTenant(tenantId?: string): Promise<void> {
    const marker = tenantId ?? '~';
    for (const k of this.local.keys()) if (k.includes(`:${marker}:`) || k.endsWith(`:${marker}`)) this.local.delete(k);
    if (!this.redis || !this.redisHealthy) return;
    try {
      const stream = this.redis.scanStream({ match: `${this.ns}*`, count: 200 });
      const toDelete: string[] = [];
      for await (const batch of stream as AsyncIterable<string[]>) {
        for (const k of batch) if (k.includes(`:${marker}:`) || k.endsWith(`:${marker}`)) toDelete.push(k);
      }
      if (toDelete.length) await this.redis.del(...toDelete);
    } catch (err) {
      this.logger.warn(`Falha ao invalidar cache do tenant ${marker}: ${(err as Error).message}`);
    }
  }

  status(): { redis: 'up' | 'down'; localEntries: number; inflight: number; stats: CacheStats } {
    return {
      redis: this.redisHealthy ? 'up' : 'down',
      localEntries: this.local.size,
      inflight: this.inflight.size,
      stats: { ...this.stats },
    };
  }

  // ─── internos ──────────────────────────────────────────────────────────────

  private async readRedis<T>(key: string): Promise<T | undefined> {
    if (!this.redis || !this.redisHealthy) return undefined;
    try {
      const raw = await this.withTimeout(this.redis.get(key), REDIS_GET_TIMEOUT_MS);
      if (raw == null) return undefined;
      return JSON.parse(raw) as T;
    } catch (err) {
      this.bump('errors');
      // não spamma o log: só a transição saudável→degradado já foi logada no 'error'
      if (this.redisHealthy) this.logger.warn(`GET no cache do Dashboard falhou (${(err as Error).message}) — seguindo sem cache.`);
      return undefined;
    }
  }

  private async writeRedis(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.redis || !this.redisHealthy) return;
    try {
      await this.withTimeout(this.redis.set(key, JSON.stringify(value), 'EX', Math.max(1, Math.round(ttlSeconds))), REDIS_GET_TIMEOUT_MS);
    } catch {
      this.bump('errors');
      // gravar no cache é best-effort; a resposta já foi computada
    }
  }

  private readLocal<T>(key: string): T | undefined {
    const hit = this.local.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    if (hit) this.local.delete(key);
    return undefined;
  }

  private writeLocal(key: string, value: unknown, ttlSeconds: number): void {
    this.local.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
    if (this.local.size > 500) {
      const now = Date.now();
      for (const [k, v] of this.local) if (v.expires <= now) this.local.delete(k);
    }
  }

  private withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
    return Promise.race([
      p,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timeout ${ms}ms`)), ms).unref()),
    ]);
  }

  private bump(k: keyof CacheStats): void {
    this.stats[k]++;
    // log agregado a cada 5 min — evita 1 linha por request, mantém visibilidade
    if (Date.now() - this.lastStatsLog > 5 * 60_000) {
      const s = this.stats;
      const total = s.hits + s.misses || 1;
      this.logger.log(
        `stats(5min): hitRate=${((s.hits / total) * 100).toFixed(1)}% hits=${s.hits} misses=${s.misses} ` +
        `errors=${s.errors} localFallbacks=${s.localFallbacks} stampedeJoins=${s.singleFlightJoins} redis=${this.redisHealthy ? 'up' : 'down'}`,
      );
      this.stats = { hits: 0, misses: 0, errors: 0, localFallbacks: 0, singleFlightJoins: 0 };
      this.lastStatsLog = Date.now();
    }
  }
}
