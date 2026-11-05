import { randomUUID } from 'crypto';
import { join } from 'path';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CorridasService } from '../../src/corridas/corridas.service';
import { DispatchService } from '../../src/dispatch/dispatch.service';
import { DiariaElegibilidadeService } from '../../src/billing-plans/diaria-elegibilidade.service';
import { comBanco } from './helpers/api';

// Etapa 4 (despacho) — concorrência provada contra o Postgres REAL (memória do
// projeto: "concorrência exige Postgres real"). O CorridasService de verdade
// roda com repositórios TypeORM ligados ao banco da stack (Postgres direto,
// papel migrator); só os colaboradores sem efeito no estado da corrida
// (notificações, WS, filas, auditoria) são dublês. Fixtures num tenant
// sintético (uuid novo, sem linha em `tenants` — nenhuma FK exige), apagadas
// no fim. Nenhum segredo é impresso.

const TENANT = randomUUID();
const TS = Date.now().toString(36);
const CFG = {
  metodo: 'PROXIMIDADE', tempoAceiteSeg: 120, raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1,
  tempoEntreExpansoesSeg: 10, expandirAutomatico: true, criterioFilaRotativa: 'MENOS_CORRIDAS_DIA', origemCascata: 'TENANT',
};

let ds: DataSource;
let service: CorridasService;
let diaria: DiariaElegibilidadeService;
const motoristas: string[] = [];
let passageiroId = '';

function dubleGenerico(): any {
  const cache = new Map<PropertyKey, jest.Mock>();
  return new Proxy({}, {
    get: (_t, prop) => {
      if (prop === 'then') return undefined; // não é uma Promise
      if (!cache.has(prop)) cache.set(prop, jest.fn().mockResolvedValue(undefined));
      return cache.get(prop);
    },
  });
}

async function novoMotorista(extra: Record<string, unknown> = {}): Promise<string> {
  const id = randomUUID();
  await comBanco((db) => db.query(
    `INSERT INTO motoristas (id, tenant_id, name, email, status, online_status, billing_plan_id)
     VALUES ($1, $2, $3, $4, 'ATIVO', 'ONLINE', $5)`,
    [id, TENANT, `E2E Mot ${TS}`, `e2e.etapa4.${id}@techdriver.test`, extra.billingPlanId ?? null],
  ));
  motoristas.push(id);
  return id;
}

// Corrida já em busca (iniciarDespacho rodou): janela começando agora e oferta
// de cada convocado com timer próprio.
async function corridaEmBusca(convocados: string[]): Promise<string> {
  const id = randomUUID();
  await comBanco((db) => db.query(
    `INSERT INTO corridas (id, tenant_id, passageiro_id, origem_endereco, destino_endereco, status,
                           despacho_iniciado_at, motoristas_convocados, ofertas_enviadas_em, motoristas_expiraram)
     VALUES ($1, $2, $3, 'Origem E2E', 'Destino E2E', 'BUSCANDO_MOTORISTA', now(), $4::jsonb,
             (SELECT jsonb_object_agg(m, floor(extract(epoch FROM now()))) FROM jsonb_array_elements_text($4::jsonb) m),
             '[]'::jsonb)`,
    [id, TENANT, passageiroId, JSON.stringify(convocados)],
  ));
  return id;
}

async function lerCorrida(id: string) {
  return comBanco(async (db) => (await db.query(
    `SELECT status, motorista_id AS "motoristaId", motoristas_convocados AS convocados, motoristas_recusaram AS recusaram FROM corridas WHERE id = $1`, [id],
  )).rows[0]);
}

const resultado = (p: Promise<unknown>) => p.then(() => 'ok', (e: any) => e?.response?.code ?? e?.constructor?.name ?? 'erro');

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
    extra: { max: 10 },
  });
  await ds.initialize();

  const porNome = new Map(ds.entityMetadatas.map((m) => [getRepositoryToken(m.target as any) as string, m.target]));
  const dispatchDuble = {
    resolveEffectiveDispatchConfig: jest.fn().mockResolvedValue(CFG),
    // repasse imediato desligado: a recusa aqui só prova a atomicidade
    getGerais: jest.fn().mockResolvedValue({ reencaminharRecusadas: false, cancelarAutomaticamenteExpiradas: true }),
    resolve: jest.fn().mockResolvedValue({ metodo: 'PROXIMIDADE', algoritmoAplicado: 'PROXIMIDADE', convocados: [] }),
  };
  const mod = await Test.createTestingModule({ providers: [CorridasService, { provide: DispatchService, useValue: dispatchDuble }] })
    .useMocker((token) => {
      if (typeof token === 'string' && porNome.has(token)) return ds.getRepository(porNome.get(token)!);
      return dubleGenerico();
    })
    .compile();
  service = mod.get(CorridasService);
  diaria = new DiariaElegibilidadeService(ds);

  passageiroId = randomUUID();
  await comBanco((db) => db.query(`INSERT INTO passageiros (id, tenant_id, name) VALUES ($1, $2, $3)`, [passageiroId, TENANT, `E2E Pass ${TS}`]));
});

afterAll(async () => {
  await comBanco(async (db) => {
    await db.query(`DELETE FROM corridas WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM driver_daily_payments WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM motoristas WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM driver_billing_plans WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM passageiros WHERE tenant_id = $1`, [TENANT]);
  });
  await ds?.destroy();
});

describe('Etapa 4 — aceite e recusa concorrentes (Postgres real)', () => {
  it('RN-054 / P1-01: dois motoristas aceitando a MESMA corrida ao mesmo tempo — só um vence', async () => {
    const [a, b] = [await novoMotorista(), await novoMotorista()];
    const corrida = await corridaEmBusca([a, b]);

    const res = await Promise.all([resultado(service.aceitar(corrida, a, null as any)), resultado(service.aceitar(corrida, b, null as any))]);

    expect(res.filter((r) => r === 'ok')).toHaveLength(1);
    expect(res).toContain('BadRequestException');
    const final = await lerCorrida(corrida);
    expect(final.status).toBe('MOTORISTA_ACEITO');
    expect([a, b]).toContain(final.motoristaId);
  });

  it('RN-054: o MESMO motorista aceitando duas corridas diferentes ao mesmo tempo — uma vence, a outra 409 DRIVER_BUSY', async () => {
    const m = await novoMotorista();
    const [c1, c2] = [await corridaEmBusca([m]), await corridaEmBusca([m])];

    const res = await Promise.all([resultado(service.aceitar(c1, m, null as any)), resultado(service.aceitar(c2, m, null as any))]);

    expect(res.sort()).toEqual(['DRIVER_BUSY', 'ok']);
    const estados = [(await lerCorrida(c1)).status, (await lerCorrida(c2)).status].sort();
    expect(estados).toEqual(['BUSCANDO_MOTORISTA', 'MOTORISTA_ACEITO']);
  });

  it('F4-04: aceite repetido do mesmo motorista na mesma corrida (toque duplo/retry) — os dois recebem sucesso', async () => {
    const m = await novoMotorista();
    const corrida = await corridaEmBusca([m]);

    const res = await Promise.all([resultado(service.aceitar(corrida, m, null as any)), resultado(service.aceitar(corrida, m, null as any))]);

    expect(res).toEqual(['ok', 'ok']);
    expect((await lerCorrida(corrida)).motoristaId).toBe(m);
  });

  it('P1-02 / EST-05: recusa concorrente a um aceite nunca devolve a corrida a SOLICITADA nem sobrescreve o aceite', async () => {
    const [a, b] = [await novoMotorista(), await novoMotorista()];
    const corrida = await corridaEmBusca([a, b]);

    await Promise.all([resultado(service.recusar(corrida, a)), resultado(service.aceitar(corrida, b, null as any))]);

    const final = await lerCorrida(corrida);
    expect(final.status).toBe('MOTORISTA_ACEITO');
    expect(final.motoristaId).toBe(b);
  });

  it('EST-05: a mesma recusa em dobro ao mesmo tempo — uma vale, a outra 400; sem duplicata em motoristas_recusaram', async () => {
    const [a, b] = [await novoMotorista(), await novoMotorista()];
    const corrida = await corridaEmBusca([a, b]);

    const res = await Promise.all([resultado(service.recusar(corrida, a)), resultado(service.recusar(corrida, a))]);

    expect(res.sort()).toEqual(['BadRequestException', 'ok']);
    const final = await lerCorrida(corrida);
    expect(final.status).toBe('BUSCANDO_MOTORISTA');
    expect(final.recusaram).toEqual([a]);
    expect(final.convocados).toEqual([b]);
  });
});

describe('DIA-02 — diária paga como requisito de elegibilidade (Postgres real)', () => {
  let planoDiaria = '';
  let planoComissao = '';

  beforeAll(async () => {
    [planoDiaria, planoComissao] = [randomUUID(), randomUUID()];
    // active=false: planos da modalidade do motorista, nunca o "principal" do tenant
    await comBanco((db) => db.query(
      `INSERT INTO driver_billing_plans (id, tenant_id, name, billing_type, value, active)
       VALUES ($1, $3, 'E2E Diária', 'DAILY_FEE', 30, false), ($2, $3, 'E2E Comissão', 'COMMISSION', 20, false)`,
      [planoDiaria, planoComissao, TENANT],
    ));
  });

  it('sem diária paga hoje → fora do despacho; a confirmação da diária (o que o webhook Pix grava) → passa a ser elegível', async () => {
    const diarista = await novoMotorista({ billingPlanId: planoDiaria });
    const comissionado = await novoMotorista({ billingPlanId: planoComissao });

    expect([...await diaria.semDiariaPagaHoje(TENANT, [diarista, comissionado])]).toEqual([diarista]);

    // Cobrança gerada mas ainda não paga não libera
    const diariaId = randomUUID();
    await comBanco((db) => db.query(
      `INSERT INTO driver_daily_payments (id, tenant_id, driver_id, reference_date, value, status)
       VALUES ($1, $2, $3, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 30, 'PENDENTE')`,
      [diariaId, TENANT, diarista],
    ));
    expect(await diaria.exigeDiariaPendente(TENANT, diarista)).toBe(true);

    // Webhook Pix da diária (DIA-01) marca PAGA → libera na hora
    await comBanco((db) => db.query(`UPDATE driver_daily_payments SET status = 'PAGA', paid_at = now() WHERE id = $1`, [diariaId]));
    expect(await diaria.exigeDiariaPendente(TENANT, diarista)).toBe(false);
  });

  it('diária PAGA de ONTEM (fuso do tenant) não vale para hoje', async () => {
    const diarista = await novoMotorista({ billingPlanId: planoDiaria });
    await comBanco((db) => db.query(
      `INSERT INTO driver_daily_payments (id, tenant_id, driver_id, reference_date, value, status, paid_at)
       VALUES ($1, $2, $3, (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1, 30, 'PAGA', now() - interval '1 day')`,
      [randomUUID(), TENANT, diarista],
    ));
    expect(await diaria.exigeDiariaPendente(TENANT, diarista)).toBe(true);
  });
});
