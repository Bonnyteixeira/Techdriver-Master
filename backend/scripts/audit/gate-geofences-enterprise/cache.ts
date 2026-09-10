/* eslint-disable no-console */
/**
 * Gate Final (Comitê Enterprise) — ETAPA 10 (Cache).
 *
 * Achado: o cache do motor de regras (GeofenceRulesService) era um Map
 * in-process. Numa topologia com N réplicas do backend, a réplica que altera
 * uma cerca invalidava só o PRÓPRIO cache — as demais serviam a regra antiga
 * por até GEOFENCE_RULES_CACHE_TTL_MS (janela de bypass de regra operacional).
 *
 * Correção: toda mutação publica no canal Redis `geofence:cache:inval` e TODAS
 * as réplicas invalidam na hora (Redis fora → volta ao teto do TTL).
 *
 * Prova aqui (infra real: Postgres + Redis + backend):
 *   1. um SUBSCRIBER cru (simulando "outra réplica") recebe uma mensagem a cada
 *      CREATE / PATCH / TOGGLE / DUPLICATE / DELETE, com o tenantId certo
 *      (ou '*' para cerca de rede);
 *   2. o próprio backend está subscrito ao canal → as métricas
 *      geofence_cache_ops_total{op="bus-out"} e {op="bus-in"} sobem juntas;
 *   3. efeito observável ponta-a-ponta: com o cache "quente" (uma corrida já
 *      passou), criar uma cerca restritiva bloqueia a PRÓXIMA corrida
 *      imediatamente — sem esperar o TTL.
 */
import 'reflect-metadata';
import Redis from 'ioredis';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, get, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid, METRICS_TOKEN } from './_lib';
import {
  seedCidade, seedCategoria, seedPax, seedMot, criarCerca,
  PONTO_DENTRO, PONTO_FORA, REGRAS_LIVRES, limparTenant, limparCercasRedeDoGate,
} from './_geo';

const CHANNEL = 'geofence:cache:inval';

async function busOps(): Promise<{ in: number; out: number }> {
  const txt = await (await fetch(`${API}/metrics`, { headers: { authorization: `Bearer ${METRICS_TOKEN}` } })).text();
  const grab = (op: string) => {
    const m = txt.match(new RegExp(`^geofence_cache_ops_total\\{op="${op}"\\}\\s+([0-9.]+)`, 'm'));
    return m ? Number(m[1]) : 0;
  };
  return { in: grab('bus-in'), out: grab('bus-out') };
}

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const T = uuid();

  // "Outra réplica": subscriber cru no mesmo Redis do backend.
  const sub = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 1,
  });
  const recebidas: string[] = [];
  sub.on('message', (ch, msg) => { if (ch === CHANNEL) recebidas.push(msg); });
  await sub.subscribe(CHANNEL);
  const zerar = () => { recebidas.length = 0; };
  const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

  try {
    await limparCercasRedeDoGate(db);
    await seedTenant(db, T, `GEO-CACHE-${T.slice(0, 8)}`);
    const master = await novoUsuarioToken(db, 'MASTER_ADMIN', null);
    const cidadeId = await seedCidade(db, T);
    const cat = await seedCategoria(db, T, 'Std');
    const pax = await seedPax(db, T);
    const mot = await seedMot(db, T);

    // ─── 1. cada mutação publica no bus, com o escopo certo ───
    zerar();
    const b0 = await busOps();
    const c = await criarCerca(master.token, T, { cidadeId, nome: 'cache-1' });
    const cid = c.body?.data?.id;
    await esperar(250);
    R['CREATE (cerca de franquia) publica no bus com o tenantId da franquia'] = recebidas.includes(T);

    zerar();
    await patch(`/geofences/${cid}`, master.token, { nome: 'cache-1b' });
    await esperar(250);
    R['PATCH publica no bus com o tenantId da franquia'] = recebidas.includes(T);

    zerar();
    await patch(`/geofences/${cid}/toggle-active`, master.token, {});
    await esperar(250);
    R['TOGGLE publica no bus'] = recebidas.includes(T);

    zerar();
    const dup = await post(`/geofences/${cid}/duplicate`, master.token, {});
    await esperar(250);
    R['DUPLICATE publica no bus'] = recebidas.includes(T);
    await del(`/geofences/${dup.body?.data?.id}`, master.token);

    zerar();
    await del(`/geofences/${cid}`, master.token);
    await esperar(250);
    R['DELETE publica no bus'] = recebidas.includes(T);

    // cerca de rede → invalidação GLOBAL ('*')
    zerar();
    const rede = await criarCerca(master.token, null, { cidadeId, nome: 'cache-rede' });
    await esperar(250);
    R["CREATE de cerca de REDE publica '*' (invalidação global)"] = recebidas.includes('*');
    await del(`/geofences/${rede.body?.data?.id}`, master.token);
    await esperar(200);

    // ─── 2. o backend consome o próprio canal (bus-in sobe junto de bus-out) ───
    const b1 = await busOps();
    R['MÉTRICA: geofence_cache_ops_total{op="bus-out"} subiu (backend publicou)'] = b1.out > b0.out;
    R['MÉTRICA: geofence_cache_ops_total{op="bus-in"} subiu (backend consumiu o próprio canal)'] = b1.in > b0.in;

    // ─── 3. efeito ponta-a-ponta: cache quente + nova cerca restritiva = bloqueio imediato ───
    const corridaBody = (over: Record<string, unknown> = {}) => ({
      tenantId: T, passageiroId: pax, categoriaId: cat,
      origemEndereco: 'O', destinoEndereco: 'D',
      origemLat: PONTO_DENTRO.lat, origemLng: PONTO_DENTRO.lng,
      destinoLat: PONTO_FORA.lat, destinoLng: PONTO_FORA.lng,
      pagamentoMetodo: 'DINHEIRO', ...over,
    });
    // aquece o cache do motor de regras (sem cerca restritiva → passa)
    const quente = await post('/corridas', master.token, corridaBody());
    R['SETUP: 1ª corrida passa (cache do motor de regras aquecido)'] = [200, 201].includes(quente.status);
    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [T]);

    // cria cerca restritiva AGORA — a invalidação via bus tem que valer na hora
    await criarCerca(master.token, T, { cidadeId, nome: 'trava', regras: { ...REGRAS_LIVRES, permitirEmbarque: false } });
    await esperar(300);
    const bloqueada = await post('/corridas', master.token, corridaBody());
    R['E2E: cerca restritiva criada com o cache QUENTE bloqueia a PRÓXIMA corrida na hora (409, sem esperar o TTL)'] =
      bloqueada.status === 409;
    R['E2E: nenhuma corrida foi criada'] =
      Number((await db.query(`SELECT count(*)::int n FROM corridas WHERE tenant_id=$1`, [T]))[0].n) === 0;

    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [T]);
    await limparTenant(db, [T]);
  } finally {
    await sub.quit().catch(() => undefined);
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
