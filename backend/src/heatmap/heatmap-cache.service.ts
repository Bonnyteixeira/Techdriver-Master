import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

// Gate Mapa de Calor Enterprise — cache corporativo do endpoint do mapa.
// Mesma arquitetura de AnalyticsCacheService (Redis compartilhado + fallback
// local + single-flight anti-stampede + fail-safe):
//
//  • Isolamento por chave: hm:v{ver}:{scope}:{modo}:{layers}:{periodo}
//    - `scope` = `t:<tenantId>` (franquia OU Matriz filtrando 1 franquia)
//               | `rede` (Matriz sem filtro) | `cmp:<hash>` (comparativo).
//    - o scope é resolvido SERVER-SIDE a partir do JWT (HeatmapService) — uma
//      franquia jamais monta a chave de outra. Isolamento correto por
//      construção.
//  • Invalidação: bumpVersion() (cron diário / backfill) incrementa hm:ver →
//    toda chave antiga fica órfã e expira.
//  • TTL configurável via HEATMAP_CACHE_TTL_S (default 60s) — teto de
//    defasagem mesmo com a versão parada (Redis fora). Nunca cache infinito,
//    nunca cross-tenant, nunca serve stale > TTL.

const REDIS_OP_TIMEOUT_MS = 200;
const DEFAULT_TTL_S = Number(process.env.HEATMAP_CACHE_TTL_S || 60);
const VER_MEMO_MS = 3000;

interface Stats { hits: number; misses: number; errors: number; localFallbacks: number; stampedeJoins: number; }

@Injectable()
export class HeatmapCacheService implements OnModuleDestroy {
  private readonly logger = new Logger('HeatmapCache');
  private readonly ns = 'hm:';
  private redis: Redis | null = null;
  private redisHealthy = false;

  private readonly local = new Map<string, { value: unknown; expires: number }>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private localVersion = 0;
  private verMemo = { v: '0', at: 0 };

  private stats: Stats = { hits: 0, misses: 0, errors: 0, localFallbacks: 0, stampedeJoins: 0 };
  private lastStatsLog = Date.now();

  constructor() {
    if (process.env.HEATMAP_CACHE_DISABLE_REDIS === '1') { this.redis = null; return; }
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
        if (!this.redisHealthy) this.logger.log('Redis conectado — cache do Mapa de Calor compartilhado ativo.');
        this.redisHealthy = true;
      });
      this.redis.on('error', (err: Error) => {
        if (this.redisHealthy) this.logger.warn(`Redis indisponível — cache do Mapa de Calor em fallback local. Causa: ${err.message}`);
        this.redisHealthy = false;
      });
      this.redis.on('end', () => { this.redisHealthy = false; });
    } catch (err) {
      this.logger.warn(`Cliente Redis do cache do Mapa de Calor não iniciou: ${(err as Error).message}. Seguindo só com fallback local.`);
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    try { await this.redis?.quit(); } catch { /* já caiu */ }
  }

  bumpVersion(): void {
    this.localVersion++;
    this.verMemo.at = 0;
    if (this.redis && this.redisHealthy) {
      this.withTimeout(this.redis.incr(`${this.ns}ver`), REDIS_OP_TIMEOUT_MS).catch(() => undefined);
    }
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

  async wrap<T>(rawKey: string, fn: () => Promise<T>, ttlSeconds = DEFAULT_TTL_S): Promise<{ value: T; hit: boolean }> {
    const key = `${this.ns}v${await this.version()}:${rawKey}`;

    const cached = await this.readRedis<T>(key);
    if (cached !== undefined) { this.bump('hits'); return { value: cached, hit: true }; }
    if (!this.redisHealthy) {
      const l = this.readLocal<T>(key);
      if (l !== undefined) { this.bump('localFallbacks'); return { value: l, hit: true }; }
    }
    this.bump('misses');

    const running = this.inflight.get(key) as Promise<T> | undefined;
    if (running) { this.bump('stampedeJoins'); return { value: await running, hit: true }; }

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
    return { value: await p, hit: false };
  }

  status() {
    const s = this.stats; const total = s.hits + s.misses || 1;
    return {
      redis: this.redisHealthy ? 'up' : 'down',
      ttlSeconds: DEFAULT_TTL_S,
      localEntries: this.local.size,
      inflight: this.inflight.size,
      hitRate: +((s.hits / total) * 100).toFixed(1),
      stats: { ...this.stats },
    };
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
      if (this.redisHealthy) this.logger.warn(`GET no cache do Mapa de Calor falhou (${(err as Error).message}) — seguindo sem cache.`);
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
      this.logger.log(`stats(5min): hitRate=${((s.hits / total) * 100).toFixed(1)}% hits=${s.hits} misses=${s.misses} errors=${s.errors} redis=${this.redisHealthy ? 'up' : 'down'}`);
      this.stats = { hits: 0, misses: 0, errors: 0, localFallbacks: 0, stampedeJoins: 0 };
      this.lastStatsLog = Date.now();
    }
  }
}
