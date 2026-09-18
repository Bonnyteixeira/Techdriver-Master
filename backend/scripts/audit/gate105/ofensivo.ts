/* eslint-disable no-console */
/**
 * GATE 10.5 — Analytics · Enterprise Final Audit.
 * FASE 1 (tenant escaping: null/undefined/''/nil-uuid), FASE 5 (LGPD — 0 PII no
 * payload), FASE 8 (request-id), FASE 9 (IA casos extremos), FASE 12 (injeção),
 * + regressão do vazamento G105-01 (/analytics/financeiro rede→franquia).
 */
import { API, get, near, PW, AppDataSource, randomUUID, seedTenant, seedUser, login, seedOperacao, cleanupTenant } from './_lib';

const PII_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b|\b\d{11}\b|@[a-z0-9.-]+\.[a-z]{2,}|\+?55\s?\d{2}\s?9?\d{4}-?\d{4}|\bRua\b|\bAvenida\b|\bAv\.\b|password_hash|mfa_secret|cnh|rg_numero/i;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const A = randomUUID(), B = randomUUID(), vazio = randomUUID();
  const eA = `g105a-${A.slice(0, 8)}@x.test`, eB = `g105b-${B.slice(0, 8)}@x.test`, eV = `g105v-${vazio.slice(0, 8)}@x.test`;
  const masterId = randomUUID(), eMaster = `g105m-${masterId.slice(0, 8)}@x.test`;

  try {
    await seedTenant(db, A, 'Alfa'); await seedTenant(db, B, 'Bravo'); await seedTenant(db, vazio, 'Vazio');
    await seedUser(db, randomUUID(), eA, 'TENANT_ADMIN', A);
    await seedUser(db, randomUUID(), eB, 'TENANT_ADMIN', B);
    await seedUser(db, randomUUID(), eV, 'TENANT_ADMIN', vazio);
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    await seedOperacao(db, A, 300, 90);
    await seedOperacao(db, B, 120, 90);

    const tkA = await login(eA), tkB = await login(eB), tkV = await login(eV), tkM = await login(eMaster);
    if (!tkA || !tkB || !tkV || !tkM) throw new Error('login falhou');

    /* ═══ FASE 1 · TENANT ESCAPING ═══ */
    const escapes = ['', 'null', 'undefined', "''", '00000000-0000-0000-0000-000000000000'];
    const bOwn = (await get('/analytics/executivo', tkB)).body?.data;
    for (const e of escapes) {
      const r = await get(`/analytics/executivo?tenantId=${encodeURIComponent(e)}`, tkB);
      // franquia: ou 400 (não-uuid), ou dados de B (query ignorada) — NUNCA de A, NUNCA rede
      const seguro = r.status === 400
        || (r.status === 200 && r.body?.data?.receitaBruta === bOwn?.receitaBruta && r.body?.data?.corridasMes === bOwn?.corridasMes);
      ok(`§1 escaping: franquia ?tenantId=${e || '(vazio)'} → nunca vaza A nem cai pra rede (status ${r.status})`, seguro);
    }
    // Matriz com nil-uuid → 0 linhas, NÃO a rede inteira
    const nilM = await get('/analytics/executivo?tenantId=00000000-0000-0000-0000-000000000000', tkM);
    const redeM = (await get('/analytics/executivo', tkM)).body?.data;
    ok('§1 escaping: Matriz ?tenantId=<nil-uuid> → 0 corridas (não a rede inteira)',
      nilM.status === 200 && nilM.body?.data?.corridasMes === 0 && redeM.corridasMes > 0);

    /* ═══ FASE 12 · INJEÇÃO ═══ */
    const payloads = ["' OR '1'='1", "'; DROP TABLE corridas;--", '1 UNION SELECT * FROM users', '{"$ne":null}', '<script>alert(1)</script>', '../../etc/passwd', 'A'.repeat(5000)];
    let injOk = true;
    for (const p of payloads) {
      const r = await get(`/analytics/executivo?tenantId=${encodeURIComponent(p)}`, tkM);
      if (![200, 400, 422].includes(r.status)) injOk = false;
    }
    ok('§12 injeção: SQLi/JSON/XSS/path-traversal/oversize em ?tenantId → 4xx tratado, nunca 500, tabela intacta', injOk);
    const [{ c }] = await db.query(`SELECT COUNT(*)::int c FROM corridas WHERE tenant_id=$1`, [A]);
    ok('§12 injeção: corridas de A intactas após a bateria (nenhum DROP/DELETE surtiu efeito)', c === 300);

    /* ═══ G105-01 · VAZAMENTO /analytics/financeiro ═══ */
    const finFranq = (await get('/analytics/financeiro', tkA)).body?.data;
    const finMatriz = (await get('/analytics/financeiro', tkM)).body?.data;
    ok('§1 VAZAMENTO (G105-01): franquia NÃO recebe receitaPorFranquia da rede (array vazio)',
      Array.isArray(finFranq?.receitaPorFranquia) && finFranq.receitaPorFranquia.length === 0);
    ok('§1 VAZAMENTO (G105-01): franquia NÃO recebe receitaPorCidade da rede (array vazio)',
      Array.isArray(finFranq?.receitaPorCidade) && finFranq.receitaPorCidade.length === 0);
    ok('§1 VAZAMENTO (G105-01): franquia forçando ?tenantId=<B> também não recebe as quebras de rede',
      (await get('/analytics/financeiro?tenantId=' + B, tkA)).body?.data?.receitaPorFranquia?.length === 0);
    ok('§1 VAZAMENTO (G105-01): Matriz continua vendo as quebras de rede (regressão)',
      Array.isArray(finMatriz?.receitaPorFranquia) && finMatriz.receitaPorFranquia.length >= 2);
    ok('§1 VAZAMENTO (G105-01): o bloco `dre` da franquia é escopado (TENANT), não REDE',
      finFranq?.dre?.escopo === 'TENANT' && finMatriz?.dre?.escopo === 'REDE');

    /* ═══ FASE 5 · LGPD — 0 PII em nenhum payload ═══ */
    const rotas = ['executivo', 'operacional', 'financeiro', 'corridas', 'motoristas', 'passageiros'];
    for (const r of rotas) {
      for (const [nome, tk] of [['franquia', tkA], ['matriz', tkM]] as const) {
        const body = JSON.stringify((await get(`/analytics/${r}${nome === 'matriz' ? '' : ''}`, tk)).body);
        const achou = PII_RE.exec(body);
        ok(`§5 LGPD: /analytics/${r} (${nome}) — sem CPF/e-mail/telefone/endereço/hash no payload`, !achou);
      }
    }
    const insBody = JSON.stringify((await get('/ai/insights', tkA)).body);
    ok('§5 LGPD: /ai/insights — sem PII', !PII_RE.test(insBody));
    // motorista/passageiro aparecem SÓ por nome, em ranking tenant-scoped (interesse legítimo do gestor)
    const motData = (await get('/analytics/motoristas', tkA)).body?.data;
    ok('§5 LGPD: rankings de motorista trazem só `label`(nome)+`value` — nenhum campo de documento/contato',
      (motData?.topFaturamento ?? []).every((b: any) => Object.keys(b).sort().join(',') === 'color,label,value' || Object.keys(b).sort().join(',') === 'label,value'));

    /* ═══ FASE 8 · REQUEST-ID ═══ */
    const rr = await get('/analytics/executivo', tkA);
    const rid = rr.headers.get('x-request-id');
    ok('§8 obs: resposta traz header x-request-id (uuid)', !!rid && /^[0-9a-f-]{36}$/.test(rid));
    const echo = await fetch(`${API}/analytics/executivo`, { headers: { authorization: `Bearer ${tkA}`, 'x-request-id': 'edge-trace-abc123' } });
    ok('§8 obs: um x-request-id de borda válido é ecoado (correlação ponta a ponta)', echo.headers.get('x-request-id') === 'edge-trace-abc123');
    const err = await get('/analytics/executivo?tenantId=xyz', tkM);
    ok('§8 obs: corpo de erro 4xx inclui requestId (rastreável num ticket de suporte)', err.status === 400 && typeof err.body?.requestId === 'string' && err.body.requestId.length > 8);

    /* ═══ FASE 9 · IA CASOS EXTREMOS ═══ */
    const insV = (await get('/ai/insights', tkV)).body?.data;
    ok('§9 IA: tenant vazio → sem NaN/Infinity, receita/ticket/cancelamento = 0',
      insV?.corridas?.receitaTotal === 0 && insV?.corridas?.ticketMedio === 0 && insV?.corridas?.taxaCancelamento === 0
      && Number.isFinite(insV?.motoristas?.avaliacaoMedia));
    ok('§9 IA: tenant vazio → nenhum insight contraditório (lista vazia ou só avisos coerentes)',
      Array.isArray(insV?.insights) && !insV.insights.some((s: string) => /cancelamento|reativação/i.test(s)));

    // tenant "só canceladas" → taxaCancelamento alta, insight coerente, sem crash
    const soCancel = randomUUID(), eSC = `g105sc-${soCancel.slice(0, 8)}@x.test`;
    await seedTenant(db, soCancel, 'SoCancel');
    await seedUser(db, randomUUID(), eSC, 'TENANT_ADMIN', soCancel);
    const m2 = randomUUID(), p2 = randomUUID();
    await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at) VALUES ($1,$2,'M',$3,'INATIVO',2.0,now(),now())`, [m2, soCancel, `m2-${m2.slice(0, 8)}@x.test`]);
    await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at) VALUES ($1,$2,'P',$3,'ATIVO',now(),now())`, [p2, soCancel, `p2-${p2.slice(0, 8)}@x.test`]);
    await db.query(`INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,valor_total,pagamento_status,created_at,updated_at,cancelamento_motivo)
      SELECT gen_random_uuid(),$1,$2,$3,'CANCELADA','A','B',0,'PENDENTE',now(),now(),'PASSAGEIRO_CANCELOU'::corridas_cancelamento_motivo_enum FROM generate_series(1,20) g`, [soCancel, p2, m2]);
    const tkSC = await login(eSC);
    const insSC = tkSC ? (await get('/ai/insights', tkSC)).body?.data : null;
    ok('§9 IA: tenant só-canceladas → taxaCancelamento = 100, insight de "revise o fluxo de aceitação" coerente',
      insSC?.corridas?.taxaCancelamento === 100 && insSC.insights.some((s: string) => /aceita/i.test(s)));
    ok('§9 IA: tenant só-canceladas → receitaTotal 0, ticketMedio 0 (sem Infinity de 0/0)',
      insSC?.corridas?.receitaTotal === 0 && insSC?.corridas?.ticketMedio === 0 && Number.isFinite(insSC?.corridas?.ticketMedio));
    await cleanupTenant(db, soCancel);
    await db.query(`DELETE FROM users WHERE email=$1`, [eSC]);
    await db.query(`DELETE FROM tenants WHERE id=$1`, [soCancel]);

    /* consistência: financeiro.dre reconcilia com /controladoria/dre (regressão G10) */
    const now = new Date();
    const dreOf = await get(`/controladoria/dre?ano=${now.getFullYear()}&mes=${now.getMonth() + 1}&regime=competencia&tenantId=${A}`, tkA);
    if (dreOf.status === 200) {
      const finA = (await get('/analytics/financeiro?tenantId=' + A, tkA)).body?.data;
      ok('§2 RECON: financeiro.dre.resultadoOperacional == /controladoria/dre (R$ 0,00)', near(finA.dre.resultadoOperacional, dreOf.body.data.resultadoOperacional));
    }
  } catch (e) {
    console.error(e); ok('execução sem exceção', false);
  } finally {
    for (const t of [A, B, vazio]) await cleanupTenant(db, t);
    await db.query(`DELETE FROM users WHERE email LIKE 'g105%'`).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id = ANY($1)`, [[A, B, vazio]]).catch(() => {});
  }

  console.log(`\n${'═'.repeat(100)}\n  GATE 10.5 · ANALYTICS — OFENSIVO ENTERPRISE (tenant escaping · injeção · LGPD · obs · IA)\n${'═'.repeat(100)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(100));
  console.log(`  ${all ? '🟢 0 TENANT ESCAPE · 0 INJEÇÃO · 0 PII · REQUEST-ID RASTREÁVEL · IA COERENTE' : '❌ FALHA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
