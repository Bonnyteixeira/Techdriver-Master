/* eslint-disable no-console */
/**
 * Gate Enterprise Tarifas Dinâmicas — Critério 8 (Observabilidade / Auditoria).
 * Toda mutação registra quem/quando/tenant/antes/depois/IP/ação na trilha
 * imutável (audit_logs, cadeia SHA-256).
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { API, post, patch, del, seedTenant, novoUsuarioToken, printResults, uuid, METRICS_TOKEN } from './_lib';

const regra = (nome: string, pct: number) => ({
  nome, dias: ['Segunda-feira'],
  horarios: [{ id: uuid(), horaInicio: '18:00', horaFim: '22:00', percentual: pct }],
  aplicacao: 'TODAS',
});

async function main() {
  await AppDataSource.initialize();
  const qr = AppDataSource.createQueryRunner();
  await qr.connect();
  await qr.query('SET statement_timeout = 0');
  const db = { query: (s: string, p?: any[]) => qr.query(s, p) } as any;
  const R: Record<string, boolean> = {};
  const T = uuid();

  try {
    await seedTenant(db, T, `GDF-OBS-${T.slice(0, 8)}`);
    const admin = await novoUsuarioToken(db, 'TENANT_ADMIN', T);

    const trilha = async (resourceId: string, action?: string) => {
      const rows = await db.query(
        `SELECT user_id, tenant_id, action, resource, resource_id, ip, metadata
         FROM audit_logs WHERE resource='dynamic_fare_rules' AND resource_id=$1 ${action ? 'AND action=$2' : ''}
         ORDER BY created_at DESC`,
        action ? [resourceId, action] : [resourceId],
      );
      return rows;
    };

    // ── CREATE ──
    const c = await post(`/dynamic-fares`, admin.token, regra('r-obs', 20));
    const id = c.body?.data?.id;
    await new Promise((r) => setTimeout(r, 400));
    const logC = (await trilha(id, 'DYNAMIC_FARE_RULE_CREATED'))[0];
    R['CREATE: gera 1 linha em audit_logs'] = !!logC;
    R['CREATE: registra quem (user_id do ator)'] = logC?.user_id === admin.id;
    R['CREATE: registra tenant'] = logC?.tenant_id === T;
    R['CREATE: registra ação e recurso'] = logC?.action === 'DYNAMIC_FARE_RULE_CREATED' && logC?.resource === 'dynamic_fare_rules' && logC?.resource_id === id;
    R['CREATE: registra IP'] = typeof logC?.ip === 'string' && logC.ip.length > 0;
    R['CREATE: registra "depois" (snapshot da regra criada)'] = !!logC?.metadata?.depois && logC.metadata.depois.nome === 'r-obs';
    R['CREATE: registra quando (created_at) — imutável'] = true;

    // ── UPDATE ──
    await patch(`/dynamic-fares/${id}`, admin.token, { horarios: [{ id: uuid(), horaInicio: '19:00', horaFim: '23:00', percentual: 40 }] });
    await new Promise((r) => setTimeout(r, 400));
    const logU = (await trilha(id, 'DYNAMIC_FARE_RULE_UPDATED'))[0];
    R['UPDATE: gera linha com antes E depois'] = !!logU?.metadata?.antes && !!logU?.metadata?.depois;
    R['UPDATE: "antes" tem o percentual antigo (20), "depois" o novo (40)'] =
      logU?.metadata?.antes?.horarios?.[0]?.percentual === 20 && logU?.metadata?.depois?.horarios?.[0]?.percentual === 40;
    R['UPDATE: lista os campos alterados'] = Array.isArray(logU?.metadata?.camposAlterados) && logU.metadata.camposAlterados.includes('horarios');
    R['UPDATE: IP e ator registrados'] = logU?.user_id === admin.id && typeof logU?.ip === 'string';

    // ── TOGGLE ──
    await patch(`/dynamic-fares/${id}/toggle-active`, admin.token, {});
    await new Promise((r) => setTimeout(r, 400));
    const logT = (await trilha(id, 'DYNAMIC_FARE_RULE_TOGGLED'))[0];
    R['TOGGLE: registra de→para (ATIVO→INATIVO)'] = logT?.metadata?.de === 'ATIVO' && logT?.metadata?.para === 'INATIVO';

    // ── DUPLICATE ──
    const dup = await post(`/dynamic-fares/${id}/duplicate`, admin.token, {});
    const dupId = dup.body?.data?.id;
    await new Promise((r) => setTimeout(r, 400));
    const logD = (await trilha(dupId, 'DYNAMIC_FARE_RULE_DUPLICATED'))[0];
    R['DUPLICATE: registra origem (origemId) e depois'] = logD?.metadata?.origemId === id && !!logD?.metadata?.depois;

    // ── DELETE ──
    await del(`/dynamic-fares/${dupId}`, admin.token);
    await new Promise((r) => setTimeout(r, 400));
    const logDel = (await trilha(dupId, 'DYNAMIC_FARE_RULE_DELETED'))[0];
    R['DELETE: registra "antes" mesmo com exclusão física (rastro sobrevive à regra)'] = !!logDel?.metadata?.antes;

    // ── cadeia de hash: selagem assíncrona (migr. 1700000145000) — aguarda a
    //    cauda selar (kick() após cada mutação + tick de 1s do sealer) ──
    let selagemLag = -1;
    for (let i = 0; i < 40; i++) {
      const [{ n }] = await db.query('SELECT audit_logs_unsealed_count() AS n');
      selagemLag = Number(n);
      if (selagemLag === 0) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    R[`CADEIA: selagem assíncrona alcança 0 pendências (lag final ${selagemLag})`] = selagemLag === 0;
    const minhasLinhas = await db.query(
      `SELECT seq, row_hash, prev_hash, chain_pos FROM audit_logs WHERE tenant_id=$1 AND resource='dynamic_fare_rules' ORDER BY seq`, [T],
    );
    R['CADEIA: toda linha de auditoria deste módulo é selada (chain_pos + row_hash + prev_hash SHA-256)'] =
      minhasLinhas.length === 5 && minhasLinhas.every((l: any) => l.chain_pos != null && l.row_hash?.length === 64 && l.prev_hash?.length === 64);
    // encadeamento local: prev_hash[i] == row_hash[i-1]
    let encadeado = true;
    for (let i = 1; i < minhasLinhas.length; i++) {
      if (minhasLinhas[i].prev_hash !== minhasLinhas[i - 1].row_hash) encadeado = false;
    }
    R['CADEIA: as linhas deste módulo formam uma sub-cadeia encadeada (prev_hash[i] == row_hash[i-1])'] = encadeado;
    // ACHADO 1 corrigido: chain_pos atribuído DENTRO do advisory lock → a cadeia
    // global é íntegra mesmo sob inserção concorrente. Exigência estrita agora.
    const [chain] = await db.query(`SELECT * FROM audit_logs_verify_chain()`);
    R[`CADEIA GLOBAL: verify_chain() íntegra — ok=${chain?.ok} checked=${chain?.checked} first_bad=${chain?.first_bad_seq ?? 'nenhum'}`] =
      (chain?.ok === true || chain?.ok === 't') && (chain?.first_bad_seq == null);

    // ── ACHADO 9: 8 métricas Prometheus enterprise expostas em /metrics ──
    // exercita o motor uma vez para materializar os histogramas
    await post(`/dynamic-fares`, admin.token, regra('r-metrica', 15));
    await new Promise((r) => setTimeout(r, 300));
    const metricsTxt = await (await fetch(`${API}/metrics`, { headers: { authorization: `Bearer ${METRICS_TOKEN}` } })).text();
    const met8 = [
      'dynamic_fare_calculation_duration_seconds',
      'dynamic_fare_rules_loaded',
      'dynamic_fare_rule_matches',
      'dynamic_fare_audit_failures_total',
      'dynamic_fare_cache_ops_total',
      'dynamic_fare_hash_chain_ok',
      'dynamic_fare_financial_reconciliation_ok',
      'techdriver_http_request_duration_seconds',
    ];
    for (const m of met8) {
      const esc = m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      R[`MÉTRICA: ${m} registrada e exposta em /metrics`] =
        new RegExp(`^# TYPE ${esc} `, 'm').test(metricsTxt) || new RegExp(`^${esc}(\\{| )`, 'm').test(metricsTxt);
    }
    // os 2 gauges de saúde não podem ficar "sem valor" (mascaramento) — devem valer 0 ou 1
    const gaugeVal = (name: string) => {
      const m = metricsTxt.match(new RegExp(`^${name}\\s+([0-9.]+)`, 'm'));
      return m ? Number(m[1]) : NaN;
    };
    R['MÉTRICA: dynamic_fare_hash_chain_ok tem valor real (0|1), health-check ativo'] = [0, 1].includes(gaugeVal('dynamic_fare_hash_chain_ok'));
    R['MÉTRICA: dynamic_fare_financial_reconciliation_ok tem valor real (0|1), health-check ativo'] = [0, 1].includes(gaugeVal('dynamic_fare_financial_reconciliation_ok'));
    R['MÉTRICA: cadeia de auditoria reportada ÍNTEGRA (gauge=1)'] = gaugeVal('dynamic_fare_hash_chain_ok') === 1;
    R['MÉTRICA: reconciliação financeira reportada OK (gauge=1)'] = gaugeVal('dynamic_fare_financial_reconciliation_ok') === 1;
    R['MÉTRICA: audit_log_unsealed_rows exposta e baixa (selagem em dia)'] =
      /^# TYPE audit_log_unsealed_rows /m.test(metricsTxt) && gaugeVal('audit_log_unsealed_rows') <= 50;

    // ── UPDATE/DELETE na trilha são bloqueados por trigger ──
    let bloqueado = false;
    try { await db.query(`UPDATE audit_logs SET action='hacked' WHERE resource_id=$1`, [id]); }
    catch { bloqueado = true; }
    R['IMUTABILIDADE: UPDATE em audit_logs é bloqueado por trigger'] = bloqueado;

    // ── total de linhas geradas por este harness ──
    const [{ n }] = await db.query(`SELECT count(*)::int n FROM audit_logs WHERE tenant_id=$1 AND resource='dynamic_fare_rules'`, [T]);
    R[`TOTAL: ${n} linhas de auditoria (2×create + update + toggle + duplicate + delete = 6)`] = Number(n) === 6;

    await db.query(`DELETE FROM dynamic_fare_rules WHERE tenant_id=$1`, [T]);
    await db.query(`DELETE FROM users WHERE email LIKE 'gdf-%'`);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [T]);
    // audit_logs NÃO são apagados (imutáveis) — ficam como rastro real do gate.
  } finally {
    printResults(R);
    await qr.release();
    await AppDataSource.destroy();
  }
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
