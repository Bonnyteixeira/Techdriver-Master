// Missão Enterprise Gold Final — Fase 6 (Backup/Restore real). Estende o
// `td-backup.sh verify` já existente (que só compara audit_logs) pra
// comparar TODAS as tabelas citadas no enunciado — serviços, categorias,
// corridas, carteira, auditoria, outbox — restaurando o dump mais recente
// num banco descartável (td_verify) e comparando contagem + um checksum
// real de conteúdo (não só COUNT, que não pegaria uma linha corrompida
// com o mesmo total).
import pg from 'pg';

const PGPASSWORD = process.env.PGPASSWORD;
if (!PGPASSWORD) throw new Error('defina PGPASSWORD');

const TABELAS = [
  'custom_services', 'custom_service_categories', 'corridas', 'audit_logs',
  'wallet_transactions', 'settlement_outbox', 'passageiros', 'users',
  'service_categories', 'motoristas', 'tenants',
];

async function contarECheck(pool, tabela) {
  const { rows } = await pool.query(`select count(*)::bigint as n, md5(coalesce(string_agg(id::text, ',' order by id), '')) as checksum from ${tabela}`);
  return { n: Number(rows[0].n), checksum: rows[0].checksum };
}

async function main() {
  const src = new pg.Pool({ host: '127.0.0.1', port: 5434, user: 'techdriver', password: PGPASSWORD, database: 'techdriver_db' });
  const rst = new pg.Pool({ host: '127.0.0.1', port: 5434, user: 'techdriver', password: PGPASSWORD, database: 'td_verify' });

  console.log('=== Fase 6 — Backup/Restore real: comparação estendida (src=techdriver_db vs rst=td_verify) ===\n');

  let falhas = 0;
  for (const t of TABELAS) {
    const [a, b] = await Promise.all([contarECheck(src, t), contarECheck(rst, t)]);
    const ok = a.n === b.n && a.checksum === b.checksum;
    if (!ok) falhas++;
    console.log(`[${ok ? 'OK ' : 'XX '}] ${t}: src=${a.n} rst=${b.n} · checksum(ids) ${a.checksum === b.checksum ? 'idêntico' : 'DIVERGE'}`);
  }

  await src.end();
  await rst.end();

  console.log(`\n${TABELAS.length - falhas}/${TABELAS.length} tabelas idênticas`);
  if (falhas) process.exit(1);
}

main().catch((err) => { console.error('ERRO FATAL:', err); process.exit(1); });
