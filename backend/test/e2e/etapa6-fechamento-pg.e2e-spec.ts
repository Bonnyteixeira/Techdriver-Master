import { randomUUID } from 'crypto';
import { join } from 'path';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CorridasService } from '../../src/corridas/corridas.service';
import { WalletsService } from '../../src/wallets/wallets.service';
import { CategoryPricingEngine } from '../../src/pricing-engine/category-pricing.engine';
import { BillingPlansService } from '../../src/billing-plans/billing-plans.service';
import { RotaEstimativaService, estimativaLinhaReta } from '../../src/corridas/cotacao/rota-estimativa.service';
import { SettingsService } from '../../src/settings/settings.service';
import { OperationalRulesService } from '../../src/operational-rules/operational-rules.service';
import { comBanco } from './helpers/api';

// Etapa 6 (fechamento financeiro) — prova contra o Postgres REAL (memória do
// projeto: integridade financeira exige concorrência e falha no meio da
// transação em banco de verdade, nunca só mock). O CorridasService e o
// WalletsService rodam com repositórios TypeORM ligados ao banco (Postgres
// direto, papel migrator). O motor de tarifa e o plano de cobrança são dublês
// DETERMINÍSTICOS (tarifa R$ 50,00, comissão de 20%) para a conservação ser
// conferida ao centavo; notificações/WS/e-mail/gateway são dublês sem efeito.
// Fixtures num tenant sintético (uuid novo), apagadas no fim. Nada de segredo
// é impresso.

const TENANT = randomUUID();
const TS = Date.now().toString(36);
const TARIFA = 50;
const PCT_COMISSAO = 20;

let ds: DataSource;
let service: CorridasService;
let passageiroId = '';
let motoristaId = '';

function dubleGenerico(): any {
  const cache = new Map<PropertyKey, jest.Mock>();
  return new Proxy({}, {
    get: (_t, prop) => {
      if (prop === 'then') return undefined;
      if (!cache.has(prop)) cache.set(prop, jest.fn().mockResolvedValue(undefined));
      return cache.get(prop);
    },
  });
}

const pricingDuble = {
  computeFare: jest.fn(async () => ({
    tarifaBase: TARIFA, acrescimoPercentual: 0, acrescimoFixo: 0, taxasAdicionais: 0, totalServicos: 0, total: TARIFA,
    servicosSolicitados: [], breakdown: { fonte: 'CATEGORY', baseFare: TARIFA, distanceCharge: 0, timeCharge: 0, minimumApplied: false, includedDistanceKm: 0, includedTimeMinutes: 0, multiplicadorCerca: 1, cercaMultiplicadorId: null },
  })),
};
const comissao = (v: number) => {
  const c = +(v * PCT_COMISSAO / 100).toFixed(2);
  return { comissaoPlataforma: c, valorMotorista: +(v - c).toFixed(2), billingType: 'COMMISSION', rateApplied: PCT_COMISSAO };
};
const billingDuble = {
  calculateCommission: jest.fn(async (_t: string, v: number) => comissao(v)),
  calculateCommissionForDriver: jest.fn(async (_t: string, _d: string, v: number) => comissao(v)),
  calcularComissaoNoFechamento: jest.fn(async (args: { valor: number }) => ({ ...comissao(args.valor), emDia: true, motivo: 'PLANO' })),
  resolveSplitHerdadoServico: jest.fn(async () => ({ motoristaPct: 80, franquiaPct: 20 })),
};

async function corridaEmAndamento(extra: { pagamentoMetodo?: string } = {}): Promise<string> {
  const id = randomUUID();
  await comBanco((db) => db.query(
    `INSERT INTO corridas (id, tenant_id, passageiro_id, motorista_id, origem_endereco, destino_endereco, status,
                           origem_lat, origem_lng, destino_lat, destino_lng, iniciado_at, pagamento_metodo)
     VALUES ($1, $2, $3, $4, 'Origem E2E', 'Destino E2E', 'EM_ANDAMENTO',
             -23.5505, -46.6333, -23.5605, -46.6433, now() - interval '12 minutes', $5)`,
    [id, TENANT, passageiroId, motoristaId, extra.pagamentoMetodo ?? 'PIX'],
  ));
  return id;
}

const ler = (sql: string, params: unknown[]) => comBanco(async (db) => (await db.query(sql, params)).rows);
const resultado = (p: Promise<unknown>) => p.then(() => 'ok', (e: any) => e?.constructor?.name ?? 'erro');

async function esperar(cond: () => Promise<boolean>, ms = 8000): Promise<void> {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('condição não atingida a tempo');
}

beforeAll(async () => {
  ds = new DataSource({
    type: 'postgres',
    host: process.env.E2E_DB_HOST || '127.0.0.1',
    port: parseInt(process.env.E2E_DB_PORT || '5434', 10),
    username: process.env.E2E_DB_USER,
    password: process.env.E2E_DB_PASSWORD,
    database: process.env.E2E_DB_NAME,
    entities: [join(__dirname, '..', '..', 'src', '**', '*.entity.ts')],
    synchronize: false,
    extra: { max: 12 },
  });
  await ds.initialize();

  const porNome = new Map(ds.entityMetadatas.map((m) => [getRepositoryToken(m.target as any) as string, m.target]));
  const mod = await Test.createTestingModule({
    providers: [
      CorridasService, WalletsService,
      { provide: CategoryPricingEngine, useValue: pricingDuble },
      { provide: BillingPlansService, useValue: billingDuble },
      // Rota planejada determinística (linha reta) — sem Google Maps no teste.
      // O dublê genérico devolveria undefined, e o RotaEstimativaService real
      // sempre devolve uma rota.
      { provide: RotaEstimativaService, useValue: { calcular: jest.fn(async (_t: string, pontos: any[]) => estimativaLinhaReta(pontos)) } },
      // Tenant sintético sem nenhuma configuração salva → o serviço cai nos
      // padrões de produto (o SettingsService real devolve {} nesse caso).
      { provide: SettingsService, useValue: { findAll: jest.fn(async () => ({})), update: jest.fn(async () => undefined) } },
      // Regra Operacional padrão de rede (D1: motorista 80 / franquia 20, Matriz 0).
      { provide: OperationalRulesService, useValue: { resolve: jest.fn(async () => ({ percentualMotorista: 100 - PCT_COMISSAO, percentualFranquia: PCT_COMISSAO, percentualMatriz: 0 })) } },
    ],
  })
    .useMocker((token) => {
      if (typeof token === 'string' && porNome.has(token)) return ds.getRepository(porNome.get(token)!);
      return dubleGenerico();
    })
    .compile();
  service = mod.get(CorridasService);

  passageiroId = randomUUID();
  motoristaId = randomUUID();
  await comBanco(async (db) => {
    await db.query(`INSERT INTO passageiros (id, tenant_id, name) VALUES ($1, $2, $3)`, [passageiroId, TENANT, `E2E Pass ${TS}`]);
    await db.query(
      `INSERT INTO motoristas (id, tenant_id, name, email, status, online_status) VALUES ($1, $2, $3, $4, 'ATIVO', 'ONLINE')`,
      [motoristaId, TENANT, `E2E Mot ${TS}`, `e2e.etapa6.${motoristaId}@techdriver.test`],
    );
  });
});

afterAll(async () => {
  await comBanco(async (db) => {
    await db.query(`DROP TRIGGER IF EXISTS e2e_etapa6_falha ON settlement_outbox`);
    await db.query(`DROP FUNCTION IF EXISTS e2e_etapa6_falha()`);
    await db.query(`DELETE FROM wallet_transactions WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM wallets WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM settlement_outbox WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM payments WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM corridas WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM motoristas WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM passageiros WHERE tenant_id = $1`, [TENANT]);
  });
  await ds?.destroy();
});

describe('Etapa 6 — fechamento atômico (Postgres real)', () => {
  it('P0-09 / C-05: cinco finalizar() simultâneos da MESMA corrida — um fecha, os outros 409; um outbox, um incremento', async () => {
    const corrida = await corridaEmAndamento();
    const [{ total_rides: antes }] = await ler(`SELECT total_rides FROM passageiros WHERE id = $1`, [passageiroId]);

    const res = await Promise.all(Array.from({ length: 5 }, () => resultado(service.finalizar(corrida, 0, 0, 0))));

    expect(res.filter((r) => r === 'ok')).toHaveLength(1);
    expect(res.filter((r) => r === 'ConflictException')).toHaveLength(4);
    const [c] = await ler(`SELECT status, valor_total, finalizado_at FROM corridas WHERE id = $1`, [corrida]);
    expect(c.status).toBe('FINALIZADA');
    expect(Number(c.valor_total)).toBeGreaterThan(0);
    expect(c.finalizado_at).not.toBeNull();
    expect(await ler(`SELECT id FROM settlement_outbox WHERE corrida_id = $1`, [corrida])).toHaveLength(1);
    const [{ total_rides: depois }] = await ler(`SELECT total_rides FROM passageiros WHERE id = $1`, [passageiroId]);
    expect(Number(depois) - Number(antes)).toBe(1);
  });

  it('P0-09 / RN-063: falha no MEIO da transação (INSERT do outbox) — a corrida continua EM_ANDAMENTO, sem valor, sem outbox, sem contador; o retry fecha', async () => {
    const corrida = await corridaEmAndamento();
    const [{ total_rides: antes }] = await ler(`SELECT total_rides FROM passageiros WHERE id = $1`, [passageiroId]);
    await comBanco(async (db) => {
      await db.query(`CREATE OR REPLACE FUNCTION e2e_etapa6_falha() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'falha simulada no meio do fechamento'; END $$`);
      await db.query(`CREATE TRIGGER e2e_etapa6_falha BEFORE INSERT ON settlement_outbox FOR EACH ROW
        WHEN (NEW.corrida_id = '${corrida}'::uuid) EXECUTE FUNCTION e2e_etapa6_falha()`);
    });
    try {
      await expect(service.finalizar(corrida, 0, 0, 0)).rejects.toThrow(/falha simulada/);
    } finally {
      await comBanco(async (db) => {
        await db.query(`DROP TRIGGER IF EXISTS e2e_etapa6_falha ON settlement_outbox`);
        await db.query(`DROP FUNCTION IF EXISTS e2e_etapa6_falha()`);
      });
    }

    const [c] = await ler(`SELECT status, valor_total, finalizado_at FROM corridas WHERE id = $1`, [corrida]);
    expect(c.status).toBe('EM_ANDAMENTO');
    expect(c.valor_total).toBeNull();
    expect(c.finalizado_at).toBeNull();
    expect(await ler(`SELECT id FROM settlement_outbox WHERE corrida_id = $1`, [corrida])).toHaveLength(0);
    const [{ total_rides: meio }] = await ler(`SELECT total_rides FROM passageiros WHERE id = $1`, [passageiroId]);
    expect(Number(meio)).toBe(Number(antes));

    // o motorista tenta de novo e a corrida fecha normalmente
    await service.finalizar(corrida, 0, 0, 0);
    const [c2] = await ler(`SELECT status FROM corridas WHERE id = $1`, [corrida]);
    expect(c2.status).toBe('FINALIZADA');
  });

  it('DEC-01 / conservação: motorista + franquia = valor da corrida; nenhum lançamento para a Matriz', async () => {
    const corrida = await corridaEmAndamento();
    await service.finalizar(corrida, 0, 0, 0);
    await esperar(async () => (await ler(`SELECT status FROM settlement_outbox WHERE corrida_id = $1`, [corrida]))[0]?.status === 'PROCESSADO');

    const [c] = await ler(`SELECT valor_total, valor_motorista, comissao_plataforma FROM corridas WHERE id = $1`, [corrida]);
    const lanc = await ler(
      `SELECT w.owner_type, t.type, t.amount FROM wallet_transactions t JOIN wallets w ON w.id = t.wallet_id
        WHERE t.tenant_id = $1 AND t.reference_id = $2`, [TENANT, corrida],
    );
    const motorista = lanc.filter((l: any) => l.owner_type === 'DRIVER').reduce((a: number, l: any) => a + Number(l.amount), 0);
    const franquia = lanc.filter((l: any) => l.owner_type === 'TENANT').reduce((a: number, l: any) => a + Number(l.amount), 0);
    expect(+(motorista + franquia).toFixed(2)).toBe(Number(c.valor_total));
    expect(motorista).toBe(Number(c.valor_motorista));
    expect(franquia).toBe(Number(c.comissao_plataforma));
    expect(lanc.filter((l: any) => l.type === 'ROYALTY')).toHaveLength(0);
    expect(await ler(`SELECT id FROM wallet_transactions WHERE tenant_id = $1 AND type = 'ROYALTY'`, [TENANT])).toHaveLength(0);
  });
});
