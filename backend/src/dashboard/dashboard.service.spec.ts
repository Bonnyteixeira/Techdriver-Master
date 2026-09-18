import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DashboardService } from './dashboard.service';
import { DashboardCacheService } from './dashboard-cache.service';
import { Corrida } from '../corridas/entities/corrida.entity';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { TrackingService } from '../tracking/tracking.service';

// Cache real substituído por um duplo com o MESMO contrato (Redis→local→
// single-flight), sem abrir conexão ioredis no processo de teste. O
// comportamento Redis-down / stampede / isolamento é coberto em
// dashboard-cache.service.spec.ts.
class FakeCache {
  private store = new Map<string, { value: unknown; expires: number }>();
  private inflight = new Map<string, Promise<unknown>>();
  async wrap<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    const running = this.inflight.get(key) as Promise<T> | undefined;
    if (running) return running;
    const p = (async () => {
      try {
        const v = await fn();
        this.store.set(key, { value: v, expires: Date.now() + ttlSec * 1000 });
        return v;
      } finally { this.inflight.delete(key); }
    })();
    this.inflight.set(key, p);
    return p;
  }
  async invalidateTenant() { this.store.clear(); }
  status() { return { redis: 'down' as const, localEntries: this.store.size, inflight: 0, stats: {} as any }; }
}

// Sprint de Hardening do Dashboard Corporativo — Etapa 7.
// Cobre a ENGINE de agregação (dashboard.service.ts): ledger financeiro
// oficial, timezone/janelas, buckets sem lacuna, escopo multi-tenant, cache,
// e a forma final de cada indicador. O `manager.query` é interceptado — os
// testes asseguram QUE SQL é emitido (fonte/coluna/status), não só o shape.

type QueryCall = { sql: string; params: any[] };

describe('DashboardService (engine de agregação)', () => {
  let service: DashboardService;
  let calls: QueryCall[];
  let queryRouter: (sql: string, params: any[]) => any;

  const motoristasService = { getStats: jest.fn() };
  const passageirosService = { getStats: jest.fn() };
  const trackingService = { getDriversOnline: jest.fn() };

  const manager = {
    query: jest.fn((sql: string, params: any[] = []) => {
      calls.push({ sql, params });
      return Promise.resolve(queryRouter(sql, params));
    }),
  };
  const corridaRepo = { manager };

  beforeEach(async () => {
    calls = [];
    queryRouter = () => [];
    motoristasService.getStats.mockResolvedValue({ total: 0, ativos: 3, pendentes: 1, suspensos: 0 });
    passageirosService.getStats.mockResolvedValue({ total: 0, ativos: 7, bloqueados: 0, inativos: 0 });
    trackingService.getDriversOnline.mockResolvedValue([{ driverId: 'd1' }, { driverId: 'd2' }]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: getRepositoryToken(Corrida), useValue: corridaRepo },
        { provide: MotoristasService, useValue: motoristasService },
        { provide: PassageirosService, useValue: passageirosService },
        { provide: TrackingService, useValue: trackingService },
        { provide: DashboardCacheService, useValue: new FakeCache() },
      ],
    }).compile();
    service = module.get(DashboardService);
    jest.clearAllMocks();
  });

  const sqlOf = (needle: string) => calls.find((c) => c.sql.includes(needle))?.sql ?? '';
  const financeCalls = () => calls.filter((c) => /SUM\(/i.test(c.sql));

  // ─── LEDGER FINANCEIRO OFICIAL (Etapas 1 e 2) ──────────────────────────────
  describe('ledger financeiro = corridas.valor_total FINALIZADA (nunca payments)', () => {
    it('getExecutivo: receita vem de corridas.valor_total / comissao_plataforma, status FINALIZADA', async () => {
      queryRouter = (sql) => {
        if (/SUM\(valor_total\)/.test(sql)) return [{ bruta: '250.50', liquida: '40.10' }];
        if (/COUNT\(DISTINCT/.test(sql)) return [{ count: 2 }];
        return [{ count: 5 }];
      };
      const r = await service.getExecutivo(undefined, true);

      const receitaSql = sqlOf('as bruta');
      expect(receitaSql).toMatch(/FROM corridas/);
      expect(receitaSql).toMatch(/valor_total/);
      expect(receitaSql).toMatch(/comissao_plataforma/);
      expect(receitaSql).toMatch(/status = 'FINALIZADA'/);
      expect(receitaSql).toMatch(/finalizado_at >=/);
      expect(r.receitaBruta).toBe(250.5);
      expect(r.receitaLiquida).toBe(40.1);
      // NENHUMA query financeira toca a tabela payments
      expect(financeCalls().every((c) => !/FROM payments/i.test(c.sql))).toBe(true);
    });

    it('getExecutivo: volume (corridasHoje/Mes) conta só FINALIZADA por finalizado_at', async () => {
      queryRouter = (sql) => {
        if (/SUM\(valor_total\)/.test(sql)) return [{ bruta: 0, liquida: 0 }];
        if (/COUNT\(DISTINCT/.test(sql)) return [{ count: 0 }];
        return [{ count: 9 }];
      };
      const r = await service.getExecutivo('t1', false);
      const volSql = calls.find((c) => /COUNT\(\*\)::int as count FROM corridas/.test(c.sql))!.sql;
      expect(volSql).toMatch(/status = 'FINALIZADA'/);
      expect(volSql).toMatch(/finalizado_at >=/);
      expect(volSql).not.toMatch(/CANCELADA|SOLICITADA/);
      expect(r.corridasHoje).toBe(9);
    });

    it('getResumoFinanceiro: 100% corridas FINALIZADA; ticketMedio == receitaPorCorrida (mesma janela)', async () => {
      queryRouter = () => [{ receita_mes: '1000', receita_ontem: '100', receita_hoje: '50', corridas_mes: '4' }];
      const r = await service.getResumoFinanceiro('t1');
      const sql = calls[0].sql;
      expect(sql).toMatch(/FROM corridas/);
      expect(sql).toMatch(/status = 'FINALIZADA'/);
      expect(sql).not.toMatch(/FROM payments/);
      expect(r.receitaMes).toBe(1000);
      expect(r.ticketMedio).toBe(250); // 1000 / 4
      expect(r.receitaPorCorrida).toBe(r.ticketMedio);
    });

    it('getReceitaPorGranularidade: soma corridas.valor_total FINALIZADA por finalizado_at', async () => {
      queryRouter = () => [{ idx: 1, value: '123' }];
      await service.getReceitaPorGranularidade('t1', 'DIARIA');
      const sql = calls[0].sql;
      expect(sql).toMatch(/FROM corridas t/);
      expect(sql).toMatch(/SUM\(t\.valor_total\)/);
      expect(sql).toMatch(/t\.status = 'FINALIZADA'/);
      expect(sql).toMatch(/t\.finalizado_at >/);
      expect(sql).not.toMatch(/payments|amount/);
    });

    it('getCrescimentoRede: usa valor_total FINALIZADA por finalizado_at (mês atual vs anterior)', async () => {
      queryRouter = () => [{ atual: '900', anterior: '600' }];
      const r = await service.getCrescimentoRede('t1');
      expect(calls[0].sql).toMatch(/finalizado_at >= \$1/);
      expect(calls[0].sql).toMatch(/status = 'FINALIZADA'/);
      expect(r.percentual).toBeCloseTo(50);
    });

    it('getRankingFranquias: todas as somas de receita são valor_total FINALIZADA', async () => {
      queryRouter = () => [
        { tenant_id: 'a', name: 'A', city: 'X', corridas: 10, motoristas: 3, receita: '500', receita_atual: '300', receita_anterior: '200' },
      ];
      const r = await service.getRankingFranquias('RECEITA');
      expect(calls[0].sql).not.toMatch(/payments/);
      expect((calls[0].sql.match(/valor_total/g) || []).length).toBeGreaterThanOrEqual(3);
      expect(calls[0].sql).toMatch(/finalizado_at >=/);
      expect(r[0].receita).toBe(500);
    });
  });

  // ─── CIDADES OPERANDO (Etapa 4) ───────────────────────────────────────────
  describe('KPI Cidades vem de tenants ATIVO, não da tabela cities', () => {
    it('getExecutivo.cidadesOperando: COUNT(DISTINCT city) de tenants ATIVO', async () => {
      queryRouter = (sql) => {
        if (/COUNT\(DISTINCT LOWER\(TRIM\(city\)\)\)/.test(sql)) return [{ count: 4 }];
        if (/SUM\(valor_total\)/.test(sql)) return [{ bruta: 0, liquida: 0 }];
        return [{ count: 0 }];
      };
      const r = await service.getExecutivo(undefined, true);
      const citySql = sqlOf('COUNT(DISTINCT LOWER(TRIM(city)))');
      expect(citySql).toMatch(/FROM tenants/);
      expect(citySql).toMatch(/status = 'ATIVO'/);
      expect(citySql).not.toMatch(/FROM cities/);
      expect(r.cidadesOperando).toBe(4);
    });

    it('getEvolucaoRede: série de cidades usa tenants (não a tabela cities vazia)', async () => {
      queryRouter = () => [{ idx: 1, value: 1 }];
      await service.getEvolucaoRede(undefined, true, '7D');
      const citySeries = calls.find((c) => /COUNT\(DISTINCT LOWER\(TRIM\(t\.city\)\)\)/.test(c.sql));
      expect(citySeries).toBeDefined();
      expect(citySeries!.sql).toMatch(/FROM tenants t/);
      expect(calls.every((c) => !/FROM cities/i.test(c.sql))).toBe(true);
    });
  });

  // ─── BUCKETS SEM LACUNA (Etapa 6) ─────────────────────────────────────────
  describe('buckets: janela == passo (sem dias perdidos, sem sobreposição)', () => {
    const DIA = 86_400_000;

    it('SEMANA: cada janela cobre exatamente 7 dias e encosta na anterior', async () => {
      queryRouter = () => [{ idx: 1, value: 0 }];
      await service.getReceitaPorGranularidade('t1', 'SEMANAL');
      const { params } = calls[0];
      const starts: Date[] = params[0];
      const ends: Date[] = params[1];
      expect(starts.length).toBe(12);
      for (let i = 0; i < ends.length; i++) {
        // janela do bucket = 7 dias
        expect(Math.round((+ends[i] - +starts[i]) / DIA)).toBe(7);
        // fim de um bucket == início do próximo (zero lacuna / zero overlap)
        if (i > 0) expect(+starts[i]).toBe(+ends[i - 1]);
      }
    });

    it('DIA: janelas de 1 dia contíguas', async () => {
      queryRouter = () => [{ idx: 1, value: 0 }];
      await service.getCorridasPorGranularidade('t1', 'DIA');
      const { params } = calls[0];
      const starts: Date[] = params[0];
      const ends: Date[] = params[1];
      for (let i = 0; i < ends.length; i++) {
        expect(Math.round((+ends[i] - +starts[i]) / DIA)).toBe(1);
        if (i > 0) expect(+starts[i]).toBe(+ends[i - 1]);
      }
    });

    it('MES: buckets mensais contíguos (fim de um == início do próximo)', async () => {
      queryRouter = () => [{ idx: 1, value: 0 }];
      await service.getCorridasPorGranularidade('t1', 'MES');
      const { params } = calls[0];
      const starts: Date[] = params[0];
      const ends: Date[] = params[1];
      for (let i = 1; i < ends.length; i++) {
        expect(+starts[i]).toBe(+ends[i - 1]);
      }
    });
  });

  // ─── TIMEZONE / JANELA DE DIA (Etapa 5) ───────────────────────────────────
  describe('cortes de dia usam meia-noite local do processo', () => {
    it('getExecutivo: "hoje" é 00:00 local e "mesInicio" é dia 1 às 00:00', async () => {
      queryRouter = (sql) => (/SUM\(valor_total\)/.test(sql) ? [{ bruta: 0, liquida: 0 }] : [{ count: 0 }]);
      await service.getExecutivo('t1', false);
      const volCall = calls.find((c) => /COUNT\(\*\)::int as count FROM corridas/.test(c.sql))!;
      const hoje: Date = volCall.params[0];
      expect(hoje.getHours()).toBe(0);
      expect(hoje.getMinutes()).toBe(0);
      expect(hoje.getSeconds()).toBe(0);
      const now = new Date();
      expect(hoje.getFullYear()).toBe(now.getFullYear());
      expect(hoje.getDate()).toBe(now.getDate());
    });
  });

  // ─── CATEGORIAS (Etapa 10) ───────────────────────────────────────────────
  it('getCategoriasMaisUtilizadas: agrupa por service_categories via categoria_id (não veiculos)', async () => {
    queryRouter = () => [{ categoria: 'Econômico', value: 12 }, { categoria: 'Executivo', value: 5 }];
    const r = await service.getCategoriasMaisUtilizadas('t1');
    const sql = calls[0].sql;
    expect(sql).toMatch(/JOIN service_categories sc ON sc\.id = c\.categoria_id/);
    expect(sql).toMatch(/c\.status = 'FINALIZADA'/);
    expect(sql).not.toMatch(/veiculos/);
    expect(r).toEqual([
      { label: 'Econômico', value: 12, color: '#F59E0B' },
      { label: 'Executivo', value: 5, color: '#F59E0B' },
    ]);
  });

  it('getCategoriasMaisUtilizadas: threada período (recorte por finalizado_at), cidade e modelo como bind params', async () => {
    queryRouter = () => [];
    await service.getCategoriasMaisUtilizadas('t1', { periodo: '30D', cidade: ' Recife ', modelo: 'FRANQUIA' });
    const { sql, params } = calls[0];
    expect(sql).toMatch(/JOIN tenants t ON t\.id = c\.tenant_id AND t\.deleted_at IS NULL/);
    expect(sql).toMatch(/c\.finalizado_at >= \$2/);
    expect(sql).toMatch(/t\.tenant_type::text = \$4/);
    // $1 tenant, $2 data de corte ~30 dias atrás, $3 cidade (trim), $4 modelo
    expect(params[0]).toBe('t1');
    const desde: Date = params[1];
    const diffDias = Math.round((Date.now() - desde.getTime()) / 86_400_000);
    expect(diffDias).toBeGreaterThanOrEqual(29);
    expect(diffDias).toBeLessThanOrEqual(31);
    expect(params[2]).toBe('Recife');
    expect(params[3]).toBe('FRANQUIA');
    expect(calls.every((c) => !c.sql.includes('Recife'))).toBe(true);
  });

  it('getCategoriasMaisUtilizadas: modelo fora do enum é ignorado (equivale a "todos")', async () => {
    queryRouter = () => [];
    await service.getCategoriasMaisUtilizadas('t1', { modelo: 'ZZZ' });
    expect(calls[0].params[3]).toBeNull();
  });

  // ─── ESCOPO MULTI-TENANT (Etapa — regra oficial de governança) ────────────
  describe('multi-tenant: tenantId threada em toda query como parâmetro', () => {
    it('getExecutivo(tenantId): o id vai como parâmetro de bind, nunca interpolado', async () => {
      queryRouter = (sql) => (/SUM\(valor_total\)/.test(sql) ? [{ bruta: 0, liquida: 0 }] : [{ count: 0 }]);
      await service.getExecutivo('tenant-XYZ', false);
      expect(calls.some((c) => c.params.includes('tenant-XYZ'))).toBe(true);
      expect(calls.every((c) => !c.sql.includes('tenant-XYZ'))).toBe(true);
    });

    it('visão Matriz (tenantId undefined): parâmetro de tenant é null → sem filtro', async () => {
      queryRouter = (sql) => (/SUM\(valor_total\)/.test(sql) ? [{ bruta: 0, liquida: 0 }] : [{ count: 0 }]);
      await service.getCrescimentoRede(undefined);
      expect(calls[0].params).toContain(null);
    });
  });

  // ─── CACHE (Etapa 15) ────────────────────────────────────────────────────
  describe('cache em processo com TTL', () => {
    it('duas chamadas idênticas dentro do TTL → 1 ida ao banco', async () => {
      queryRouter = (sql) => (/SUM\(valor_total\)/.test(sql) ? [{ bruta: 10, liquida: 1 }] : [{ count: 0 }]);
      const a = await service.getResumoFinanceiro('t1');
      const callsAfterFirst = manager.query.mock.calls.length;
      const b = await service.getResumoFinanceiro('t1');
      expect(manager.query.mock.calls.length).toBe(callsAfterFirst); // nenhuma query nova
      expect(b).toEqual(a);
    });

    it('tenants diferentes têm entradas de cache independentes', async () => {
      queryRouter = () => [{ receita_mes: '5', receita_ontem: 0, receita_hoje: 0, corridas_mes: '1' }];
      await service.getResumoFinanceiro('t1');
      const afterT1 = manager.query.mock.calls.length;
      await service.getResumoFinanceiro('t2');
      expect(manager.query.mock.calls.length).toBeGreaterThan(afterT1); // t2 foi ao banco
    });
  });

  // ─── ALERTAS: cálculo real sobre o banco (Etapa 17 — sem mock) ────────────
  describe('getAlertas — regras reais sobre o banco', () => {
    it('usa corridas FINALIZADA por finalizado_at na detecção de queda', async () => {
      queryRouter = (sql) => {
        if (/recentes/.test(sql)) return [{ recentes: 2, anteriores: 10 }];
        if (/as total/.test(sql)) return [{ total: 0 }];
        return [{ count: 0 }];
      };
      const alertas = await service.getAlertas('t1', false);
      const quedaSql = calls.find((c) => /recentes/.test(c.sql))!.sql;
      expect(quedaSql).toMatch(/status = 'FINALIZADA'/);
      expect(quedaSql).toMatch(/finalizado_at >=/);
      expect(alertas.find((a) => a.id === 'queda-corridas')).toBeDefined();
    });

    it('emite motoristas-pendentes, documentos-vencendo e pagamentos-pendentes', async () => {
      motoristasService.getStats.mockResolvedValue({ total: 0, ativos: 0, pendentes: 3, suspensos: 0 });
      queryRouter = (sql) => {
        if (/as total/.test(sql)) return [{ total: 5 }];
        if (/status = 'PENDENTE'/.test(sql)) return [{ count: 2 }];
        if (/recentes/.test(sql)) return [{ recentes: 0, anteriores: 0 }];
        return [{ count: 0 }];
      };
      const ids = (await service.getAlertas('t1', false)).map((a) => a.id);
      expect(ids).toEqual(expect.arrayContaining(['motoristas-pendentes', 'documentos-vencendo', 'pagamentos-pendentes']));
    });

    it('Matriz: emite franquias-sem-movimento a partir do ranking', async () => {
      queryRouter = (sql) => {
        if (/as total/.test(sql)) return [{ total: 0 }];
        if (/recentes/.test(sql)) return [{ recentes: 0, anteriores: 0 }];
        return [{ count: 0 }];
      };
      const ranking = [
        { tenantId: 'a', nome: 'A', cidade: 'X', corridas: 0, motoristas: 1, receita: 0, crescimento: null },
        { tenantId: 'b', nome: 'B', cidade: 'Y', corridas: 10, motoristas: 2, receita: 100, crescimento: null },
      ];
      const alertas = await service.getAlertas(undefined, true, ranking as any);
      const semMov = alertas.find((a) => a.id === 'franquias-sem-movimento');
      expect(semMov).toBeDefined();
      expect(semMov!.descricao).toContain('A');
    });
  });

  // ─── ATIVIDADES (Etapa 17 — 100% banco, rótulos corretos) ────────────────
  describe('getAtividades', () => {
    it('motoristas ordenados por created_at e rotulados "Motorista Cadastrado" (não por updated_at)', async () => {
      queryRouter = (sql) => {
        if (/FROM motoristas/.test(sql)) return [{ id: 'm1', name: 'João', created_at: '2026-01-02T10:00:00Z' }];
        return [];
      };
      const itens = await service.getAtividades('t1', false);
      const motSql = calls.find((c) => /FROM motoristas/.test(c.sql))!.sql;
      expect(motSql).toMatch(/ORDER BY created_at DESC/);
      expect(motSql).not.toMatch(/updated_at/);
      expect(itens[0]).toMatchObject({ tipo: 'MOTORISTA', titulo: 'Motorista Cadastrado', descricao: 'João' });
    });

    it('cidades derivadas de tenants (não da tabela cities)', async () => {
      queryRouter = (sql) => {
        if (/DISTINCT ON \(LOWER\(TRIM\(city\)\)\)/.test(sql)) return [{ ckey: 'catanduva', name: 'Catanduva', created_at: '2026-01-01T00:00:00Z' }];
        return [];
      };
      const itens = await service.getAtividades(undefined, true);
      expect(calls.every((c) => !/FROM cities/i.test(c.sql))).toBe(true);
      expect(itens.find((i) => i.tipo === 'CIDADE')?.descricao).toBe('Catanduva');
    });

    it('Matriz vê "Nova Franquia Cadastrada"; franquia não', async () => {
      queryRouter = (sql) => {
        if (/SELECT id, name, created_at FROM tenants/.test(sql)) return [{ id: 't1', name: 'Franquia Nova', created_at: '2026-02-01T00:00:00Z' }];
        return [];
      };
      const master = await service.getAtividades(undefined, true);
      expect(master.some((i) => i.tipo === 'FRANQUIA')).toBe(true);

      calls.length = 0;
      const franquia = await service.getAtividades('t1', false);
      expect(franquia.some((i) => i.tipo === 'FRANQUIA')).toBe(false);
    });

    it('aplica dataInicial/dataFinal como filtro em todas as sub-consultas', async () => {
      queryRouter = () => [];
      const di = new Date('2026-01-01T00:00:00Z');
      const df = new Date('2026-01-31T23:59:59Z');
      await service.getAtividades('t1', false, di, df);
      expect(calls.length).toBeGreaterThan(0);
      calls.forEach((c) => {
        expect(c.sql).toMatch(/timestamptz IS NULL OR/);
        expect(c.params).toEqual(expect.arrayContaining([di, df]));
      });
    });

    it('sem dataInicial/dataFinal mantém o comportamento histórico (bounds nulos)', async () => {
      queryRouter = () => [];
      await service.getAtividades('t1', false);
      calls.forEach((c) => {
        expect(c.params).toEqual(expect.arrayContaining([null]));
      });
    });
  });

  // ─── EVOLUÇÃO — séries cumulativas (Etapa 4 + regressão) ─────────────────
  describe('getEvolucaoRede', () => {
    it('Matriz: 4 séries (motoristas, passageiros, cidades, franquias) com o mesmo nº de pontos', async () => {
      queryRouter = () => [{ idx: 1, value: 3 }];
      const r = await service.getEvolucaoRede(undefined, true, '7D');
      expect(r.motoristas).toHaveLength(7);
      expect(r.passageiros).toHaveLength(7);
      expect(r.cidades).toHaveLength(7);
      expect(r.franquias).toHaveLength(7);
    });

    it('franquia (não-Matriz): série de franquias vazia', async () => {
      queryRouter = () => [{ idx: 1, value: 1 }];
      const r = await service.getEvolucaoRede('t1', false, '30D');
      expect(r.franquias).toEqual([]);
      expect(r.motoristas).toHaveLength(30);
    });

    it('90D usa granularidade SEMANA (13 pontos)', async () => {
      queryRouter = () => [{ idx: 1, value: 0 }];
      const r = await service.getEvolucaoRede('t1', false, '90D');
      expect(r.motoristas).toHaveLength(13);
    });
  });

  // ─── CORRIDAS POR HORA (Etapa 11) ───────────────────────────────────────
  it('getCorridasPorGranularidade HORA: distribuição por hora de finalizado_at, só FINALIZADA', async () => {
    queryRouter = () => [{ hora: 8, value: 3 }, { hora: 18, value: 7 }, { hora: 2, value: 0 }];
    const r = await service.getCorridasPorGranularidade('t1', 'HORA');
    const sql = calls[0].sql;
    expect(sql).toMatch(/EXTRACT\(HOUR FROM finalizado_at\)/);
    expect(sql).toMatch(/status = 'FINALIZADA'/);
    expect(r).toEqual([
      { label: '8h', value: 3, color: '#0055FF' },
      { label: '18h', value: 7, color: '#0055FF' },
    ]); // hora com value 0 é filtrada
  });

  // ─── RANKING — modos de ordenação ──────────────────────────────────────
  it('getRankingFranquias ordena por CORRIDAS quando modo=CORRIDAS', async () => {
    queryRouter = () => [
      { tenant_id: 'a', name: 'A', city: 'X', corridas: 3, motoristas: 1, receita: '900', receita_atual: 0, receita_anterior: 0 },
      { tenant_id: 'b', name: 'B', city: 'Y', corridas: 20, motoristas: 1, receita: '100', receita_atual: 0, receita_anterior: 0 },
    ];
    const r = await service.getRankingFranquias('CORRIDAS');
    expect(r.map((x) => x.tenantId)).toEqual(['b', 'a']);
  });
});
