/* eslint-disable no-console */
/**
 * Utilitário de DEV — redefine a senha de um usuário direto no banco (Argon2id),
 * sem passar pela validação de complexidade da API. Uso local apenas.
 *
 *   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_NAME=techdriver_db \
 *   DB_PASSWORD=... TS_NODE_TRANSPILE_ONLY=1 \
 *   npx ts-node -r tsconfig-paths/register scripts/reset-password.ts <email> <novaSenha> [--clear-mfa]
 *
 *   --clear-mfa  também zera mfa_secret e mfa_enabled (o app volta a pedir o
 *                setup do autenticador se o papel exigir 2FA).
 */
import 'reflect-metadata';
import * as argon2 from 'argon2';
import AppDataSource from '../src/database/typeorm.config';

async function main() {
  const [email, senha] = process.argv.slice(2);
  const clearMfa = process.argv.includes('--clear-mfa');
  if (!email || !senha || senha.startsWith('--')) {
    console.error('uso: reset-password.ts <email> <novaSenha> [--clear-mfa]');
    process.exit(1);
  }

  await AppDataSource.initialize();
  try {
    const hash = await argon2.hash(senha, { type: argon2.argon2id });
    const sets = ['password_hash = $1', 'refresh_token = NULL'];
    if (clearMfa) sets.push('mfa_secret = NULL', 'mfa_enabled = false');
    const res = await AppDataSource.query(
      `UPDATE users SET ${sets.join(', ')} WHERE email = $2 RETURNING email, role, status, mfa_enabled`,
      [hash, email],
    );
    if (!res?.length) { console.error(`usuário "${email}" não encontrado.`); process.exit(1); }
    console.log('senha redefinida:', res[0]);
  } finally {
    await AppDataSource.destroy().catch(() => {});
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
