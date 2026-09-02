/* eslint-disable no-console */
/**
 * GATE 6 (F-08) — Recriptografia de segredos após rotação da ENCRYPTION_KEY.
 *
 * Fluxo de rotação sem downtime:
 *   1. Gere a chave nova:  openssl rand -hex 32
 *   2. Deploy com:  ENCRYPTION_KEY=<nova>  ENCRYPTION_KEY_PREVIOUS=<antiga>
 *      → a aplicação passa a ESCREVER com a nova e ainda LÊ o que está com a antiga.
 *   3. Rode este script (uma vez):
 *        ENCRYPTION_KEY=<nova> ENCRYPTION_KEY_PREVIOUS=<antiga> \
 *        DB_HOST=... DB_PASSWORD=... \
 *        npx ts-node -r tsconfig-paths/register scripts/reencrypt-secrets.ts
 *      → toda coluna cifrada é lida (com qualquer das duas chaves) e regravada com a nova.
 *   4. Deploy removendo ENCRYPTION_KEY_PREVIOUS.
 *
 * Idempotente: rodar de novo não muda nada (dado já com a chave nova só é
 * relido e regravado igual). `--check` só relata, não escreve.
 */
import 'reflect-metadata';
import AppDataSource from '../src/database/typeorm.config';
import { decryptValue, encryptValue } from '../src/common/crypto/encrypted-column.transformer';

const PREFIX = 'enc:v1:';
const CHECK = process.argv.includes('--check');

// (tabela, coluna) de toda coluna marcada com `transformer: encryptedColumn`
const TARGETS: { table: string; column: string; pk: string }[] = [
  { table: 'tenant_payment_providers', column: 'secret_key', pk: 'id' },
  { table: 'tenant_payment_providers', column: 'access_token', pk: 'id' },
  { table: 'tenant_payment_providers', column: 'webhook_secret', pk: 'id' },
  { table: 'tenant_payment_providers', column: 'certificate', pk: 'id' },
  { table: 'tenant_payment_providers', column: 'chave_pix', pk: 'id' },
  { table: 'passenger_card_tokens', column: 'gateway_token', pk: 'id' },
  { table: 'settings', column: 'value', pk: 'id' },
  { table: 'users', column: 'mfa_secret', pk: 'id' },
];

async function main() {
  if (!process.env.ENCRYPTION_KEY) throw new Error('ENCRYPTION_KEY (a NOVA) é obrigatória');
  await AppDataSource.initialize();
  const db = AppDataSource.manager;
  let total = 0, rewritten = 0, plaintext = 0, failed = 0;

  for (const t of TARGETS) {
    const exists = await db.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name=$1 AND column_name=$2`, [t.table, t.column]);
    if (!exists.length) { console.log(`  (pulado: ${t.table}.${t.column} não existe)`); continue; }

    const rows = await db.query(
      `SELECT ${t.pk} AS pk, ${t.column} AS val FROM ${t.table} WHERE ${t.column} IS NOT NULL AND ${t.column} <> ''`);
    for (const r of rows) {
      total++;
      const stored: string = r.val;
      if (!stored.startsWith(PREFIX)) { plaintext++; continue; } // legado texto puro — o write-through cuida
      const plain = decryptValue(stored);
      if (plain === stored) { failed++; console.warn(`  ✕ ${t.table}.${t.column} pk=${r.pk} — nenhuma chave decifrou`); continue; }
      if (CHECK) { rewritten++; continue; }
      const fresh = encryptValue(plain);
      await db.query(`UPDATE ${t.table} SET ${t.column}=$1 WHERE ${t.pk}=$2`, [fresh, r.pk]);
      rewritten++;
    }
    console.log(`  ${t.table}.${t.column}: ${rows.length} linha(s)`);
  }

  console.log(`\n${CHECK ? '[--check] ' : ''}total ${total} · ${CHECK ? 'recifráveis' : 'recifradas'} ${rewritten} · texto-puro-legado ${plaintext} · falhas ${failed}`);
  if (failed > 0) process.exitCode = 1;
  await AppDataSource.destroy();
}
main().catch((e) => { console.error(e); process.exit(1); });
