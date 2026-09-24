/* eslint-disable no-console */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import * as speakeasy from 'speakeasy';
import { randomUUID } from 'crypto';
import AppDataSource from '../../../src/database/typeorm.config';

export const API = process.env.API || 'http://localhost:3001/api/v1';
export const H = (t: string) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
export const j = async (r: Response) => ({ status: r.status, headers: r.headers, body: await r.json().catch(() => ({})) });
export const get = (p: string, t: string) => fetch(`${API}${p}`, { headers: H(t) }).then(j);
export const post = (p: string, t: string, b?: unknown) => fetch(`${API}${p}`, { method: 'POST', headers: H(t), body: b ? JSON.stringify(b) : undefined }).then(j);
export const near = (a: number, b: number, tol = 0.011) => Math.abs(Number(a) - Number(b)) <= tol;
export const PW = 'G11Audit!2026';
export { AppDataSource, randomUUID };

export async function seedTenant(db: any, id: string, cidade: string) {
  await db.query(
    `INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
     VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`,
    [id, `G11-${cidade}`, `g11-${id.slice(0, 8)}`, `${id.slice(0, 6)}@x.test`, cidade],
  );
  await db.query(
    `INSERT INTO cities (id,tenant_id,name,state,created_at,updated_at) VALUES (gen_random_uuid(),$1,$2,'SP',now(),now())
     ON CONFLICT DO NOTHING`, [id, `Cidade ${cidade}`],
  ).catch(() => {});
}

export async function seedUser(db: any, id: string, email: string, role: string, tid: string | null) {
  const h = await argon2.hash(PW, { type: argon2.argon2id });
  await db.query(
    `INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
     VALUES ($1,$2,'G11',$3,$4,$5,'ATIVO',false,now(),now())`,
    [id, tid, email, h, role],
  );
}

// Guarda o secret de MFA capturado no 1º setup, por email → permite RE-LOGIN
// (backfill longo passa do TTL de 15min do access-token; sem isto o 2º login
// caía no fluxo de setup e dava "Token inválido").
const mfaSecrets = new Map<string, string>();

export async function login(email: string): Promise<string | undefined> {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
  const d = (await r.json() as any)?.data;
  if (d?.access_token) return d.access_token;
  if (!d?.tempToken) return undefined;

  // já temos o secret? → é um RE-LOGIN: valida direto (mfa/validate).
  // Tenta a janela TOTP inteira (t-30, t, t+30) e ainda re-tenta com tempToken
  // novo — uma falha isolada de timing NÃO pode descartar o secret (o setup
  // não roda 2×: usuário já tem MFA → 'setup-token' daria erro pra sempre).
  const cached = mfaSecrets.get(email);
  if (cached) {
    for (let tent = 0; tent < 3; tent++) {
      let tempTk = d.tempToken;
      if (tent > 0) {
        const rr = await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) })).json() as any;
        tempTk = rr?.data?.tempToken ?? tempTk;
      }
      for (const dt of [0, -30, 30]) {
        const code = speakeasy.totp({ secret: cached, encoding: 'base32', time: Date.now() / 1000 + dt });
        const v = await (await fetch(`${API}/auth/mfa/validate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: tempTk, code }) })).json() as any;
        if (v?.data?.access_token) return v.data.access_token;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    return undefined; // NÃO apaga o secret — re-login continua sendo o caminho
  }

  // 1º login: setup obrigatório de MFA
  const s = await (await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken }) })).json() as any;
  const secret = s?.data?.secret;
  const code = speakeasy.totp({ secret, encoding: 'base32' });
  const f = await (await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken, code }) })).json() as any;
  if (secret && f?.data?.access_token) mfaSecrets.set(email, secret);
  return f?.data?.access_token;
}

/**
 * Semeia N corridas + payments para um tenant, distribuídas AO LONGO DE `dias`
 * dias (created_at espalhado), via generate_series em lotes. 1 motorista + 1 pax.
 */
export async function seedHistorico(db: any, tid: string, n: number, dias: number): Promise<{ mot: string; pax: string }> {
  const mot = randomUUID(), pax = randomUUID();
  await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
    VALUES ($1,$2,'Mot G11',$3,'ATIVO',4.6,now(),now())`, [mot, tid, `m-${mot.slice(0, 8)}@x.test`]);
  await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
    VALUES ($1,$2,'Pax G11',$3,'ATIVO',now(),now())`, [pax, tid, `p-${pax.slice(0, 8)}@x.test`]);
  await db.query(`SET statement_timeout='0'`).catch(() => {});
  // created_at MONOTÔNICO em g: a linha g fica no dia
  //   D-1 - floor((N-g) * (dias-1) / N)
  // ou seja g=1 → D-dias, g=N → D-1, sempre < hoje. Isso deixa a ORDEM FÍSICA
  // do heap = ordem temporal (como em produção, tabela append-only), então a
  // varredura de 1 dia no recomputarDia usa o índice btree de created_at como
  // range contíguo (sequencial), não 7k fetches aleatórios. Sem isto, a 4M+
  // linhas o backfill via endpoint estoura o statement_timeout do pool.
  const DIA = `(now()::date - 1 - floor((${n}::bigint - g) * ${Math.max(1, dias - 1)}::numeric / ${n}::bigint)::int)`;
  const CHUNK = 100_000;
  for (let off = 0; off < n; off += CHUNK) {
    const lote = Math.min(CHUNK, n - off);
    await db.query(
      `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,
         origem_lat,origem_lng,valor_total,valor_motorista,distancia_km,duracao_minutos,pagamento_metodo,pagamento_status,
         created_at,updated_at,aceito_at,iniciado_at,finalizado_at,cancelamento_motivo)
       SELECT gen_random_uuid(), $1, $2, $3,
         (CASE WHEN g % 6 = 0 THEN 'CANCELADA' WHEN g % 17 = 0 THEN 'SOLICITADA' ELSE 'FINALIZADA' END)::corridas_status_enum,
         'Rua A','Av B', -23.55 + (g % 200)*0.0005, -46.63 + (g % 200)*0.0005,
         CASE WHEN g % 6 = 0 OR g % 17 = 0 THEN 0 ELSE 20 + (g % 55) END,
         CASE WHEN g % 6 = 0 OR g % 17 = 0 THEN 0 ELSE round((20 + (g % 55)) * 0.7) END,
         CASE WHEN g % 6 = 0 OR g % 17 = 0 THEN 0 ELSE 2 + (g % 11) END,
         CASE WHEN g % 6 = 0 OR g % 17 = 0 THEN 0 ELSE 6 + (g % 28) END,
         (ARRAY['PIX','DINHEIRO','CARTEIRA_DIGITAL','CARTAO_CREDITO'])[1 + (g % 4)]::corridas_pagamento_metodo_enum,'PENDENTE',
         ${DIA}::timestamp + ((g % 24) || ' hours')::interval + ((g % 50) || ' minutes')::interval,
         now(),
         CASE WHEN g % 17 = 0 THEN NULL ELSE ${DIA}::timestamp + ((g % 24)||' hours')::interval + interval '3 min' END,
         CASE WHEN g % 6 = 0 OR g % 17 = 0 THEN NULL ELSE ${DIA}::timestamp + ((g % 24)||' hours')::interval + interval '6 min' END,
         CASE WHEN g % 6 <> 0 AND g % 17 <> 0 THEN ${DIA}::timestamp + ((g % 24)||' hours')::interval + interval '25 min' ELSE NULL END,
         CASE WHEN g % 6 = 0 THEN (ARRAY['PASSAGEIRO_CANCELOU','MOTORISTA_CANCELOU','TEMPO_ESGOTADO'])[1 + (g % 3)]::corridas_cancelamento_motivo_enum ELSE NULL END
       FROM generate_series($4::int, $5::int) g`,
      [tid, pax, mot, off + 1, off + lote],
    );
  }
  await db.query(
    `INSERT INTO payments (id,tenant_id,ride_id,passenger_id,driver_id,amount,driver_amount,platform_fee,status,method,created_at,updated_at)
     SELECT gen_random_uuid(), $1, c.id, $2, $3, c.valor_total, c.valor_motorista, c.valor_total - c.valor_motorista,
       'APROVADO', (ARRAY['PIX','DINHEIRO','CARTEIRA','CARTAO_CREDITO'])[1 + (floor(random()*4))::int]::payments_method_enum,
       c.created_at, now()
     FROM corridas c WHERE c.tenant_id = $1 AND c.status = 'FINALIZADA'`,
    [tid, pax, mot],
  );
  return { mot, pax };
}

/**
 * Gate 11.5 — o POST /analytics/rollup/backfill agora é ASSÍNCRONO (202 +
 * job BullMQ). Enfileira e espera terminar: poll em /analytics/rollup/status
 * até `backfillEmAndamento=false` e `ultimoDia` atingir o alvo (D-1 por
 * padrão). Devolve o último status.
 */
// AAAA-MM-DD LOCAL (fuso do processo = fuso do banco), N dias atrás.
export function diaLocal(nAtras = 0): string {
  const d = new Date(Date.now() - nAtras * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function backfillEsperar(
  tk: string,
  opts: { desde?: string; ate?: string; alvo?: string; timeoutMs?: number; email?: string } = {},
) {
  const alvo = opts.alvo ?? diaLocal(1); // D-1 no fuso local (NÃO toISOString/UTC)
  let token = tk;
  const enq = await post('/analytics/rollup/backfill', token, { desde: opts.desde, ate: opts.ate });
  if (enq.status !== 202 && enq.status !== 200 && enq.status !== 201) {
    return { enfileirado: false, status: enq.status, body: enq.body };
  }
  const t0 = Date.now();
  const timeout = opts.timeoutMs ?? 600000;
  let st: any = null;
  while (Date.now() - t0 < timeout) {
    await new Promise((r) => setTimeout(r, 2000));
    const r = await get('/analytics/rollup/status', token);
    // backfill longo pode passar do TTL de 15min do access-token → renova
    if ((r.status === 401 || r.status === 403) && opts.email) {
      const novo = await login(opts.email);
      if (novo) token = novo;
      continue;
    }
    st = r.body?.data;
    if (st && st.backfillEmAndamento === false && (!opts.ate ? String(st.ultimoDia ?? '') >= alvo : String(st.ultimoDia ?? '') >= opts.ate)) {
      return { enfileirado: true, ...st, ms: Date.now() - t0, token };
    }
  }
  return { enfileirado: true, timeout: true, ...(st ?? {}), ms: Date.now() - t0, token };
}

export async function limpar(db: any, ids: string[]) {
  await db.query(`SET statement_timeout='0'`).catch(() => {});
  for (const t of ['payments', 'corridas', 'motoristas', 'passageiros', 'ai_logs', 'controladoria_lancamentos',
    'analytics_rollup_diario', 'analytics_hist_consolidado', 'analytics_live_snapshot', 'controladoria_snapshot', 'cities']) {
    await db.query(`DELETE FROM ${t} WHERE tenant_id = ANY($1)`, [ids]).catch(() => {});
  }
  // usuários APENAS deste run: os tenant-scoped (tenant_id ∈ ids) + os masters
  // globais ficam pro preLimparGate. NÃO deletar por `email LIKE 'g11%'` aqui —
  // um harness terminando não pode apagar os usuários de outro em execução.
  await db.query(`DELETE FROM users WHERE tenant_id = ANY($1)`, [ids]).catch(() => {});
  await db.query(`DELETE FROM tenants WHERE id = ANY($1)`, [ids]).catch(() => {});
}

/**
 * Limpa QUALQUER resíduo de execução anterior (harness morto no meio deixa
 * tenants `g11-*` órfãos → viola idx_tenants_uma_cidade_uma_franquia no próximo
 * seed). Chame no começo de cada harness.
 */
export async function preLimparGate(db: any) {
  await db.query(`SET statement_timeout='0'`).catch(() => {});
  const ids = (await db.query(`SELECT id FROM tenants WHERE slug LIKE 'g11%'`).catch(() => [])).map((r: any) => r.id);
  if (ids.length) await limpar(db, ids);
  await db.query(`DELETE FROM users WHERE email LIKE 'g11%' OR email LIKE 'g115%' OR email LIKE 'g121%' OR email LIKE 'g12%'`).catch(() => {});
}
