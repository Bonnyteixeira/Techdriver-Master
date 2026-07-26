import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';

// doc/SECURITY_ARCHITECTURE.md §6 SENHAS — obrigatório Argon2id, bcrypt só como
// fallback de leitura para hashes antigos (pré-migração). Todo hash novo sai
// daqui em Argon2id; verifyPassword reconhece os dois formatos pelo prefixo.
export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export function isBcryptHash(hash: string): boolean {
  return /^\$2[aby]?\$/.test(hash);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  if (isBcryptHash(hash)) {
    return bcrypt.compare(plain, hash);
  }
  return argon2.verify(hash, plain);
}
