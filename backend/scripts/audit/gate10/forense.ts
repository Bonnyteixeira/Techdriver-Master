/* eslint-disable no-console */
/**
 * GATE 10 — Analytics · forense de consistência de BI.
 * Semeia 3 tenants com formas de dado diferentes (só canceladas, só finalizadas,
 * misto, vazio), consulta TODOS os endpoints como Matriz (rede) e como cada
 * franquia, e verifica um lote de invariantes: nenhum KPI negativo, nenhuma
 * taxa fora de [0,100], nenhuma avaliação fora de [0,5], nenhum NaN/Infinity,
 * Σ dos status == total, ranking monotônico, toBarData respeita o teto,
 * heatmap != negativo. API + Postgres reais.
 */
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../../../src/database/typeorm.config';
import { randomUUID } from 'crypto';

const API = process.env.API || 'http://localhost:3001/api/v1';
const H = (t: string) => ({ authorization: `Bearer ${t}` });
const get = async (p: string, t: string) => {
  const r = await fetch(`${API}${p}`, { headers: H(t) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const PW = 'G10Forense!2026';

// varre recursivamente qualquer número inválido
function numerosInvalidos(obj: unknown, path = ''): string[] {
  const bad: string[] = [];
  const walk = (v: unknown, p: string) => {
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) bad.push(`${p}=${v}`);
    } else if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, `${p}[${i}]`));
    } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
    }
  };
  walk(obj, path);
  return bad;
}

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const R: Record<string, boolean> = {};
  const ok = (k: string, v: boolean) => { R[k] = v; };

  const tenants = [
    { id: randomUUID(), nome: 'F-Misto', perfil: 'misto' as const },
    { id: randomUUID(), nome: 'F-SoCancel', perfil: 'cancel' as const },
    { id: randomUUID(), nome: 'F-Vazio', perfil: 'vazio' as const },
  ];
  const masterId = randomUUID(), eMaster = `g10fmaster-${masterId.slice(0, 8)}@x.test`;
  const users: { id: string; email: string; tid: string }[] = [];

  const seedUser = async (id: string, email: string, role: string, tid: string | null) => {
    const h = await argon2.hash(PW, { type: argon2.argon2id });
    await db.query(`INSERT INTO users (id,tenant_id,name,email,password_hash,role,status,mfa_enabled,created_at,updated_at)
      VALUES ($1,$2,'G10F',$3,$4,$5,'ATIVO',false,now(),now())`, [id, tid, email, h, role]);
  };
  const login = async (email: string) => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PW }) });
    const d = (await r.json() as any)?.data;
    if (d?.access_token) return d.access_token as string;
    if (!d?.tempToken) return undefined;
    const s = await (await fetch(`${API}/auth/mfa/setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken }) })).json() as any;
    const speakeasy = await import('speakeasy');
    const code = speakeasy.totp({ secret: s?.data?.secret, encoding: 'base32' });
    const f = await (await fetch(`${API}/auth/mfa/verify-setup-token`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tempToken: d.tempToken, code }) })).json() as any;
    return f?.data?.access_token as string | undefined;
  };

  const seedCorrida = async (tid: string, mot: string, pax: string, finalizada: boolean, i: number) => {
    const cid = randomUUID();
    await db.query(
      `INSERT INTO corridas (id,tenant_id,passageiro_id,motorista_id,status,origem_endereco,destino_endereco,
         origem_lat,origem_lng,valor_total,valor_motorista,distancia_km,duracao_minutos,pagamento_metodo,pagamento_status,
         created_at,updated_at,aceito_at,finalizado_at,cancelamento_motivo)
       VALUES ($1,$2,$3,$4,$5::corridas_status_enum,'A','B',-23.5,-46.6,$6,$7,$8,$9,'PIX','PENDENTE',
         now() - ($10||' hours')::interval, now(),
         now() - ($10||' hours')::interval + interval '2 min',
         CASE WHEN $11 THEN now() - ($10||' hours')::interval + interval '15 min' ELSE NULL END,
         CASE WHEN $11 THEN NULL ELSE 'PASSAGEIRO_CANCELOU'::corridas_cancelamento_motivo_enum END)`,
      [cid, tid, pax, mot, finalizada ? 'FINALIZADA' : 'CANCELADA', finalizada ? 90 : 0, finalizada ? 60 : 0,
       finalizada ? 4 : 0, finalizada ? 12 : 0, String(i % 24), finalizada],
    );
    if (finalizada) {
      await db.query(
        `INSERT INTO payments (id,tenant_id,ride_id,passenger_id,driver_id,amount,driver_amount,platform_fee,status,method,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,90,72,18,'APROVADO','PIX',now(),now())`, [randomUUID(), tid, cid, pax, mot]);
    }
  };

  try {
    await seedUser(masterId, eMaster, 'MASTER_ADMIN', null);
    for (const t of tenants) {
      await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,city,state,created_at,updated_at)
        VALUES ($1,$2,$3,$4,'ATIVO',$5,'SP',now(),now())`, [t.id, t.nome, `g10f-${t.id.slice(0, 8)}`, `${t.id.slice(0, 6)}@x.test`, t.nome]);
      const uid = randomUUID(), email = `g10f-${t.id.slice(0, 8)}@x.test`;
      await seedUser(uid, email, 'TENANT_ADMIN', t.id);
      users.push({ id: uid, email, tid: t.id });
      if (t.perfil === 'vazio') continue;
      const mot = randomUUID(), pax = randomUUID();
      await db.query(`INSERT INTO motoristas (id,tenant_id,name,email,status,rating,created_at,updated_at)
        VALUES ($1,$2,'Mot',$3,'ATIVO',$4,now(),now())`, [mot, t.id, `m-${mot.slice(0, 8)}@x.test`, t.perfil === 'cancel' ? 3.2 : 4.8]);
      await db.query(`INSERT INTO passageiros (id,tenant_id,name,email,status,created_at,updated_at)
        VALUES ($1,$2,'Pax',$3,'ATIVO',now(),now())`, [pax, t.id, `p-${pax.slice(0, 8)}@x.test`]);
      const n = t.perfil === 'cancel' ? 8 : 25;
      for (let i = 0; i < n; i++) await seedCorrida(t.id, mot, pax, t.perfil === 'cancel' ? false : i % 4 !== 0, i);
    }

    const tkM = await login(eMaster);
    if (!tkM) throw new Error('sem token master');
    const tks: Record<string, string> = {};
    for (const u of users) { const tk = await login(u.email); if (tk) tks[u.tid] = tk; }

    // ── coleta: rede + cada franquia ────────────────────────────────────
    const escopos: { nome: string; tk: string; q: string }[] = [
      { nome: 'REDE', tk: tkM, q: '' },
      ...tenants.map((t) => ({ nome: t.nome, tk: tks[t.id] ?? tkM, q: `?tenantId=${t.id}` })),
    ];

    for (const e of escopos) {
      const [exec, oper, corr, mot, pax, fin] = await Promise.all([
        get('/analytics/executivo' + e.q, e.tk),
        get('/analytics/operacional' + e.q, e.tk),
        get('/analytics/corridas' + e.q, e.tk),
        get('/analytics/motoristas' + e.q, e.tk),
        get('/analytics/passageiros' + e.q, e.tk),
        get('/analytics/financeiro' + e.q, e.tk),
      ]);
      const all = { exec: exec.body?.data, oper: oper.body?.data, corr: corr.body?.data, mot: mot.body?.data, pax: pax.body?.data, fin: fin.body?.data };

      ok(`[${e.nome}] todos os endpoints → 200`, [exec, oper, corr, mot, pax, fin].every((x) => x.status === 200));
      ok(`[${e.nome}] nenhum número NaN/Infinity em nenhuma resposta`, numerosInvalidos(all).length === 0);

      const d = all.exec;
      ok(`[${e.nome}] executivo: nenhum KPI negativo`,
        d.corridasHoje >= 0 && d.corridasMes >= 0 && d.motoristasAtivos >= 0 && d.passageirosAtivos >= 0
        && d.receitaBruta >= 0 && d.receitaLiquida >= 0 && d.ticketMedio >= 0 && d.tempoMedioEspera >= 0 && d.tempoMedioCorrida >= 0);
      ok(`[${e.nome}] executivo: taxas em [0,100]`,
        d.taxaAceitacao >= 0 && d.taxaAceitacao <= 100 && d.taxaCancelamento >= 0 && d.taxaCancelamento <= 100);
      // "aceita" = corrida que passou da fase de busca (mesma definição do
      // Operacional). Toda CANCELADA pós-busca conta como aceita → cancelamento
      // nunca pode ser maior que aceitação.
      ok(`[${e.nome}] executivo: taxaCancelamento ≤ taxaAceitacao (consistência da definição)`,
        d.taxaCancelamento <= d.taxaAceitacao + 0.001);
      ok(`[${e.nome}] executivo: receitaLiquida ≤ receitaBruta`, d.receitaLiquida <= d.receitaBruta + 0.001);
      ok(`[${e.nome}] executivo: nenhuma série de barra passa do teto (24/14/8/6)`,
        d.corridasPorHora.length <= 24 && d.corridasPorDia.length <= 14 && d.receitaPorDia.length <= 14
        && d.receitaPorCidade.length <= 8 && d.receitaPorFranquia.length <= 8 && d.formasPagamento.length <= 6);
      ok(`[${e.nome}] executivo: toda barra tem value ≥ 0 e finito`,
        [...d.corridasPorHora, ...d.corridasPorDia, ...d.receitaPorDia, ...d.formasPagamento].every((b: any) => Number.isFinite(b.value) && b.value >= 0));

      const o = all.oper;
      ok(`[${e.nome}] operacional: Σ fluxoOperacional == solicitadas (total)`,
        o.fluxoOperacional.reduce((s: number, b: any) => s + Number(b.value), 0) === o.solicitadas || o.solicitadas === 0);
      ok(`[${e.nome}] operacional: concluidas + canceladas ≤ solicitadas`, o.concluidas + o.canceladas <= o.solicitadas);
      ok(`[${e.nome}] operacional: aceitação por hora sempre em [0,100]`,
        o.aceitacaoPorHora.every((b: any) => b.value >= 0 && b.value <= 100));
      ok(`[${e.nome}] operacional: tempos ≥ 0`, o.tempoAtendimento >= 0 && o.tempoEspera >= 0 && o.tempoMedioViagem >= 0);

      const c = all.corr;
      ok(`[${e.nome}] corridas: concluidas + canceladas ≤ total`, c.concluidas + c.canceladas <= c.total);
      ok(`[${e.nome}] corridas: Σ porDiaSemana == total`,
        c.porDiaSemana.reduce((s: number, b: any) => s + Number(b.value), 0) === c.total);
      ok(`[${e.nome}] corridas: sempre 7 barras de dia da semana`, c.porDiaSemana.length === 7);

      const m = all.mot;
      ok(`[${e.nome}] motoristas: avaliacaoMedia em [0,5]`, m.avaliacaoMedia >= 0 && m.avaliacaoMedia <= 5);
      ok(`[${e.nome}] motoristas: ativos/inativos/online ≥ 0`, m.ativos >= 0 && m.inativos >= 0 && m.online >= 0);
      ok(`[${e.nome}] motoristas: toda avaliação do ranking em [0,5]`, m.topAvaliacoes.every((b: any) => b.value >= 0 && b.value <= 5));
      ok(`[${e.nome}] motoristas: faturamento do ranking ≥ 0`, m.topFaturamento.every((b: any) => b.value >= 0));

      const p = all.pax;
      ok(`[${e.nome}] passageiros: ativos/novos/inativos ≥ 0, ticketMedio ≥ 0`,
        p.ativos >= 0 && p.novosCadastros >= 0 && p.inativos >= 0 && p.ticketMedio >= 0);

      const dre = all.fin?.dre;
      ok(`[${e.nome}] financeiro: bloco dre presente e coerente`, !!dre
        && Number.isFinite(dre.receitaBrutaPlataforma) && Number.isFinite(dre.resultadoOperacional)
        && dre.impostos >= 0 && dre.despesas >= 0 && dre.custos >= 0);
      ok(`[${e.nome}] financeiro: receitaLiquida da DRE ≤ receitaBruta da plataforma`,
        dre.receitaLiquida <= dre.receitaBrutaPlataforma + 0.001);
    }

    // ── ranking / comparativos ────────────────────────────────────────
    const cmp = await get('/analytics/comparativos', tkM);
    const lin = cmp.body?.data as { nome: string; receita: number; corridas: number }[];
    ok('[REDE] comparativos: ordenado por receita desc (backend é a autoridade)',
      lin.every((r, i) => i === 0 || Number(lin[i - 1].receita) >= Number(r.receita)));
    ok('[REDE] comparativos: nenhum valor negativo', lin.every((r) => r.receita >= 0 && r.corridas >= 0));
    const fr = await get('/analytics/franquias', tkM);
    ok('[REDE] franquias: franquiasAtivas ≥ 3 (as 3 semeadas)', Number(fr.body?.data?.franquiasAtivas) >= 3);

    // ── heatmap ───────────────────────────────────────────────────────
    const hm = await get('/corridas/heatmap', tkM);
    const fqs = hm.body?.data?.franquias ?? [];
    ok('[REDE] heatmap: nenhuma contagem negativa e finalizadas+canceladas ≤ corridas',
      fqs.every((f: any) => f.corridas >= 0 && f.finalizadas >= 0 && f.canceladas >= 0 && f.finalizadas + f.canceladas <= f.corridas));
  } catch (e) {
    console.error(e);
    ok('execução sem exceção', false);
  } finally {
    for (const t of tenants) {
      await db.query(`DELETE FROM payments WHERE tenant_id=$1`, [t.id]).catch(() => {});
      await db.query(`DELETE FROM corridas WHERE tenant_id=$1`, [t.id]).catch(() => {});
      await db.query(`DELETE FROM motoristas WHERE tenant_id=$1`, [t.id]).catch(() => {});
      await db.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [t.id]).catch(() => {});
      await db.query(`DELETE FROM ai_logs WHERE tenant_id=$1`, [t.id]).catch(() => {});
    }
    await db.query(`DELETE FROM users WHERE email LIKE 'g10f%'`).catch(() => {});
    await db.query(`DELETE FROM tenants WHERE id = ANY($1)`, [tenants.map((t) => t.id)]).catch(() => {});
  }

  console.log(`\n${'═'.repeat(94)}\n  GATE 10 · ANALYTICS — FORENSE DE CONSISTÊNCIA DE BI\n${'═'.repeat(94)}`);
  let all = true;
  for (const [k, v] of Object.entries(R)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
  console.log('═'.repeat(94));
  console.log(`  ${all ? '🟢 0 KPI NEGATIVO · 0 TAXA FORA DE FAIXA · 0 NaN · Σ STATUS = TOTAL · RANKING MONOTÔNICO · HEATMAP ÍNTEGRO' : '❌ INCONSISTÊNCIA DETECTADA'}`);
  await AppDataSource.destroy().catch(() => {});
  process.exit(all ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
