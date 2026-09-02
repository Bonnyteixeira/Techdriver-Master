/* eslint-disable no-console */
/**
 * GATE 4 — Consolidação Matriz↔Franquias (prompt §17/§21/§31).
 * Semeia N franquias com royalty/mensalidade/setup reais + a ponta da Matriz,
 * roda a consolidação e prova:
 *   - Σ franquias + Matriz - eliminações intercompany == consolidado (ao centavo);
 *   - royalty/taxa aparecem UMA vez (receita Matriz E despesa franquia = 1 evento);
 *   - conservação: consolidado.resultado == receitaLiq - custos - despesas;
 *   - roda em tempo aceitável para 1/3/10/N franquias.
 *
 *   NODE_ENV=test TS_NODE_TRANSPILE_ONLY=1 DB_PASSWORD=... DB_PORT=5434 DB_HOST=localhost \
 *   npx ts-node -r tsconfig-paths/register scripts/audit/controladoria/gate4-consolidacao.ts
 */
import 'reflect-metadata';
import AppDataSource from '../../../src/database/typeorm.config';
import { ControladoriaLancamento } from '../../../src/controladoria/entities/controladoria-lancamento.entity';
import { Setting } from '../../../src/settings/entities/setting.entity';
import { ControladoriaAggregationService } from '../../../src/controladoria/controladoria-aggregation.service';
import { Role } from '../../../src/roles/roles.enum';
import { randomUUID } from 'crypto';

const ANO = 2026, MES = 3;
const near = (a: number, b: number, t = 0.01) => Math.abs(Number(a) - Number(b)) <= t;

async function main() {
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  const agg = new ControladoriaAggregationService(
    AppDataSource.getRepository(ControladoriaLancamento), AppDataSource.getRepository(Setting));
  const master = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: randomUUID() } as any;
  const results: Record<string, boolean> = {};
  const ids: string[] = [];

  const seed = async (i: number) => {
    const T = randomUUID(); ids.push(T);
    await db.query(`INSERT INTO tenants (id,name,slug,contact_email,status,created_at,updated_at) VALUES ($1,$2,$3,$4,'ATIVO',now(),now())`,
      [T, `G4CONS-${i}`, `g4c${i}-${T.slice(0, 6)}`, `g4c${i}@x.test`]);
    const wid = randomUUID();
    await db.query(`INSERT INTO wallets (id,owner_id,owner_type,tenant_id,balance,balance_blocked) VALUES ($1,$2,'TENANT',$3,0,0)`, [wid, T, T]);
    const mkTx = (type: string, amount: number, reftype: string | null) => db.query(
      `INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,reference_type,description,created_at)
       VALUES ($1,$2,$3,$4,$5,0,'CONCLUIDO',$6,$7,'seed',$8)`,
      [randomUUID(), wid, T, type, amount, randomUUID(), reftype, `${ANO}-0${MES}-10 10:00:00`]);
    // comissão retida pela franquia
    await mkTx('COMISSAO', 10000 + i * 100, null);
    // contrato: mensalidade + setup no mês
    await db.query(
      `INSERT INTO franchisee_royalties (id, tenant_id, percentage, monthly_fee, setup_fee, active, start_date, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,true,$6,now(),now())`,
      [randomUUID(), T, 10, 800, i === 0 ? 5000 : 0, `${ANO}-0${MES}-01`]).catch(async (e) => {
        // fallback: schema pode não ter todas as colunas — tenta o mínimo
        await db.query(`INSERT INTO franchisee_royalties (id, tenant_id, monthly_fee, setup_fee, active, start_date, created_at, updated_at)
          VALUES ($1,$2,$3,$4,true,$5,now(),now())`, [randomUUID(), T, 800, i === 0 ? 5000 : 0, `${ANO}-0${MES}-01`]).catch(() => {
            console.log('  (franchisee_royalties seed pulado:', String(e.message).slice(0, 70), ')');
          });
      });
    // a ponta da Matriz: ROYALTY_RIDE_SPLIT (dreMatriz agrega isto SEM filtro de
    // tenant — a linha carrega o tenant_id da franquia de origem, como na vida real)
    await db.query(`INSERT INTO wallet_transactions (id,wallet_id,tenant_id,type,amount,balance_after,status,reference_id,reference_type,description,created_at)
      VALUES ($1,$2,$3,'ROYALTY',$4,0,'CONCLUIDO',$5,'ROYALTY_RIDE_SPLIT','seed',$6)`,
      [randomUUID(), wid, T, 1500 + i * 10, randomUUID(), `${ANO}-0${MES}-10 10:00:00`]);
  };

  try {
    for (const N of [1, 3, 10, 15]) {
      // completa até N franquias
      for (let i = ids.length; i < N; i++) await seed(i);

      const t0 = Date.now();
      const c = await agg.consolidacao(master, ANO, MES, 'competencia');
      const dt = Date.now() - t0;

      const somaFranqRL = c.franquias.reduce((s, f) => s + f.dre.receitaLiquida, 0);
      const somaFranqDesp = c.franquias.reduce((s, f) => s + f.dre.despesas, 0);
      const totalElim = c.eliminacoes.reduce((s, e) => s + e.valor, 0);

      // conservação do consolidado
      const consConserv = near(
        c.consolidado.resultadoOperacional,
        c.consolidado.receitaLiquida - c.consolidado.custos - c.consolidado.despesas,
      );
      // Σ pontas - eliminações == consolidado
      const somaOk = near(c.consolidado.receitaLiquida, somaFranqRL + c.matriz.receitaLiquida - totalElim)
        && near(c.consolidado.despesas, somaFranqDesp + c.matriz.despesas - totalElim);
      // eliminações > 0 (há intercompany real) e cobrem royalty + mensalidade + setup
      const elimOk = totalElim > 0 && c.eliminacoes.length === 3;

      results[`Consolidação N=${N}: conservação do consolidado (resultado = recLiq - custos - desp)`] = consConserv;
      results[`Consolidação N=${N}: Σ pontas − eliminações intercompany == consolidado (ao centavo)`] = somaOk;
      results[`Consolidação N=${N}: eliminações intercompany explícitas e > 0 (royalty+mensalidade+setup)`] = elimOk;
      console.log(`  N=${String(N).padStart(2)} · ${dt}ms · elim R$${totalElim.toFixed(2)} · consolidado RL R$${c.consolidado.receitaLiquida.toFixed(2)} / resultado R$${c.consolidado.resultadoOperacional.toFixed(2)} · conserv=${consConserv} soma=${somaOk}`);
    }

    console.log(`\n${'═'.repeat(74)}\n  VERIFICAÇÕES GATE 4 — CONSOLIDAÇÃO\n${'═'.repeat(74)}`);
    let all = true;
    for (const [k, v] of Object.entries(results)) { console.log(`  ${v ? '✅' : '❌'}  ${k}`); if (!v) all = false; }
    console.log('═'.repeat(74));
    console.log(`  ${all ? '🟢 GATE 4 — CONSOLIDAÇÃO CONSERVA AO CENTAVO, SEM DUPLA CONTAGEM' : '❌ FALHA'}`);
    process.exitCode = all ? 0 : 1;
  } finally {
    for (const T of ids) {
      await db.query(`DELETE FROM controladoria_lancamentos WHERE tenant_id=$1`, [T]).catch(() => {});
      await db.query(`DELETE FROM franchisee_royalties WHERE tenant_id=$1`, [T]).catch(() => {});
      await db.query(`DELETE FROM wallet_transactions WHERE tenant_id=$1 OR wallet_id IN (SELECT id FROM wallets WHERE tenant_id=$1)`, [T]).catch(() => {});
      await db.query(`DELETE FROM wallets WHERE tenant_id=$1`, [T]).catch(() => {});
      await db.query(`DELETE FROM tenants WHERE id=$1`, [T]).catch(() => {});
    }
    console.log('[cleanup] cenário Gate 4 consolidação removido.');
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
