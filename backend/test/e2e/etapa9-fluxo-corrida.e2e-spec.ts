import { randomUUID } from 'crypto';
import * as speakeasy from 'speakeasy';
import { io, Socket } from 'socket.io-client';
import { API_URL, api, comBanco, criarMasterE2E, mintarJwt, removerUsuario, UsuarioFixture } from './helpers/api';

// Etapa 9 (QA revisor) — o fluxo de corrida ponta a ponta contra a API REAL do
// container (techdriver_backend → PgBouncer → Postgres com RLS), sem dublê de
// serviço. Cada cenário confere status da corrida, status do pagamento, valores
// e eventos (ride_events), e tenta o mesmo recurso com JWT de OUTRO tenant e de
// OUTRO papel (IDOR → 403/404).
//
// Fixtures: duas franquias sintéticas (A e B) criadas do zero pelo Postgres
// direto, prontas pelo TenantReadinessService (cidade, categoria tarifada,
// dinheiro, contrato, tipo de documento, modalidade). Tudo é apagado no fim.
//
// Gateways: nenhum cenário simula sucesso de gateway. Sem as chaves de teste
// (B-01) Pix e cartão param na recusa explícita do Motor de Roteamento — é o
// comportamento correto e é o que se afirma; o resto do cenário fica ⏸.

const TS = Date.now().toString(36);
const TENANT_A = randomUUID();
const TENANT_B = randomUUID();
// Centro de São Paulo → ~2 km ao sul (sem chave de Maps no ambiente: rota em
// linha reta declarada pela cotação).
const ORIGEM = { lat: -23.5505, lng: -46.6333 };
const DESTINO = { lat: -23.5680, lng: -46.6400 };
const TAXA_CANCELAMENTO = 4;
const SALDO_INICIAL_CARTEIRA = 200;

interface Ator { user: UsuarioFixture; token: string; perfilId: string; veiculoId?: string }

let master: (UsuarioFixture & { token: string; mfaSecret: string }) | undefined;
let categoriaA = '';
let categoriaB = '';
let passA: Ator;
let passB: Ator;
let drvA1: Ator;
let drvA2: Ator;
let drvB: Ator;
let admB: Ator;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function esperar<T>(fn: () => Promise<T | null | undefined | false>, timeoutMs = 20000, passoMs = 400): Promise<T> {
  const fim = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v) return v as T;
    if (Date.now() > fim) throw new Error(`condição não atingida em ${timeoutMs} ms`);
    await sleep(passoMs);
  }
}

async function q<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  return comBanco(async (db) => (await db.query(sql, params)).rows as T[]);
}

async function novoUsuario(tenantId: string, role: string, rotulo: string): Promise<UsuarioFixture> {
  const email = `e2e.e9.${rotulo}.${TS}.${Math.random().toString(36).slice(2, 6)}@techdriver.test`;
  const perfis = role === 'DRIVER' ? '{DRIVER}' : role === 'PASSENGER' ? '{PASSENGER}' : '{}';
  return (await q<UsuarioFixture>(
    `INSERT INTO users (name, email, password_hash, role, status, tenant_id, perfis_app)
     VALUES ($1, $2, 'e2e-sem-login', $3, 'ATIVO', $4, $5::varchar[])
     RETURNING id, email, role, tenant_id AS "tenantId", token_version AS "tokenVersion"`,
    [`E2E E9 ${rotulo}`, email, role, tenantId, perfis],
  ))[0];
}

async function novoPassageiro(tenantId: string, rotulo: string): Promise<Ator> {
  const user = await novoUsuario(tenantId, 'PASSENGER', rotulo);
  const perfilId = randomUUID();
  await q(`INSERT INTO passageiros (id, tenant_id, user_id, name, email) VALUES ($1, $2, $3, $4, $5)`, [perfilId, tenantId, user.id, `E2E E9 ${rotulo}`, user.email]);
  return { user, token: mintarJwt(user, '2h'), perfilId };
}

async function novoMotorista(tenantId: string, categoriaId: string, planoId: string, rotulo: string): Promise<Ator> {
  const user = await novoUsuario(tenantId, 'DRIVER', rotulo);
  const perfilId = randomUUID();
  await q(
    `INSERT INTO motoristas (id, tenant_id, user_id, name, email, status, online_status, profile_photo_url, cnh_expiry, billing_plan_id)
     VALUES ($1, $2, $3, $4, $5, 'ATIVO', 'ONLINE', 'https://example.invalid/foto.png', (now() + interval '2 years')::date, $6)`,
    [perfilId, tenantId, user.id, `E2E E9 ${rotulo}`, user.email, planoId],
  );
  const veiculoId = randomUUID();
  await q(
    `INSERT INTO veiculos (id, tenant_id, motorista_id, placa, marca, modelo, ano, cor, status, service_category_id)
     VALUES ($1, $2, $3, $4, 'Fiat', 'Argo', 2022, 'Prata', 'ATIVO', $5)`,
    [veiculoId, tenantId, perfilId, `E9${Math.random().toString(36).slice(2, 7).toUpperCase()}`, categoriaId],
  );
  return { user, token: mintarJwt(user, '2h'), perfilId, veiculoId };
}

// Franquia pronta (TenantReadinessService) com despacho configurado.
async function novaFranquia(id: string, sufixo: string, despacho: { tempoAceiteSeg: number; raioKm: number }): Promise<{ categoriaId: string; planoId: string }> {
  return comBanco(async (db) => {
    await db.query(
      `INSERT INTO tenants (id, name, slug, contact_email, city, state, status, tenant_type, referral_code, enabled_payment_methods)
       VALUES ($1, $2, $3, $4, $5, 'SP', 'ATIVO', 'FRANQUIA', $6, NULL)`,
      [id, `E2E Etapa9${sufixo} ${TS}`, `e2e-etapa9${sufixo.toLowerCase()}-${TS}`, `e2e.e9${sufixo.toLowerCase()}.${TS}@techdriver.test`, `CidadeE9${sufixo}${TS}`, `E9${sufixo}${TS}`.slice(0, 12)],
    );
    const categoriaId = randomUUID();
    // Tarifa determinística: 5 + 2/km, mínimo 8, sem cobrança por minuto.
    await db.query(
      `INSERT INTO service_categories (id, tenant_id, name, active, vehicle_type, base_fare, price_per_km, price_per_minute, minimum_fare,
                                       cancellation_fee, free_cancellation_minutes, tolerance_minutes)
       VALUES ($1, $2, 'Carro E9', true, 'CARRO', 5, 2, 0, 8, $3, 1, 2)`,
      [categoriaId, id, TAXA_CANCELAMENTO],
    );
    const planoId = randomUUID();
    await db.query(
      `INSERT INTO driver_billing_plans (id, tenant_id, name, billing_type, value, active) VALUES ($1, $2, 'Comissão E9', 'COMMISSION', 20, true)`,
      [planoId, id],
    );
    await db.query(
      `INSERT INTO contracts (id, tenant_id, contract_type, contratado_nome, title, description, status)
       VALUES ($1, $2, 'Contrato de Parceria', 'Motorista', 'Contrato E9', 'Texto do contrato E9', 'ATIVO')`,
      [randomUUID(), id],
    );
    await db.query(`INSERT INTO driver_document_types (tenant_id, nome, ativo, obrigatorio, ordem) VALUES ($1, 'Antecedentes E9', true, false, 1)`, [id]);
    // Oferta aberta sem expansão de raio: janela da busca = tempo de aceite.
    await db.query(
      `INSERT INTO dispatch_settings (tenant_id, metodos, raio, excecoes, gerais) VALUES ($1, $2::jsonb, $3::jsonb, NULL, $4::jsonb)`,
      [
        id,
        JSON.stringify({ metodoAtivo: 'OFERTA_ABERTA', ofertaAberta: { ativo: true, maxMotoristas: 10, tempoAceiteSeg: despacho.tempoAceiteSeg, expandirAutomaticamente: false, intervaloExpansaoSeg: 10, raioMaximoKm: despacho.raioKm } }),
        JSON.stringify({ raioInicialKm: despacho.raioKm, raioMaximoKm: despacho.raioKm, incrementoKm: 1, tempoEntreExpansoesSeg: 10, expandirAteEncontrar: false }),
        JSON.stringify({ tempoPadraoAceiteSeg: despacho.tempoAceiteSeg, raioInicialPadraoKm: despacho.raioKm, raioMaximoPadraoKm: despacho.raioKm, expansaoAutomatica: false, cancelarAutomaticamenteExpiradas: true, reencaminharRecusadas: true }),
      ],
    );
    return { categoriaId, planoId };
  });
}

async function ping(ator: Ator, ponto: { lat: number; lng: number }, recordedAt = new Date(), rideId?: string) {
  const r = await api('POST', '/tracking/location', {
    token: ator.token, body: { latitude: ponto.lat, longitude: ponto.lng, recordedAt: recordedAt.toISOString(), ...(rideId ? { rideId } : {}) },
  });
  expect([200, 201]).toContain(r.status);
}

const corridaDb = async (id: string) => (await q(
  `SELECT status, motorista_id AS "motoristaId", pagamento_metodo AS metodo, pagamento_status AS "pagamentoStatus",
          valor_total AS "valorTotal", valor_cotado AS "valorCotado", distancia_km AS "distanciaKm",
          cancelamento_motivo AS motivo, taxa_cancelamento AS taxa, taxa_cancelamento_cobrada AS "taxaCobrada",
          motoristas_recusaram AS recusaram, dinheiro_status AS "dinheiroStatus"
     FROM corridas WHERE id = $1`, [id],
))[0];

const eventosDb = async (id: string): Promise<string[]> => (await q<{ event: string }>(
  `SELECT event FROM ride_events WHERE ride_id = $1 ORDER BY created_at`, [id],
)).map((e) => e.event);

const pagamentoDb = async (rideId: string) => (await q(
  `SELECT id, status, method, amount, valor_estornado AS "valorEstornado" FROM payments WHERE ride_id = $1`, [rideId],
))[0] ?? null;

const saldoCarteira = async (ownerId: string) => (await q<{ balance: string; bloqueado: string }>(
  `SELECT balance, balance_blocked AS bloqueado FROM wallets WHERE owner_id = $1`, [ownerId],
))[0];

const notificacoesDe = async (userId: string): Promise<string[]> => (await q<{ title: string }>(
  `SELECT title FROM notifications WHERE user_id = $1 ORDER BY created_at`, [userId],
)).map((n) => n.title);

async function estimar(p: Ator, categoriaId: string) {
  const r = await api('POST', '/corridas/estimar', {
    token: p.token,
    body: { tenantId: p.user.tenantId, origemLat: ORIGEM.lat, origemLng: ORIGEM.lng, destinoLat: DESTINO.lat, destinoLng: DESTINO.lng, categoriaId },
  });
  expect(r.status).toBe(201);
  expect(r.body.data.quoteId).toBeTruthy();
  return r.body.data as { quoteId: string; total: number; distanciaKm: number };
}

async function solicitar(p: Ator, categoriaId: string, pagamentoMetodo: string, extra: Record<string, unknown> = {}) {
  const cot = await estimar(p, categoriaId);
  const r = await api('POST', '/corridas', {
    token: p.token,
    headers: { 'Idempotency-Key': `e9-${randomUUID()}` },
    body: {
      tenantId: p.user.tenantId, passageiroId: p.perfilId, categoriaId, pagamentoMetodo, quoteId: cot.quoteId,
      origemEndereco: 'Praça da Sé, São Paulo', origemLat: ORIGEM.lat, origemLng: ORIGEM.lng,
      destinoEndereco: 'Aclimação, São Paulo', destinoLat: DESTINO.lat, destinoLng: DESTINO.lng, ...extra,
    },
  });
  return { r, cotacao: cot };
}

async function aceitar(d: Ator, corridaId: string) {
  // O motorista enxerga a oferta pela rota real dele (o despacho convocou).
  const oferta = await esperar(async () => {
    const o = await api('GET', '/corridas/oferta-pendente', { token: d.token });
    return o.status === 200 && o.body?.data?.corridaId === corridaId ? o.body.data : null;
  });
  expect(oferta.corridaId).toBe(corridaId);
  const r = await api('PATCH', `/corridas/${corridaId}/aceitar`, { token: d.token, body: { motoristaId: d.perfilId, veiculoId: d.veiculoId } });
  expect(r.status).toBe(200);
  expect(r.body.data.status).toBe('MOTORISTA_ACEITO');
}

async function irAteEmbarque(d: Ator, corridaId: string) {
  const caminho = await api('PATCH', `/corridas/${corridaId}/status`, { token: d.token, body: { status: 'MOTORISTA_A_CAMINHO' } });
  expect(caminho.status).toBe(200);
  const chegou = await api('PATCH', `/corridas/${corridaId}/status`, { token: d.token, body: { status: 'MOTORISTA_CHEGOU', latitude: ORIGEM.lat, longitude: ORIGEM.lng } });
  expect(chegou.status).toBe(200);
  expect(chegou.body.data.status).toBe('MOTORISTA_CHEGOU');
}

// IDOR: o mesmo recurso com JWT de outra franquia e de outro papel.
async function idor(corridaId: string) {
  for (const intruso of [passB, drvB, admB]) {
    const ver = await api('GET', `/corridas/${corridaId}`, { token: intruso.token });
    expect([403, 404]).toContain(ver.status);
    const cancelar = await api('PATCH', `/corridas/${corridaId}/cancelar`, {
      token: intruso.token, body: { motivo: intruso === drvB ? 'MOTORISTA_CANCELOU' : 'PASSAGEIRO_CANCELOU' },
    });
    expect([403, 404]).toContain(cancelar.status);
    const eventos = await api('GET', `/corridas/${corridaId}/eventos`, { token: intruso.token });
    expect([403, 404]).toContain(eventos.status);
  }
  // Outro papel no MESMO tenant: motorista não convocado nem atribuído.
  const outroPapel = await api('GET', `/corridas/${corridaId}/pagamento`, { token: drvA2.token });
  expect([403, 404]).toContain(outroPapel.status);
}

// Fim de uma corrida que só serviu de fixture para o próximo passo.
async function encerrarPelaOperacao(corridaId: string) {
  const r = await api('PATCH', `/corridas/${corridaId}/cancelar`, { token: master!.token, body: { motivo: 'PROBLEMA_TECNICO', descricao: 'e2e — limpeza' } });
  expect([200, 400]).toContain(r.status);
}

beforeAll(async () => {
  const m = await criarMasterE2E();
  // TOTP real para o step-up do estorno (P7). O transformer da coluna lê texto
  // puro legado; o segredo é gerado aqui e nunca sai do processo de teste.
  const segredo = speakeasy.generateSecret({ length: 20 }).base32;
  await q(`UPDATE users SET mfa_secret = $2 WHERE id = $1`, [m.id, segredo]);
  master = { ...m, token: mintarJwt(m, '2h'), mfaSecret: segredo };

  ({ categoriaId: categoriaA } = await novaFranquia(TENANT_A, 'A', { tempoAceiteSeg: 45, raioKm: 5 }));
  const planoA = (await q<{ id: string }>(`SELECT id FROM driver_billing_plans WHERE tenant_id = $1`, [TENANT_A]))[0].id;
  // Franquia B: janela de busca curta (4 s) para o cenário "sem motorista".
  ({ categoriaId: categoriaB } = await novaFranquia(TENANT_B, 'B', { tempoAceiteSeg: 4, raioKm: 3 }));
  const planoB = (await q<{ id: string }>(`SELECT id FROM driver_billing_plans WHERE tenant_id = $1`, [TENANT_B]))[0].id;

  passA = await novoPassageiro(TENANT_A, 'passA');
  passB = await novoPassageiro(TENANT_B, 'passB');
  drvA1 = await novoMotorista(TENANT_A, categoriaA, planoA, 'drvA1');
  drvA2 = await novoMotorista(TENANT_A, categoriaA, planoA, 'drvA2');
  drvB = await novoMotorista(TENANT_B, categoriaB, planoB, 'drvB');
  const adm = await novoUsuario(TENANT_B, 'TENANT_ADMIN', 'admB');
  // Papel de painel exige MFA ativo na JwtStrategy — sem isso o 401 viria da
  // autenticação e o teste de IDOR não provaria o escopo de tenant.
  await q(`UPDATE users SET mfa_enabled = true WHERE id = $1`, [adm.id]);
  admB = { user: adm, token: mintarJwt(adm, '2h'), perfilId: adm.id };

  await q(
    `INSERT INTO wallets (owner_id, owner_type, tenant_id, balance, balance_blocked) VALUES ($1, 'PASSENGER', $2, $3, 0)`,
    [passA.perfilId, TENANT_A, SALDO_INICIAL_CARTEIRA],
  );
}, 90000);

afterAll(async () => {
  await removerUsuario(master?.id);
  await comBanco(async (db) => {
    const tenants = [TENANT_A, TENANT_B];
    const tabelas = (await db.query(
      `SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'tenant_id' AND table_name NOT IN ('tenants', 'users')`,
    )).rows.map((r) => r.table_name as string);
    // Várias passadas: a ordem das FKs entre tabelas operacionais não importa.
    for (let passada = 0; passada < 4; passada++) {
      for (const t of tabelas) {
        await db.query(`DELETE FROM "${t}" WHERE tenant_id::text = ANY($1::text[])`, [tenants]).catch(() => undefined);
      }
    }
    await db.query(`DELETE FROM audit_logs WHERE user_id IN (SELECT id FROM users WHERE tenant_id = ANY($1::uuid[]))`, [tenants]).catch(() => undefined);
    await db.query(`DELETE FROM users WHERE tenant_id = ANY($1::uuid[])`, [tenants]).catch(() => undefined);
    await db.query(`DELETE FROM tenants WHERE id = ANY($1::uuid[])`, [tenants]).catch(() => undefined);
    await db.query(`UPDATE tenants SET status = 'ENCERRADO' WHERE id = ANY($1::uuid[])`, [tenants]).catch(() => undefined);
  });
}, 90000);

// Os motoristas de A ficam "online por ping" (getDriverPositions: ping < 5 min).
beforeEach(async () => {
  await ping(drvA1, ORIGEM);
  await ping(drvA2, { lat: ORIGEM.lat + 0.002, lng: ORIGEM.lng });
});

// Um cenário que falha no meio não pode deixar corrida ativa prendendo o
// passageiro/motorista do cenário seguinte (falha em cascata mascararia o
// diagnóstico). Só higiene de fixture: o comportamento é afirmado pela API.
afterEach(async () => {
  await q(
    `UPDATE corridas SET status = 'CANCELADA', cancelamento_motivo = 'PROBLEMA_TECNICO', cancelado_at = now()
      WHERE tenant_id = ANY($1::uuid[]) AND status NOT IN ('FINALIZADA', 'CANCELADA')`,
    [[TENANT_A, TENANT_B]],
  );
});

describe('Etapa 9 — 4. Dinheiro (confirmação de recebimento pelo motorista)', () => {
  it('ciclo completo: busca → aceite → chegada → início → fim → recebimento com troco; pagamento APROVADO pelo valor final', async () => {
    const { r, cotacao } = await solicitar(passA, categoriaA, 'DINHEIRO');
    expect(r.status).toBe(201);
    const id = r.body.data.id;
    expect(r.body.data.status).toBe('BUSCANDO_MOTORISTA');
    expect(Number((await corridaDb(id)).valorCotado)).toBeCloseTo(cotacao.total, 2);

    await idor(id);
    await aceitar(drvA1, id);
    await irAteEmbarque(drvA1, id);
    const ini = await api('PATCH', `/corridas/${id}/iniciar`, { token: drvA1.token, body: {} });
    expect(ini.status).toBe(200);
    expect(ini.body.data.status).toBe('EM_ANDAMENTO');

    // O motorista manda distância/valor inflados: o servidor ignora (T-05).
    const fim = await api('PATCH', `/corridas/${id}/finalizar`, { token: drvA1.token, body: { distanciaKm: 999, duracaoMinutos: 999, taxaEspera: 500 } });
    expect(fim.status).toBe(200);
    expect(fim.body.data.status).toBe('FINALIZADA');
    const c = await corridaDb(id);
    // Sem trilha (só um ping antes do início) → vale a cotação (dentro da tolerância).
    expect(Number(c.valorTotal)).toBeCloseTo(cotacao.total, 2);
    expect(Number(c.valorTotal)).toBeLessThan(100);

    const pg = await esperar(async () => pagamentoDb(id));
    expect(pg.method).toBe('DINHEIRO');
    expect(pg.status).toBe('APROVADO');
    expect(Number(pg.amount)).toBeCloseTo(Number(c.valorTotal), 2);

    // Recebimento: troco calculado no servidor; outro motorista não confirma.
    const alheio = await api('PATCH', `/corridas/${id}/dinheiro`, { token: drvA2.token, body: { recebido: true, valorRecebido: 100 } });
    expect([403, 404]).toContain(alheio.status);
    const receb = await api('PATCH', `/corridas/${id}/dinheiro`, { token: drvA1.token, body: { recebido: true, valorRecebido: 100 } });
    expect(receb.status).toBe(200);
    expect((await corridaDb(id)).dinheiroStatus).toBe('RECEBIDO');

    const eventos = await esperar(async () => {
      const e = await eventosDb(id);
      return e.includes('RIDE_COMPLETED') || e.includes('RIDE_FINISHED') ? e : null;
    });
    expect(eventos).toEqual(expect.arrayContaining(['RIDE_ACCEPTED', 'DRIVER_EN_ROUTE', 'DRIVER_ARRIVED', 'RIDE_STARTED']));
    // Passageiro vê os próprios eventos pela API.
    const ev = await api('GET', `/corridas/${id}/eventos`, { token: passA.token });
    expect(ev.status).toBe(200);
    // RN-070 — cada transição avisa o passageiro (registro PUSH que o app lê em
    // /notifications; a entrega FCM exige token de aparelho real). A transição
    // é feita pelo MOTORISTA: é aqui que a política `rls_posse` barrava (AN-56).
    const avisos = await esperar(async () => {
      const t = await notificacoesDe(passA.user.id);
      return t.includes('Corrida Finalizada') || t.length >= 4 ? t : null;
    }, 10000).catch(() => notificacoesDe(passA.user.id));
    expect(avisos).toEqual(expect.arrayContaining(['Motorista Encontrado!', 'Motorista a Caminho']));
  });
});

describe('Etapa 9 — 10. Finalização com valor diferente da estimativa (trajeto real)', () => {
  it('trilha de GPS bem maior que a cotada → valor pelo trajeto medido no servidor, nunca pelo app', async () => {
    const { r, cotacao } = await solicitar(passA, categoriaA, 'DINHEIRO');
    expect(r.status).toBe(201);
    const id = r.body.data.id;
    await aceitar(drvA1, id);
    await irAteEmbarque(drvA1, id);
    expect((await api('PATCH', `/corridas/${id}/iniciar`, { token: drvA1.token, body: {} })).status).toBe(200);

    // Viagem de 10 min (relógio do servidor) com desvio: ~6 km de trilha
    // contra ~2 km cotados. O início é recuado no banco para caber a trilha
    // em velocidade plausível (≤ 180 km/h entre pings).
    await q(`UPDATE corridas SET iniciado_at = iniciado_at - interval '10 minutes' WHERE id = $1`, [id]);
    // Pings datados a partir de AGORA (recorded_at é timestamptz; iniciado_at é
    // hora local sem fuso — não misturar os dois relógios no teste).
    const agoraMs = Date.now();
    const passos = 11;
    for (let i = 0; i < passos; i++) {
      // ~0,6 km para leste a cada ~55 s, e o último ping no destino.
      const ponto = i < passos - 1
        ? { lat: ORIGEM.lat - 0.001 * i, lng: ORIGEM.lng + 0.0055 * i }
        : DESTINO;
      await ping(drvA1, ponto, new Date(agoraMs - (passos - 1 - i) * 55_000), id);
    }
    const fim = await api('PATCH', `/corridas/${id}/finalizar`, { token: drvA1.token, body: { distanciaKm: 1, duracaoMinutos: 1 } });
    expect(fim.status).toBe(200);
    const c = await corridaDb(id);
    const km = Number(c.distanciaKm);
    expect(km).toBeGreaterThan(Number(cotacao.distanciaKm) + 1.5);
    // Tarifa da categoria: 5 + 2/km (sem minuto), mínimo 8 — pelo km MEDIDO.
    expect(Number(c.valorTotal)).toBeCloseTo(Math.max(8, 5 + 2 * km), 1);
    expect(Number(c.valorTotal)).toBeGreaterThan(Number(cotacao.total));
    const pg = await esperar(async () => pagamentoDb(id));
    expect(Number(pg.amount)).toBeCloseTo(Number(c.valorTotal), 2);
    expect((await api('PATCH', `/corridas/${id}/dinheiro`, { token: drvA1.token, body: { recebido: true, valorRecebido: Number(c.valorTotal) } })).status).toBe(200);
  });
});

describe('Etapa 9 — 6. Cancelamento pelo passageiro (taxa por categoria conforme status e tempo)', () => {
  it('na busca é grátis; com motorista dentro da janela grátis não cobra; fora dela cobra a taxa da categoria e compensa o motorista', async () => {
    // (a) sem motorista designado → grátis
    const a = await solicitar(passA, categoriaA, 'DINHEIRO');
    expect(a.r.status).toBe(201);
    const ta = await api('GET', `/corridas/${a.r.body.data.id}/taxa-cancelamento`, { token: passA.token });
    expect(ta.status).toBe(200);
    expect(ta.body.data.cobravel).toBe(false);
    const ca = await api('PATCH', `/corridas/${a.r.body.data.id}/cancelar`, { token: passA.token, body: { motivo: 'PASSAGEIRO_CANCELOU' } });
    expect(ca.status).toBe(200);
    expect((await corridaDb(a.r.body.data.id)).taxa).toBeNull();

    // (b) com motorista, dentro de free_cancellation_minutes (1 min) → grátis
    const b = await solicitar(passA, categoriaA, 'DINHEIRO');
    const id = b.r.body.data.id;
    await aceitar(drvA1, id);
    const dentro = await api('GET', `/corridas/${id}/taxa-cancelamento`, { token: passA.token });
    expect(dentro.body.data.cobravel).toBe(false);
    expect(dentro.body.data.gratisAte).toBeTruthy();

    // Motivo de outro papel é recusado (RN-056).
    const motivoErrado = await api('PATCH', `/corridas/${id}/cancelar`, { token: passA.token, body: { motivo: 'MOTORISTA_CANCELOU' } });
    expect(motivoErrado.status).toBe(400);
    await idor(id);

    // (c) passado o tempo grátis (aceite recuado 2 min) → cobra a taxa da categoria
    await q(`UPDATE corridas SET aceito_at = aceito_at - interval '2 minutes' WHERE id = $1`, [id]);
    const fora = await api('GET', `/corridas/${id}/taxa-cancelamento`, { token: passA.token });
    expect(fora.body.data).toMatchObject({ cobravel: true, valor: TAXA_CANCELAMENTO });
    const antes = Number((await saldoCarteira(passA.perfilId)).balance);
    const c = await api('PATCH', `/corridas/${id}/cancelar`, { token: passA.token, body: { motivo: 'PASSAGEIRO_CANCELOU', descricao: 'mudei de ideia' } });
    expect(c.status).toBe(200);
    expect(c.body.data.status).toBe('CANCELADA');
    const final = await esperar(async () => {
      const x = await corridaDb(id);
      return x.taxaCobrada != null ? x : null;
    });
    expect(final.motivo).toBe('PASSAGEIRO_CANCELOU');
    expect(Number(final.taxa)).toBe(TAXA_CANCELAMENTO);
    expect(Number(final.taxaCobrada)).toBe(TAXA_CANCELAMENTO);
    expect(Number((await saldoCarteira(passA.perfilId)).balance)).toBeCloseTo(antes - TAXA_CANCELAMENTO, 2);
    const compensacao = await q(`SELECT amount FROM wallet_transactions WHERE description LIKE $1`, [`Compensação de cancelamento — corrida ${id}%`]);
    expect(compensacao).toHaveLength(1);
    expect(Number(compensacao[0].amount)).toBe(TAXA_CANCELAMENTO);
    // O motorista recebe o aviso (o passageiro não, foi ele quem cancelou).
    expect(await esperar(async () => (await notificacoesDe(drvA1.user.id)).includes('Corrida Cancelada'))).toBe(true);
    expect(await eventosDb(id)).toEqual(expect.arrayContaining(['RIDE_CANCELLED']));
  });
});

describe('Etapa 9 — 7. Cancelamento pelo motorista com redespacho', () => {
  it('motorista desiste → corrida volta a BUSCANDO_MOTORISTA sem ele, passageiro avisado, outro motorista aceita', async () => {
    const { r } = await solicitar(passA, categoriaA, 'DINHEIRO');
    const id = r.body.data.id;
    await aceitar(drvA1, id);
    const desiste = await api('PATCH', `/corridas/${id}/cancelar`, { token: drvA1.token, body: { motivo: 'MOTORISTA_CANCELOU', descricao: 'pneu furado' } });
    expect(desiste.status).toBe(200);
    expect(desiste.body.data.status).toBe('BUSCANDO_MOTORISTA');
    const c = await corridaDb(id);
    expect(c.motoristaId).toBeNull();
    expect(c.recusaram).toContain(drvA1.perfilId);

    // Quem desistiu não é reconvocado nem consegue aceitar de novo.
    const deNovo = await api('PATCH', `/corridas/${id}/aceitar`, { token: drvA1.token, body: { motoristaId: drvA1.perfilId, veiculoId: drvA1.veiculoId } });
    expect([400, 403, 409]).toContain(deNovo.status);
    await aceitar(drvA2, id);
    expect((await corridaDb(id)).motoristaId).toBe(drvA2.perfilId);
    expect(await esperar(async () => (await notificacoesDe(passA.user.id)).includes('Procurando Outro Motorista'))).toBe(true);
    expect(await eventosDb(id)).toEqual(expect.arrayContaining(['RIDE_REDISPATCHED', 'RIDE_ACCEPTED']));
    await idor(id);
    await encerrarPelaOperacao(id);
  });
});

describe('Etapa 9 — 8. No-show (tolerância validada no servidor, taxa e compensação)', () => {
  it('antes da tolerância → 400; depois → CANCELADA/PASSAGEIRO_AUSENTE com a taxa da categoria e compensação ao motorista', async () => {
    const { r } = await solicitar(passA, categoriaA, 'DINHEIRO');
    const id = r.body.data.id;
    await aceitar(drvA1, id);
    // "Cheguei" longe do embarque é recusado (RN-059).
    await api('PATCH', `/corridas/${id}/status`, { token: drvA1.token, body: { status: 'MOTORISTA_A_CAMINHO' } });
    const longe = await api('PATCH', `/corridas/${id}/status`, { token: drvA1.token, body: { status: 'MOTORISTA_CHEGOU', latitude: ORIGEM.lat + 0.05, longitude: ORIGEM.lng } });
    expect(longe.status).toBe(400);
    const perto = await api('PATCH', `/corridas/${id}/status`, { token: drvA1.token, body: { status: 'MOTORISTA_CHEGOU', latitude: ORIGEM.lat, longitude: ORIGEM.lng } });
    expect(perto.status).toBe(200);

    const cedo = await api('PATCH', `/corridas/${id}/cancelar`, { token: drvA1.token, body: { motivo: 'PASSAGEIRO_AUSENTE' } });
    expect(cedo.status).toBe(400);
    // O passageiro não consegue registrar a própria ausência.
    const passageiroTenta = await api('PATCH', `/corridas/${id}/cancelar`, { token: passA.token, body: { motivo: 'PASSAGEIRO_AUSENTE' } });
    expect(passageiroTenta.status).toBe(400);

    // Tolerância da categoria = 2 min: a espera é recuada 3 min no banco.
    await q(`UPDATE corridas SET waiting_started_at = waiting_started_at - interval '3 minutes' WHERE id = $1`, [id]);
    const antes = Number((await saldoCarteira(passA.perfilId)).balance);
    const noShow = await api('PATCH', `/corridas/${id}/cancelar`, { token: drvA1.token, body: { motivo: 'PASSAGEIRO_AUSENTE' } });
    expect(noShow.status).toBe(200);
    expect(noShow.body.data.status).toBe('CANCELADA');
    const final = await esperar(async () => {
      const x = await corridaDb(id);
      return x.taxaCobrada != null ? x : null;
    });
    expect(final.motivo).toBe('PASSAGEIRO_AUSENTE');
    expect(Number(final.taxa)).toBe(TAXA_CANCELAMENTO);
    expect(Number((await saldoCarteira(passA.perfilId)).balance)).toBeCloseTo(antes - TAXA_CANCELAMENTO, 2);
    const compensacao = await q(`SELECT amount FROM wallet_transactions WHERE description LIKE $1`, [`Compensação de cancelamento — corrida ${id}%`]);
    expect(compensacao).toHaveLength(1);
    // O passageiro é avisado do cancelamento por ausência.
    expect(await esperar(async () => (await notificacoesDe(passA.user.id)).some((t) => /Cancelad/i.test(t)))).toBe(true);
  });
});

describe('Etapa 9 — 9. Retomada após fechar o app (corrida ativa + reconexão do socket)', () => {
  it('GET /corridas/minha-ativa devolve a corrida aos dois lados; socket novo volta à sala e recebe driver.location; intruso é barrado', async () => {
    const { r } = await solicitar(passA, categoriaA, 'DINHEIRO');
    const id = r.body.data.id;
    await aceitar(drvA1, id);

    const ativaP = await api('GET', '/corridas/minha-ativa', { token: passA.token });
    expect(ativaP.status).toBe(200);
    expect(ativaP.body.data).toMatchObject({ corridaId: id, status: 'MOTORISTA_ACEITO', papel: 'PASSAGEIRO' });
    const ativaM = await api('GET', '/corridas/minha-ativa', { token: drvA1.token });
    expect(ativaM.body.data).toMatchObject({ corridaId: id, papel: 'MOTORISTA' });
    expect((await api('GET', '/corridas/minha-ativa', { token: passB.token })).body.data).toBeNull();

    const base = API_URL.replace(/\/api\/v1$/, '');
    const conectar = (token: string) => new Promise<Socket>((resolve, reject) => {
      const s = io(`${base}/events`, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
      s.once('connect', () => resolve(s));
      s.once('connect_error', reject);
    });
    const entrar = (s: Socket, rideId: string) => new Promise<'ok' | 'negado'>((resolve) => {
      s.once('ride.joined', () => resolve('ok'));
      s.once('exception', () => resolve('negado'));
      s.emit('ride.join', { rideId });
      setTimeout(() => resolve('negado'), 5000);
    });

    // "App fechado": a primeira conexão cai; a nova entra de novo na sala.
    const s1 = await conectar(passA.token);
    expect(await entrar(s1, id)).toBe('ok');
    s1.disconnect();
    const s2 = await conectar(passA.token);
    try {
      expect(await entrar(s2, id)).toBe('ok');
      const posicao = new Promise<any>((resolve) => s2.once('driver.location', resolve));
      await ping(drvA1, { lat: ORIGEM.lat + 0.001, lng: ORIGEM.lng }, new Date(), id);
      const evento = await Promise.race([posicao, sleep(8000).then(() => null)]);
      expect(evento).toMatchObject({ rideId: id });
    } finally {
      s2.disconnect();
    }

    // IDOR em tempo real: passageiro de outra franquia não entra na sala.
    const intruso = await conectar(passB.token);
    try {
      expect(await entrar(intruso, id)).toBe('negado');
    } finally {
      intruso.disconnect();
    }
    await encerrarPelaOperacao(id);
  });
});

describe('Etapa 9 — 5. Sem motorista (MOTORISTA_NAO_ENCONTRADO + push)', () => {
  it('franquia B sem motorista online: a janela de 4 s expira no worker real, a corrida é cancelada e o passageiro é avisado', async () => {
    const { r } = await solicitar(passB, categoriaB, 'DINHEIRO');
    expect(r.status).toBe(201);
    const id = r.body.data.id;
    expect(r.body.data.status).toBe('BUSCANDO_MOTORISTA');
    // passageiro de A e motorista de A não enxergam a corrida de B
    for (const intruso of [passA, drvA1]) {
      expect([403, 404]).toContain((await api('GET', `/corridas/${id}`, { token: intruso.token })).status);
    }
    const final = await esperar(async () => {
      const c = await corridaDb(id);
      return c.status === 'CANCELADA' ? c : null;
    }, 30000);
    expect(final.motivo).toBe('MOTORISTA_NAO_ENCONTRADO');
    expect(await esperar(async () => (await notificacoesDe(passB.user.id)).includes('Nenhum motorista disponível'))).toBe(true);
    expect(await eventosDb(id)).toEqual(expect.arrayContaining(['RIDE_CANCELLED']));
    // Corrida em dinheiro não gera cobrança para estornar.
    const pg = await pagamentoDb(id);
    expect(pg === null || ['CANCELADO', 'ESTORNADO'].includes(pg.status)).toBe(true);
  });
});

describe('Etapa 9 — 11. Estorno (carteira: total; gateway ⏸ B-01)', () => {
  it('corrida paga com a carteira: reserva → captura do valor final → estorno pelo admin devolve o valor ao passageiro', async () => {
    const saldoInicial = Number((await saldoCarteira(passA.perfilId)).balance);
    const { r, cotacao } = await solicitar(passA, categoriaA, 'CARTEIRA_DIGITAL');
    expect(r.status).toBe(201);
    const id = r.body.data.id;
    expect(r.body.data.status).toBe('BUSCANDO_MOTORISTA');
    const reservada = await saldoCarteira(passA.perfilId);
    expect(Number(reservada.bloqueado)).toBeCloseTo(cotacao.total, 2);

    await aceitar(drvA1, id);
    await irAteEmbarque(drvA1, id);
    expect((await api('PATCH', `/corridas/${id}/iniciar`, { token: drvA1.token, body: {} })).status).toBe(200);
    expect((await api('PATCH', `/corridas/${id}/finalizar`, { token: drvA1.token, body: {} })).status).toBe(200);
    const c = await corridaDb(id);
    const valor = Number(c.valorTotal);

    // Captura: a reserva some e o saldo cai exatamente o valor final.
    const capturada = await esperar(async () => {
      const w = await saldoCarteira(passA.perfilId);
      return Number(w.bloqueado) === 0 && Number(w.balance) < saldoInicial ? w : null;
    });
    expect(Number(capturada.balance)).toBeCloseTo(saldoInicial - valor, 2);
    const pg = await esperar(async () => pagamentoDb(id));
    expect(pg.status).toBe('APROVADO');
    expect(pg.method).toBe('CARTEIRA');

    // IDOR: estorno é só da Matriz/financeiro com MFA.
    for (const intruso of [passA, drvA1, admB]) {
      const t = await api('POST', `/payments/${pg.id}/refund`, { token: intruso.token, body: { reason: 'e2e' } });
      expect([401, 403, 404]).toContain(t.status);
    }
    const semMfa = await api('POST', `/payments/${pg.id}/refund`, { token: master!.token, body: { reason: 'e2e sem mfa' } });
    expect(semMfa.status).toBe(401);

    const mfaCode = speakeasy.totp({ secret: master!.mfaSecret, encoding: 'base32' });
    const est = await api('POST', `/payments/${pg.id}/refund`, { token: master!.token, body: { reason: 'e2e estorno total', mfaCode } });
    expect(est.status).toBe(201);
    expect(est.body.data.status).toBe('ESTORNADO');
    expect(Number(est.body.data.valorEstornado)).toBeCloseTo(valor, 2);
    // RN-052 — "ESTORNADO" só vale se o dinheiro voltou: o passageiro que pagou
    // com a carteira tem o valor de volta no saldo.
    const devolvida = await esperar(async () => {
      const w = await saldoCarteira(passA.perfilId);
      return Math.abs(Number(w.balance) - saldoInicial) < 0.01 ? w : null;
    }, 10000).catch(() => null);
    expect(devolvida ? Number(devolvida.balance) : Number((await saldoCarteira(passA.perfilId)).balance)).toBeCloseTo(saldoInicial, 2);
  });

  it('estorno de pagamento já estornado é recusado (idempotência, nada é devolvido duas vezes)', async () => {
    const pg = (await q(`SELECT p.id FROM payments p JOIN corridas c ON c.id = p.ride_id WHERE c.tenant_id = $1 AND p.status = 'ESTORNADO' LIMIT 1`, [TENANT_A]))[0];
    expect(pg).toBeTruthy();
    const saldo = Number((await saldoCarteira(passA.perfilId)).balance);
    const mfaCode = speakeasy.totp({ secret: master!.mfaSecret, encoding: 'base32' });
    const r = await api('POST', `/payments/${pg.id}/refund`, { token: master!.token, body: { reason: 'e2e repetido', mfaCode } });
    expect(r.status).toBe(400);
    expect(Number((await saldoCarteira(passA.perfilId)).balance)).toBeCloseTo(saldo, 2);
  });
  // ⏸ B-01 — estorno parcial e "estorno pendente" de cartão/Pix dependem das
  // chaves de teste do gateway; sem elas não há o que estornar no gateway e o
  // teste não simula. Cobertos por unitário (payments.service.spec.ts › P0-05,
  // CAP-05) até as chaves existirem.
});

describe('Etapa 9 — 1/2/3. Pix e cartão sem gateway configurado (⏸ B-01)', () => {
  it.each(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO'])('%s: sem regra de roteamento com gateway capaz a corrida é RECUSADA antes de existir (nunca aprovação simulada)', async (metodo) => {
    const antes = (await q(`SELECT count(*)::int AS n FROM corridas WHERE passageiro_id = $1`, [passA.perfilId]))[0].n;
    const { r } = await solicitar(passA, categoriaA, metodo);
    expect(r.status).toBe(400);
    expect(String(r.body.message)).toMatch(/indispon/i);
    const depois = (await q(`SELECT count(*)::int AS n FROM corridas WHERE passageiro_id = $1`, [passA.perfilId]))[0].n;
    expect(depois).toBe(antes);
    // A config que o app lê diz o mesmo (CAP-02): método indisponível, sem chave.
    const cfg = await api('GET', '/passengers/me/payment-config', { token: passA.token });
    expect(cfg.status).toBe(200);
    const item = (cfg.body.data?.metodos ?? cfg.body.metodos ?? []).find((m: any) => m.metodo === metodo);
    expect(item?.disponivel).toBe(false);
  });
});
