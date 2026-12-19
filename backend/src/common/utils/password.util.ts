import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';
import * as os from 'os';
import { randomInt } from 'crypto';
import { BadRequestException } from '@nestjs/common';
import { ConcurrencyLimiter } from './concurrency-limiter';

// doc/SECURITY_ARCHITECTURE.md §6 SENHAS — obrigatório Argon2id, bcrypt só como
// fallback de leitura para hashes antigos (pré-migração). Todo hash novo sai
// daqui em Argon2id; verifyPassword reconhece os dois formatos pelo prefixo.
//
// OPERAÇÃO ZERO PENDÊNCIAS (achado A-3) — argon2id é CPU-bound; sem limite,
// uma rajada de N logins concorrentes dispara N hashes ao mesmo tempo e
// satura a CPU do processo (medido: 667% em host de 4 vCPU com 12
// concorrentes), o que por sua vez faz a aquisição de conexão do pool `pg`
// estourar timeout e virar 500. ARGON2_MAX_CONCURRENCY limita quantas
// operações de hash/verify rodam ao mesmo tempo NO PROCESSO; o resto
// espera em fila (ConcurrencyLimiter) — default = núcleos - 1 (mínimo 2),
// deixando pelo menos 1 núcleo livre pro event loop/driver `pg` sob carga.
const ARGON2_MAX_CONCURRENCY = Number(process.env.ARGON2_MAX_CONCURRENCY) || Math.max(2, os.cpus().length - 1);
const ARGON2_QUEUE_TIMEOUT_MS = Number(process.env.ARGON2_QUEUE_TIMEOUT_MS) || 8000;
export const argon2Limiter = new ConcurrencyLimiter(ARGON2_MAX_CONCURRENCY, ARGON2_QUEUE_TIMEOUT_MS, 'autenticação');

export async function hashPassword(plain: string): Promise<string> {
  return argon2Limiter.run(() => argon2.hash(plain, { type: argon2.argon2id }));
}

export function isBcryptHash(hash: string): boolean {
  return /^\$2[aby]?\$/.test(hash);
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  if (isBcryptHash(hash)) {
    return argon2Limiter.run(() => bcrypt.compare(plain, hash));
  }
  return argon2Limiter.run(() => argon2.verify(hash, plain));
}

// GATE HR — Configurações real enforcement. Política de senha do tenant
// (Recursos Humanos > Configurações > Segurança) aplicada em toda senha
// ESCOLHIDA POR HUMANO: troca de senha própria, "esqueci minha senha", e
// senha manual no cadastro de funcionário (HrService). Nunca aplicada a
// senhas GERADAS pelo sistema (gerarSenhaTemporaria já produz maiúscula +
// minúscula + número + símbolo — sempre satisfaz FORTE por construção).
export type PoliticaSenha = 'SIMPLES' | 'MEDIA' | 'FORTE';

// Senha temporária de acesso ao APP (motorista/passageiro cadastrado pelo
// painel). CSPRNG (crypto.randomInt), 12 caracteres, sempre com maiúscula,
// minúscula, número e símbolo — satisfaz qualquer política por construção.
// Sem caracteres ambíguos (0/O, 1/l/I) porque o admin muitas vezes dita ou
// copia a senha para o motorista.
export function gerarSenhaTemporariaSegura(): string {
  const maius = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const minus = 'abcdefghijkmnpqrstuvwxyz';
  const nums = '23456789';
  const simb = '@#$%&*!?';
  const todos = maius + minus + nums;
  const pick = (s: string) => s[randomInt(0, s.length)];
  const chars = [pick(maius), pick(minus), pick(nums), pick(simb)];
  while (chars.length < 12) chars.push(pick(todos));
  // Fisher–Yates com CSPRNG para a posição dos obrigatórios não ser fixa.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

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
