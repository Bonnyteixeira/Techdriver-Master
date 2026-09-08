import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';
import { BadRequestException } from '@nestjs/common';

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

// GATE HR — Configurações real enforcement. Política de senha do tenant
// (Recursos Humanos > Configurações > Segurança) aplicada em toda senha
// ESCOLHIDA POR HUMANO: troca de senha própria, "esqueci minha senha", e
// senha manual no cadastro de funcionário (HrService). Nunca aplicada a
// senhas GERADAS pelo sistema (gerarSenhaTemporaria já produz maiúscula +
// minúscula + número + símbolo — sempre satisfaz FORTE por construção).
export type PoliticaSenha = 'SIMPLES' | 'MEDIA' | 'FORTE';

export function assertPasswordPolicy(password: string, policy: PoliticaSenha): void {
  const problemas: string[] = [];
  const minLen = policy === 'FORTE' ? 10 : policy === 'MEDIA' ? 8 : 6;
  if (password.length < minLen) problemas.push(`pelo menos ${minLen} caracteres`);
  if (policy === 'MEDIA' || policy === 'FORTE') {
    if (!/[a-zA-Z]/.test(password)) problemas.push('pelo menos uma letra');
    if (!/[0-9]/.test(password)) problemas.push('pelo menos um número');
  }
  if (policy === 'FORTE') {
    if (!/[a-z]/.test(password)) problemas.push('pelo menos uma letra minúscula');
    if (!/[A-Z]/.test(password)) problemas.push('pelo menos uma letra maiúscula');
    if (!/[^a-zA-Z0-9]/.test(password)) problemas.push('pelo menos um caractere especial');
  }
  if (problemas.length > 0) {
    throw new BadRequestException(`Senha não atende à política "${policy}" desta operação: precisa ter ${problemas.join(', ')}.`);
  }
}
