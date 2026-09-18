/* eslint-disable no-console */
/**
 * Gate Cercas Geográficas — Critério 9 (Auditoria) + Critério 12 (Observabilidade).
 * Toda mutação → linha imutável em audit_logs (quem/quando/tenant/ip/antes/depois/
 * campos alterados), encadeamento SHA-256, cadeia global íntegra. Métricas Prometheus.
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid, METRICS_TOKEN } from './_lib';
import { seedCidade, criarCerca, REGRAS_LIVRES, AUDIT_TAG } from './_geo';

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const T = uuid();

  try {
    await seedTenant(db, T, `GEO-OBS-${T.slice(0, 8)}`);
    const admin = await novoUsuarioToken(db, 'TENANT_ADMIN', T);
    const cidadeId = await seedCidade(db, T);

    const trilha = (resourceId: string, action?: string) => db.query(
      `SELECT user_id, tenant_id, action, resource, resource_id, ip, metadata
       FROM audit_logs WHERE resource='geofence' AND resource_id=$1 ${action ? 'AND action=$2' : ''} ORDER BY created_at DESC`,
      action ? [resourceId, action] : [resourceId],
    );
    const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // ── CREATE ──
    const c = await criarCerca(admin.token, null, { cidadeId, nome: 'obs' });
    const id = c.body?.data?.id;
    await espera(400);
    const logC = (await trilha(id, 'GEOFENCE_CRIACAO'))[0];
    R['CREATE: gera 1 linha GEOFENCE_CRIACAO'] = !!logC;
    R['CREATE: registra quem (user_id do ator)'] = logC?.user_id === admin.id;
    R['CREATE: registra tenant'] = logC?.tenant_id === T;
    R['CREATE: registra IP'] = typeof logC?.ip === 'string' && logC.ip.length > 0;
    R['CREATE: registra "depois" (snapshot da cerca criada)'] = logC?.metadata?.depois?.nome === 'obs';

    // ── UPDATE ──
    await patch(`/geofences/${id}`, admin.token, { nome: 'obs-v2', cor: '#AABBCC' });
    await espera(400);
    const logU = (await trilha(id, 'GEOFENCE_EDICAO'))[0];
    R['UPDATE: linha com antes E depois'] = !!logU?.metadata?.antes && !!logU?.metadata?.depois;
    R['UPDATE: "antes".nome = obs, "depois".nome = obs-v2'] = logU?.metadata?.antes?.nome === 'obs' && logU?.metadata?.depois?.nome === 'obs-v2';
    R['UPDATE: lista camposAlterados (nome, cor)'] = Array.isArray(logU?.metadata?.camposAlterados) &&
      logU.metadata.camposAlterados.includes('nome') && logU.metadata.camposAlterados.includes('cor');

    // ── TOGGLE ──
    await patch(`/geofences/${id}/toggle-active`, admin.token, {});
    await espera(400);
    const logT = (await trilha(id, 'GEOFENCE_DESATIVACAO'))[0];
    R['TOGGLE: GEOFENCE_DESATIVACAO registra de→para (Ativa→Inativa)'] = logT?.metadata?.de === 'Ativa' && logT?.metadata?.para === 'Inativa';
    await patch(`/geofences/${id}/toggle-active`, admin.token, {});
    await espera(400);
    R['TOGGLE: GEOFENCE_ATIVACAO registrado no retorno'] = !!(await trilha(id, 'GEOFENCE_ATIVACAO'))[0];

    // ── DUPLICATE ──
    const dup = await post(`/geofences/${id}/duplicate`, admin.token, {});
    const dupId = dup.body?.data?.id;
    await espera(400);
    const logD = (await trilha(dupId, 'GEOFENCE_DUPLICACAO'))[0];
    R['DUPLICATE: registra origemId e snapshot'] = logD?.metadata?.origemId === id && !!logD?.metadata?.depois;

    // ── DELETE ──
    await del(`/geofences/${dupId}`, admin.token);
    await espera(400);
    const logDel = (await trilha(dupId, 'GEOFENCE_EXCLUSAO'))[0];
    R['DELETE: registra "antes" mesmo com exclusão física (rastro sobrevive)'] = !!logDel?.metadata?.antes;

    // ── Selagem assíncrona alcança 0 ──
    let lag = -1;
    for (let i = 0; i < 40; i++) {
      lag = Number((await db.query('SELECT audit_logs_unsealed_count() AS n'))[0].n);
      if (lag === 0) break;
      await espera(250);
    }
    R[`CADEIA: selagem assíncrona alcança 0 pendências (lag final ${lag})`] = lag === 0;

    // ── Sub-cadeia do módulo encadeada ──
    const linhas = await db.query(
      `SELECT seq, row_hash, prev_hash, chain_pos FROM audit_logs WHERE tenant_id=$1 AND resource='geofence' ORDER BY chain_pos`, [T],
    );
    R['CADEIA: toda linha do módulo selada (chain_pos + row_hash + prev_hash SHA-256 64 hex)'] =
      linhas.length >= 6 && linhas.every((l: any) => l.chain_pos != null && l.row_hash?.length === 64 && l.prev_hash?.length === 64);
    let encadeado = true;
    for (let i = 1; i < linhas.length; i++) if (linhas[i].prev_hash !== linhas[i - 1].row_hash) encadeado = false;
    R['CADEIA: sub-cadeia do módulo encadeada (prev_hash[i] == row_hash[i-1])'] = encadeado;

    // ── Cadeia GLOBAL íntegra ──
    const [chain] = await db.query('SELECT * FROM audit_logs_verify_chain()');
    R[`CADEIA GLOBAL: verify_chain() íntegra — ok=${chain?.ok} checked=${chain?.checked}`] =
      (chain?.ok === true || chain?.ok === 't') && chain?.first_bad_seq == null;

    // ── Imutabilidade ──
    let bloqueado = false;
    try { await db.query(`UPDATE audit_logs SET action='hacked' WHERE resource_id=$1`, [id]); } catch { bloqueado = true; }
    R['IMUTABILIDADE: UPDATE em audit_logs bloqueado por trigger'] = bloqueado;
    let delBloq = false;
    try { await db.query(`DELETE FROM audit_logs WHERE resource_id=$1`, [id]); } catch { delBloq = true; }
    R['IMUTABILIDADE: DELETE em audit_logs bloqueado por trigger'] = delBloq;

    // ── Métricas Prometheus do módulo ──
    // exercita o motor de regras uma vez (cria uma cerca restritiva e tenta uma corrida — 409)
    await criarCerca(admin.token, null, { cidadeId, nome: 'metric', regras: { ...REGRAS_LIVRES, permitirEmbarque: false } });
    await espera(300);
    const metricsTxt = await (await fetch(`${API}/metrics`, { headers: { authorization: `Bearer ${METRICS_TOKEN}` } })).text();
    const esperadas = [
      'geofence_rule_evaluation_duration_seconds',
      'geofence_rules_loaded',
      'geofence_action_blocked_total',
      'geofence_cache_ops_total',
      'geofence_mutations_total',
      'audit_log_unsealed_rows',
    ];
    for (const m of esperadas) {
      const esc = m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      R[`MÉTRICA: ${m} exposta em /metrics`] =
        new RegExp(`^# TYPE ${esc} `, 'm').test(metricsTxt) || new RegExp(`^${esc}(\\{| )`, 'm').test(metricsTxt);
    }
    R['MÉTRICA: geofence_mutations_total tem contagem > 0 (as mutações deste harness)'] =
      /geofence_mutations_total\{action="GEOFENCE_CRIACAO"\}\s+[1-9]/.test(metricsTxt);
    R['MÉTRICA: audit_log_unsealed_rows exposta e baixa'] =
      /^# TYPE audit_log_unsealed_rows /m.test(metricsTxt) && (Number((metricsTxt.match(/^audit_log_unsealed_rows\s+([0-9.]+)/m) || [])[1]) || 0) <= 50;

    await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM geofences WHERE tenant_id=$1 OR (tenant_id IS NULL AND descricao=$2)`, [T, AUDIT_TAG]);
    await db.query(`DELETE FROM cities WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM users WHERE email LIKE 'gdf-%'`);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]);
    // audit_logs NÃO são apagados (imutáveis).
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
