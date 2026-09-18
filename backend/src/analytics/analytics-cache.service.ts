import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

// Gate 12.1 (FASE 5) — cache enterprise dos dashboards de Analytics.
// Mesma arquitetura do DashboardCacheService (Redis compartilhado + fallback
// local + single-flight anti-stampede + fail-safe), adaptada:
//
//  • Isolamento por chave: an:v{ver}:{scope}:{método}:{período}
//    - `scope` = `t:<tenantId>` (franquia OU Matriz inspecionando 1 franquia)
//                | `rede` (Matriz sem filtro).
//    - o scope é resolvido SERVER-SIDE (AnalyticsController.scope) a partir do
//      JWT — uma franquia jamais consegue montar a chave de outra. Logo o
//      isolamento multi-tenant do cache é correto por construção; nada de
//      "confiar no cliente".
//  • Invalidação: bumpVersion() (chamado pelo job de live-snapshot a cada 30s)
//    incrementa `an:ver` no Redis → toda chave antiga fica órfã e expira.
//  • TTL de 25s: teto de defasagem mesmo se a versão não bumpar (Redis fora).
//  • Nunca cache infinito, nunca cross-tenant, nunca serve stale > TTL.

const REDIS_OP_TIMEOUT_MS = 200;
// 45s: o live_snapshot já é ~30s stale; 45s de cache dá ~75s de defasagem
// máxima nos números de "hoje" — imperceptível num dashboard, e mantém a
// taxa de acerto alta o suficiente para o SLA sob concorrência. O `ver` só
// bumpa no cron diário / backfill (dados históricos), nunca a cada 30s.
const DEFAULT_TTL_S = 45;
const VER_MEMO_MS = 3000; // relê an:ver do Redis no máx. a cada 3s

interface Stats { hits: number; misses: number; errors: number; localFallbacks: number; stampedeJoins: number; }

@Injectable()
export class AnalyticsCacheService implements OnModuleDestroy {
  private readonly logger = new Logger('AnalyticsCache');
  private readonly ns = 'an:';
  private redis: Redis | null = null;
  private redisHealthy = false;

  private readonly local = new Map<string, { value: unknown; expires: number }>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private localVersion = 0;
  private verMemo = { v: '0', at: 0 };

  private stats: Stats = { hits: 0, misses: 0, errors: 0, localFallbacks: 0, stampedeJoins: 0 };
  private lastStatsLog = Date.now();

  constructor() {
    if (process.env.ANALYTICS_CACHE_DISABLE_REDIS === '1' || process.env.DASHBOARD_CACHE_DISABLE_REDIS === '1') {
      this.redis = null;
      return;
    }
    try {
      this.redis = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        connectTimeout: 3000,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        retryStrategy: (times) => Math.min(times * 500, 5000),
      });
      this.redis.on('ready', () => {
        if (!this.redisHealthy) this.logger.log('Redis conectado — cache de Analytics compartilhado ativo.');
        this.redisHealthy = true;
      });
      this.redis.on('error', (err: Error) => {
        if (this.redisHealthy) this.logger.warn(`Redis indisponível — cache de Analytics em fallback local. Causa: ${err.message}`);
        this.redisHealthy = false;
      });
      this.redis.on('end', () => { this.redisHealthy = false; });
    } catch (err) {
      this.logger.warn(`Cliente Redis do cache de Analytics não iniciou: ${(err as Error).message}. Seguindo só com fallback local.`);
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try { await this.redis?.quit(); } catch { /* já caiu */ }
  }

  /** Chave montada com escopo já resolvido pelo controller. */
  buildKey(parts: { tenantId?: string; isMaster: boolean; method: string; periodo?: string }): string {
    const scope = parts.tenantId ? `t:${parts.tenantId}` : (parts.isMaster ? 'rede' : 'nil');
    return `${scope}:${parts.method}:${parts.periodo ?? 'all'}`;
  }

  bumpVersion(): void {
    this.localVersion++;
    this.verMemo.at = 0;
    if (this.redis && this.redisHealthy) {
      this.withTimeout(this.redis.incr(`${this.ns}ver`), REDIS_OP_TIMEOUT_MS).catch(() => undefined);
    }
    // limpa o fallback local na hora (a versão mudou → tudo velho)
    this.local.clear();
  }

  private async version(): Promise<string> {
    if (Date.now() - this.verMemo.at < VER_MEMO_MS) return this.verMemo.v;
    let v = String(this.localVersion);
    if (this.redis && this.redisHealthy) {
      try {
        const r = await this.withTimeout(this.redis.get(`${this.ns}ver`), REDIS_OP_TIMEOUT_MS);
        if (r != null) v = r;
      } catch { /* usa a local */ }
    }
    this.verMemo = { v, at: Date.now() };
    return v;
  }

  async wrap<T>(rawKey: string, fn: () => Promise<T>, ttlSeconds = DEFAULT_TTL_S): Promise<T> {
    const key = `${this.ns}v${await this.version()}:${rawKey}`;

    const cached = await this.readRedis<T>(key);
    if (cached !== undefined) { this.bump('hits'); return cached; }
    if (!this.redisHealthy) {
      const l = this.readLocal<T>(key);
      if (l !== undefined) { this.bump('localFallbacks'); return l; }
    }
    this.bump('misses');

    const running = this.inflight.get(key) as Promise<T> | undefined;
    if (running) { this.bump('stampedeJoins'); return running; }

    const p = (async () => {
      try {
        const value = await fn();
        this.writeLocal(key, value, ttlSeconds);
        await this.writeRedis(key, value, ttlSeconds);
        return value;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, p);
    return p;
  }

  status() {
    return { redis: this.redisHealthy ? 'up' : 'down', localEntries: this.local.size, inflight: this.inflight.size, stats: { ...this.stats } };
  }

  // ── internos ──────────────────────────────────────────────────────────
  private async readRedis<T>(key: string): Promise<T | undefined> {
    if (!this.redis || !this.redisHealthy) return undefined;
    try {
      const raw = await this.withTimeout(this.redis.get(key), REDIS_OP_TIMEOUT_MS);
      if (raw == null) return undefined;
      return JSON.parse(raw) as T;
    } catch (err) {
      this.bump('errors');
      if (this.redisHealthy) this.logger.warn(`GET no cache de Analytics falhou (${(err as Error).message}) — seguindo sem cache.`);
      return undefined;
    }
  }
  private async writeRedis(key: string, value: unknown, ttl: number): Promise<void> {
    if (!this.redis || !this.redisHealthy) return;
    try {
      await this.withTimeout(this.redis.set(key, JSON.stringify(value), 'EX', Math.max(1, Math.round(ttl))), REDIS_OP_TIMEOUT_MS);
    } catch { this.bump('errors'); }
  }
  private readLocal<T>(key: string): T | undefined {
    const hit = this.local.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    if (hit) this.local.delete(key);
    return undefined;
  }
  private writeLocal(key: string, value: unknown, ttl: number): void {
    this.local.set(key, { value, expires: Date.now() + ttl * 1000 });
    if (this.local.size > 800) {
      const now = Date.now();
      for (const [k, v] of this.local) if (v.expires <= now) this.local.delete(k);
    }
  }
  private withTimeout<T>(pr: Promise<T>, ms: number): Promise<T> {
    return Promise.race([pr, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`timeout ${ms}ms`)), ms).unref())]);
  }
  private bump(k: keyof Stats): void {
    this.stats[k]++;
    if (Date.now() - this.lastStatsLog > 5 * 60_000) {
      const s = this.stats; const total = s.hits + s.misses || 1;
      this.logger.log(`stats(5min): hitRate=${((s.hits / total) * 100).toFixed(1)}% hits=${s.hits} misses=${s.misses} errors=${s.errors} fallbacks=${s.localFallbacks} joins=${s.stampedeJoins} redis=${this.redisHealthy ? 'up' : 'down'}`);
      this.stats = { hits: 0, misses: 0, errors: 0, localFallbacks: 0, stampedeJoins: 0 };
      this.lastStatsLog = Date.now();
    }
  }
}
