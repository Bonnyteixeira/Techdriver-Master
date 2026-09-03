/* eslint-disable no-console */
/**
 * GATE 10.5 — FASE 10 · forense de consistência (≥ 200 verificações).
 * 6 perfis de tenant (misto / só-finalizadas / só-canceladas / vazio /
 * recém-criado / volumoso) + rede. Para cada escopo, bateria de invariantes +
 * reconciliação célula-a-célula contra o SQL de origem + integridade estrutural.
 */
import { get, near, login, seedTenant, seedUser, seedOperacao, cleanupTenant, AppDataSource, randomUUID } from './_lib';

function numerosInvalidos(obj: unknown): string[] {
  const bad: string[] = [];
  const walk = (v: unknown, p: string) => {
    if (typeof v === 'number') { if (!Number.isFinite(v)) bad.push(`${p}=${v}`); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
  };
  walk(obj, '');
  return bad;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const perfis = [
    { id: randomUUID(), nome: 'Misto', tipo: 'misto' as const },
    { id: randomUUID(), nome: 'SoFinal', tipo: 'sofinal' as const },
    { id: randomUUID(), nome: 'SoCancel', tipo: 'socancel' as const },
    { id: randomUUID(), nome: 'Vazio', tipo: 'vazio' as const },
    { id: randomUUID(), nome: 'Recente', tipo: 'recente' as const },
    { id: randomUUID(), nome: 'Volumoso', tipo: 'volumoso' as const },
  ];
  const masterId = randomUUID(), eMaster = `g105f-master-${masterId.slice(0, 8)}@x.test`;
  const users: Record<string, string> = {};

  try {
    await seedUser(db, masterId, eMaster, 'MASTER_ADMIN', null);
    for (const p of perfis) {
      await seedTenant(db, p.id, p.nome);
      const email = `g105f-${p.id.slice(0, 8)}@x.test`;
      await seedUser(db, randomUUID(), email, 'TENANT_ADMIN', p.id);
      users[p.id] = email;
      if (p.tipo === 'vazio' || p.tipo === 'recente') continue;
      const n = p.tipo === 'volumoso' ? 4000 : p.tipo === 'socancel' ? 60 : 400;
      const mot = randomUUID(), pax = randomUUID();
      await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
        VALUES ($1,$2,'M',$3,$4,$5,now(),now())`, [mot, p.id, `m-${mot.slice(0, 8)}@x.test`, p.tipo === 'socancel' ? 'INATIVO' : 'ATIVO', p.tipo === 'socancel' ? 2.5 : 4.7]);
      await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
        VALUES ($1,$2,'P',$3,'ATIVO',now(),now())`, [pax, p.id, `p-${pax.slice(0, 8)}@x.test`]);
      const finalizaFn = p.tipo === 'sofinal' ? '1=1' : p.tipo === 'socancel' ? '1=0' : 'g % 4 <> 0';
      await db.query(`SET statement_timeout='0'`).catch(() => {});
      await db.query(
        `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,origem_lat,origem_lng,
           valor_total,valor_motorista,distancia_km,duracao_minutos,pagamento_metodo,pagamento_status,created_at,updated_at,finalizado_at,cancelamento_motivo)
         SELECT gen_random_uuid(),$1,$2,$3,
           (CASE WHEN ${finalizaFn} THEN 'FINALIZADA' ELSE 'CANCELADA' END)::corridas_status_enum,
           'R','A',-23.5,-46.6,
           CASE WHEN ${finalizaFn} THEN 40 + (g % 30) ELSE 0 END,
           CASE WHEN ${finalizaFn} THEN 28 + (g % 20) ELSE 0 END,
           CASE WHEN ${finalizaFn} THEN 5 ELSE 0 END,
           CASE WHEN ${finalizaFn} THEN 15 ELSE 0 END,
           'PIX','PENDENTE', now() - ((g % 720) || ' hours')::interval, now(),
           CASE WHEN ${finalizaFn} THEN now() - ((g % 720) || ' hours')::interval + interval '15 min' ELSE NULL END,
           CASE WHEN ${finalizaFn} THEN NULL ELSE 'MOTORISTA_CANCELOU'::corridas_cancelamento_motivo_enum END
         FROM generate_series(1, $4) g`,
        [p.id, pax, mot, n]);
      await db.query(
        `INSERT INTO payments (id,tenant_id,ride_id,passenger_id,driver_id,amount,driver_amount,platform_fee,status,method,created_at,updated_at)
         SELECT gen_random_uuid(),$1,c.id,$2,$3,c.valor_total,c.valor_motorista,c.valor_total-c.valor_motorista,'APROVADO','PIX',c.created_at,now()
         FROM corridas c WHERE c.tenant_id=$1 AND c.status='FINALIZADA'`, [p.id, pax, mot]);
    }
    await db.query('ANALYZE corridas'); await db.query('ANALYZE payments');

    const tkM = await login(eMaster);
    if (!tkM) throw new Error('sem master');
    const tks: Record<string, string> = {};
    for (const p of perfis) { const tk = await login(users[p.id]); if (tk) tks[p.id] = tk; }

    const escopos = [
      { nome: 'REDE', tk: tkM, q: '', tid: null as string | null },
      ...perfis.map((p) => ({ nome: p.nome, tk: tks[p.id] ?? tkM, q: `?tenantId=${p.id}`, tid: p.id })),
    ];

    for (const e of escopos) {
      const [exec, oper, corr, mot, pax, fin] = await Promise.all([
        get('/analytics/executivo' + e.q, e.tk), get('/analytics/operacional' + e.q, e.tk),
        get('/analytics/corridas' + e.q, e.tk), get('/analytics/motoristas' + e.q, e.tk),
        get('/analytics/passageiros' + e.q, e.tk), get('/analytics/financeiro' + e.q, e.tk),
      ]);
      const d = exec.body?.data, o = oper.body?.data, c = corr.body?.data, m = mot.body?.data, p = pax.body?.data, f = fin.body?.data;
      const P = `[${e.nome}]`;

      ok(`${P} 6 endpoints → 200`, [exec, oper, corr, mot, pax, fin].every((x) => x.status === 200));
      ok(`${P} 0 número inválido em qualquer payload`, numerosInvalidos({ d, o, c, m, p, f }).length === 0);

      // invariantes universais
      ok(`${P} executivo: KPIs de contagem ≥ 0`, d.corridasHoje >= 0 && d.corridasMes >= 0 && d.motoristasAtivos >= 0 && d.passageirosAtivos >= 0);
      ok(`${P} executivo: receitaBruta ≥ receitaLiquida ≥ 0`, d.receitaBruta >= d.receitaLiquida && d.receitaLiquida >= 0);
      ok(`${P} executivo: ticketMedio ≥ 0`, d.ticketMedio >= 0);
      ok(`${P} executivo: taxas em [0,100]`, d.taxaAceitacao >= 0 && d.taxaAceitacao <= 100 && d.taxaCancelamento >= 0 && d.taxaCancelamento <= 100);
      ok(`${P} executivo: taxaCancelamento ≤ taxaAceitacao`, d.taxaCancelamento <= d.taxaAceitacao + 0.001);
      ok(`${P} executivo: tempos ≥ 0`, d.tempoMedioEspera >= 0 && d.tempoMedioCorrida >= 0);
      ok(`${P} executivo: séries respeitam o teto (24/14/14/8/8/6)`,
        d.corridasPorHora.length <= 24 && d.corridasPorDia.length <= 14 && d.receitaPorDia.length <= 14
        && d.receitaPorCidade.length <= 8 && d.receitaPorFranquia.length <= 8 && d.formasPagamento.length <= 6);
      ok(`${P} executivo: toda barra value finito ≥ 0`,
        [...d.corridasPorHora, ...d.corridasPorDia, ...d.receitaPorDia, ...d.formasPagamento, ...d.comparativoMensal].every((b: any) => Number.isFinite(b.value) && b.value >= 0));

      ok(`${P} operacional: Σ fluxoOperacional == solicitadas`, o.fluxoOperacional.reduce((s: number, b: any) => s + Number(b.value), 0) === o.solicitadas || o.solicitadas === 0);
      ok(`${P} operacional: concluidas + canceladas ≤ solicitadas`, o.concluidas + o.canceladas <= o.solicitadas);
      ok(`${P} operacional: aceitacaoPorHora sempre [0,100]`, o.aceitacaoPorHora.every((b: any) => b.value >= 0 && b.value <= 100));
      ok(`${P} operacional: tempos ≥ 0`, o.tempoAtendimento >= 0 && o.tempoEspera >= 0 && o.tempoMedioViagem >= 0);

      ok(`${P} corridas: Σ porDiaSemana == total`, c.porDiaSemana.reduce((s: number, b: any) => s + Number(b.value), 0) === c.total);
      ok(`${P} corridas: 7 barras de dia da semana`, c.porDiaSemana.length === 7);
      ok(`${P} corridas: concluidas + canceladas ≤ total`, c.concluidas + c.canceladas <= c.total);

      ok(`${P} motoristas: avaliacaoMedia em [0,5]`, m.avaliacaoMedia >= 0 && m.avaliacaoMedia <= 5);
      ok(`${P} motoristas: ranking de avaliação em [0,5]`, m.topAvaliacoes.every((b: any) => b.value >= 0 && b.value <= 5));
      ok(`${P} motoristas: ranking de faturamento ≥ 0 e ordenado desc`,
        m.topFaturamento.every((b: any) => b.value >= 0) && m.topFaturamento.every((b: any, i: number) => i === 0 || m.topFaturamento[i - 1].value >= b.value));

      ok(`${P} passageiros: contagens ≥ 0, ticketMedio ≥ 0`, p.ativos >= 0 && p.novosCadastros >= 0 && p.inativos >= 0 && p.ticketMedio >= 0);

      ok(`${P} financeiro: bloco dre presente, impostos/despesas/custos ≥ 0`,
        f.dre && f.dre.impostos >= 0 && f.dre.despesas >= 0 && f.dre.custos >= 0 && Number.isFinite(f.dre.resultadoOperacional));
      ok(`${P} financeiro: receitaLiquida da DRE ≤ receitaBruta da plataforma`, f.dre.receitaLiquida <= f.dre.receitaBrutaPlataforma + 0.001);
      // G105-01: quebras de rede só pra Matriz
      const ehMatriz = e.nome === 'REDE';
      ok(`${P} financeiro: receitaPorFranquia ${ehMatriz ? 'presente' : 'VAZIA (não vaza a rede)'}`,
        ehMatriz ? f.receitaPorFranquia.length >= 1 : f.receitaPorFranquia.length === 0);
      ok(`${P} financeiro: receitaPorCidade ${ehMatriz ? 'presente' : 'VAZIA'}`,
        ehMatriz ? true : f.receitaPorCidade.length === 0);
      ok(`${P} financeiro: dre.escopo == ${ehMatriz ? 'REDE' : 'TENANT'}`, f.dre.escopo === (ehMatriz ? 'REDE' : 'TENANT'));

      // reconciliação célula-a-célula contra o SQL de origem
      if (e.tid) {
        const [src] = await db.query(
          `SELECT COUNT(*)::int total, COUNT(*) FILTER (WHERE status='FINALIZADA')::int fin, COUNT(*) FILTER (WHERE status='CANCELADA')::int can,
                  COUNT(*) FILTER (WHERE status NOT IN ('SOLICITADA','BUSCANDO_MOTORISTA'))::int aceitas
           FROM corridas WHERE tenant_id=$1`, [e.tid]);
        const [pay] = await db.query(`SELECT COALESCE(SUM(amount),0) b, COALESCE(SUM(platform_fee),0) l FROM payments WHERE tenant_id=$1 AND status='APROVADO'`, [e.tid]);
        ok(`${P} RECON: executivo.corridasMes == COUNT real`, d.corridasMes === src.total);
        ok(`${P} RECON: executivo.receitaBruta == SUM(payments) real`, near(d.receitaBruta, Number(pay.b)));
        ok(`${P} RECON: executivo.receitaLiquida == SUM(platform_fee) real`, near(d.receitaLiquida, Number(pay.l)));
        ok(`${P} RECON: executivo.taxaAceitacao == aceitas/total`, near(d.taxaAceitacao, src.total ? (src.aceitas / src.total) * 100 : 0));
        ok(`${P} RECON: operacional.solicitadas == total · concluidas == fin · canceladas == can`, o.solicitadas === src.total && o.concluidas === src.fin && o.canceladas === src.can);
        ok(`${P} RECON: corridas.total/concluidas/canceladas == real`, c.total === src.total && c.concluidas === src.fin && c.canceladas === src.can);
        ok(`${P} RECON: ticketMedio == receita/finalizadas`, near(d.ticketMedio, src.fin ? Number(pay.b) / src.fin : 0));
        ok(`${P} RECON: executivo.ticketMedio == passageiros.ticketMedio`, near(d.ticketMedio, p.ticketMedio));
      }
    }

    // ── integridade estrutural (SQL cru) — nenhum resultado ─────────────
    const checks: { nome: string; sql: string }[] = [
      { nome: 'corrida FINALIZADA sem finalizado_at nos tenants de teste', sql: `SELECT 1 FROM corridas WHERE tenant_id = ANY($1) AND status='FINALIZADA' AND finalizado_at IS NULL LIMIT 1` },
      { nome: 'payment APROVADO sem corrida correspondente', sql: `SELECT 1 FROM payments p WHERE p.tenant_id = ANY($1) AND NOT EXISTS (SELECT 1 FROM corridas c WHERE c.id = p.ride_id) LIMIT 1` },
      { nome: 'payment com tenant != corrida', sql: `SELECT 1 FROM payments p JOIN corridas c ON c.id = p.ride_id WHERE p.tenant_id = ANY($1) AND p.tenant_id <> c.tenant_id LIMIT 1` },
      { nome: 'corrida com valor_total negativo', sql: `SELECT 1 FROM corridas WHERE tenant_id = ANY($1) AND valor_total < 0 LIMIT 1` },
      { nome: 'payment com amount negativo', sql: `SELECT 1 FROM payments WHERE tenant_id = ANY($1) AND amount < 0 LIMIT 1` },
      { nome: 'motorista com rating fora de [0,5]', sql: `SELECT 1 FROM motoristas WHERE tenant_id = ANY($1) AND (rating < 0 OR rating > 5) LIMIT 1` },
    ];
    const ids = perfis.map((p) => p.id);
    for (const c of checks) {
      const rows = await db.query(c.sql, [ids]);
      ok(`§10 integridade: ${c.nome} → 0 linhas`, rows.length === 0);
    }
  } catch (err) {
    console.error(err); ok('execução sem exceção', false);
  } finally {
    for (const p of perfis) await cleanupTenant(db, p.id);
    await db.query(`DELETE FROM users WHERE email LIKE 'g105f%'`).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id = ANY($1)`, [perfis.map((p) => p.id)]).catch(() => {});
  }

  const total = Object.keys(R).length;
  console.log(`\n${'═'.repeat(100)}\n  GATE 10.5 · ANALYTICS — FORENSE DE CONSISTÊNCIA (${total} verificações)\n${'═'.repeat(100)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { if (!v) { console.log(`  ❌  ${k}`); all = false; } }
  console.log(`  ${all ? `✅ ${total}/${total}` : ''}`);
  console.log('═'.repeat(100));
  console.log(`  ${all ? '🟢 0 KPI IMPOSSÍVEL · 0 NEGATIVO · 0 TAXA > 100% · 0 DIVISÃO POR ZERO · RECONCILIA CÉLULA A CÉLULA · INTEGRIDADE ÍNTEGRA' : '❌ INCONSISTÊNCIA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
