import { DashboardCacheService } from './dashboard-cache.service';

// Sprint Final de Hardening — cache do Dashboard.
// Cobre as garantias de resiliência: Redis fora do ar não derruba nada,
// proteção anti-avalanche (stampede), TTL, invalidação e isolamento de chave.

describe('DashboardCacheService', () => {
  let cache: DashboardCacheService;

  const forceRedisDown = () => {
    const anyc = cache as any;
    try { anyc.redis?.disconnect(); } catch { /* noop */ }
    anyc.redis = null;
    anyc.redisHealthy = false;
  };

  beforeAll(() => { process.env.DASHBOARD_CACHE_DISABLE_REDIS = '1'; });
  afterAll(() => { delete process.env.DASHBOARD_CACHE_DISABLE_REDIS; });

  beforeEach(() => {
    cache = new DashboardCacheService();
    forceRedisDown(); // estado determinístico: sem Redis
  });

  afterEach(async () => {
    await cache.onModuleDestroy();
  });

  describe('fallback seguro — Redis indisponível', () => {
    it('computa via fn e serve do cache local nas chamadas seguintes (dentro do TTL)', async () => {
      const fn = jest.fn().mockResolvedValue({ receita: 100 });
      const a = await cache.wrap('executivo:t1:false', 60, fn);
      const b = await cache.wrap('executivo:t1:false', 60, fn);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(b).toEqual(a);
      expect(cache.status().redis).toBe('down');
    });

    it('um erro do Redis nunca vaza — só o erro de fn propaga', async () => {
      const fn = jest.fn().mockRejectedValue(new Error('falha real da query'));
      await expect(cache.wrap('x:t1:false', 60, fn)).rejects.toThrow('falha real da query');
    });

    it('TTL: após expirar, recomputa', async () => {
      const fn = jest.fn().mockResolvedValueOnce('v1').mockResolvedValueOnce('v2');
      expect(await cache.wrap('k:t1:false', 0.05, fn)).toBe('v1'); // 50ms
      await new Promise((r) => setTimeout(r, 80));
      expect(await cache.wrap('k:t1:false', 0.05, fn)).toBe('v2');
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });

  describe('proteção anti-avalanche (stampede)', () => {
    it('N requisições concorrentes para a mesma chave expirada = 1 execução de fn', async () => {
      let running = 0;
      let maxConcurrent = 0;
      const fn = jest.fn(async () => {
        running++; maxConcurrent = Math.max(maxConcurrent, running);
        await new Promise((r) => setTimeout(r, 30));
        running--;
        return 'ok';
      });
      const results = await Promise.all(Array.from({ length: 12 }, () => cache.wrap('hot:t1:false', 60, fn)));
      expect(fn).toHaveBeenCalledTimes(1);
      expect(maxConcurrent).toBe(1);
      expect(results.every((r) => r === 'ok')).toBe(true);
      expect(cache.status().stats.singleFlightJoins).toBe(11);
    });

    it('chaves diferentes rodam em paralelo (não serializa entre tenants)', async () => {
      const fn = jest.fn(async (v: string) => { await new Promise((r) => setTimeout(r, 20)); return v; });
      const [a, b] = await Promise.all([
        cache.wrap('executivo:tenantA:false', 60, () => fn('A')),
        cache.wrap('executivo:tenantB:false', 60, () => fn('B')),
      ]);
      expect(a).toBe('A');
      expect(b).toBe('B');
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });

  describe('isolamento multi-tenant da chave', () => {
    it('tenant A e tenant B nunca compartilham entrada de cache', async () => {
      await cache.wrap('resumo:tenantA:false', 60, async () => ({ v: 'A' }));
      const b = await cache.wrap('resumo:tenantB:false', 60, async () => ({ v: 'B' }));
      expect(b).toEqual({ v: 'B' });
    });

    it('visão Matriz (~) e visão de franquia são chaves distintas', async () => {
      const matriz = await cache.wrap('executivo:~:true', 60, async () => 'REDE');
      const franquia = await cache.wrap('executivo:tenantA:false', 60, async () => 'FRANQUIA');
      expect(matriz).toBe('REDE');
      expect(franquia).toBe('FRANQUIA');
    });

    it('invalidateTenant(A) não afeta o cache de B nem o da Matriz', async () => {
      const fnA = jest.fn().mockResolvedValueOnce('A1').mockResolvedValueOnce('A2');
      const fnB = jest.fn().mockResolvedValue('B1');
      const fnM = jest.fn().mockResolvedValue('M1');
      await cache.wrap('executivo:tenantA:false', 60, fnA);
      await cache.wrap('executivo:tenantB:false', 60, fnB);
      await cache.wrap('executivo:~:true', 60, fnM);

      await cache.invalidateTenant('tenantA');

      expect(await cache.wrap('executivo:tenantA:false', 60, fnA)).toBe('A2'); // recomputou
      expect(await cache.wrap('executivo:tenantB:false', 60, fnB)).toBe('B1'); // manteve
      expect(await cache.wrap('executivo:~:true', 60, fnM)).toBe('M1');        // manteve
      expect(fnB).toHaveBeenCalledTimes(1);
      expect(fnM).toHaveBeenCalledTimes(1);
    });
  });

  describe('caminho Redis (cliente falso injetado)', () => {
    it('HIT no Redis não chama fn; MISS grava com EX', async () => {
      const kv = new Map<string, string>();
      const fakeRedis: any = {
        get: jest.fn(async (k: string) => kv.get(k) ?? null),
        set: jest.fn(async (k: string, v: string) => { kv.set(k, v); return 'OK'; }),
        del: jest.fn(), scanStream: jest.fn(), quit: jest.fn(), disconnect: jest.fn(),
      };
      (cache as any).redis = fakeRedis;
      (cache as any).redisHealthy = true;

      const fn = jest.fn().mockResolvedValue({ receita: 250 });
      const first = await cache.wrap('executivo:t1:false', 45, fn);   // MISS → grava
      const second = await cache.wrap('executivo:t1:false', 45, fn);  // HIT no Redis

      expect(fn).toHaveBeenCalledTimes(1);
      expect(second).toEqual(first);
      expect(fakeRedis.set).toHaveBeenCalledWith('dash:executivo:t1:false', JSON.stringify({ receita: 250 }), 'EX', 45);
      expect(cache.status().stats.hits).toBeGreaterThanOrEqual(1);
    });

    it('GET do Redis que trava além do timeout cai pro compute (não pendura a request)', async () => {
      const fakeRedis: any = {
        get: jest.fn(() => new Promise(() => { /* nunca resolve */ })),
        set: jest.fn().mockResolvedValue('OK'),
        del: jest.fn(), scanStream: jest.fn(), quit: jest.fn(), disconnect: jest.fn(),
      };
      (cache as any).redis = fakeRedis;
      (cache as any).redisHealthy = true;

      const fn = jest.fn().mockResolvedValue('computed');
      const started = Date.now();
      const r = await cache.wrap('k:t1:false', 45, fn);
      expect(r).toBe('computed');
      expect(Date.now() - started).toBeLessThan(1000); // não travou nos 200ms + margem
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  it('status() reporta o estado do cache', () => {
    const s = cache.status();
    expect(s).toHaveProperty('redis');
    expect(s).toHaveProperty('localEntries');
    expect(s).toHaveProperty('stats');
  });
});
