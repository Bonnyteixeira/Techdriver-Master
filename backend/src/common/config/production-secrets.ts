// Regras de segredo aplicadas no boot em produção (chamado por validateEnv()
// em main.ts). Extraído de main.ts para ser testável sem subir o app.
import { createHash } from 'crypto';

// Valores conhecidos de dev/exemplo (.env, .env.example, docker-compose.yml) — nunca devem ir para produção.
export const KNOWN_WEAK_SECRETS = [
  'fallback-secret',
  'techdriver_jwt_secret_super_seguro_2024',
  'mude_este_secret_em_producao',
  'mude_este_refresh_secret_em_producao',
  'techdriver_jwt_secret_super_seguro_producao_2024',
  'techdriver_refresh_secret_super_seguro_producao_2024',
  'changeme',
  'secret',
  // TD-M07: senhas de seed que já foram default no código (ver run-seeds.ts).
  'TechDriver@2024',
  'SuperAdmin@2024',
  // TD-A13/TD-M07: senha de banco hardcoded no compose antigo.
  'techdriver_password',
  // TD-M07: ENCRYPTION_KEY de exemplo do .env.example.
  'mude_esta_chave_em_producao_use_pelo_menos_32_caracteres',
  // 2026-09-24: o .env.production.example documentava esta como a "senha
  // padrão" do Redis (é o nome do container).
  'techdriver_redis',
];

// Segredos que JÁ estão publicados no repositório (hardcoded em scripts de
// auditoria/histórico do git), guardados por sha256 para não espalhar o
// literal de novo. Produção nunca pode usar nenhum deles.
export const KNOWN_PUBLIC_SECRET_SHA256 = [
  // METRICS_TOKEN antigo da stack local — em 4 scripts de scripts/audit (rotacionado localmente em 2026-09-24).
  'eb138225dd47d0dc84b5d94716cfa27b8f4193c46c83cc76bb2827c09b843ee5',
  // (o JWT_SECRET de dev do backend/.env, também hardcoded em
  // gate-definitivo-slo.ts, já está em KNOWN_WEAK_SECRETS como literal.)
];

// Achado real (2026-09-24): os placeholders do .env.production.example
// (JWT_SECRET/JWT_REFRESH_SECRET/ENCRYPTION_KEY = "SUBSTITUIR_POR_…") não
// estavam na lista acima e, por terem ≥32 caracteres, passavam no boot — um
// .env.production copiado do exemplo sem editar subia com segredos que estão
// publicados no repositório. Qualquer valor com este prefixo é recusado.
export const PLACEHOLDER_PREFIX = 'SUBSTITUIR_POR';

export const SECRET_KEYS = [
  'JWT_SECRET', 'JWT_REFRESH_SECRET', 'ENCRYPTION_KEY', 'DB_PASSWORD', 'MASTER_ADMIN_PASSWORD', 'SUPER_ADMIN_PASSWORD',
  // 2026-09-24: também usados em produção e antes fora da checagem.
  'APP_DB_PASSWORD', 'REDIS_PASSWORD', 'METRICS_TOKEN',
] as const;

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export const MIN_JWT_SECRET_LENGTH = 32;

/** Devolve a primeira violação encontrada (mensagem pronta para o boot), ou null. */
export function findProductionSecretProblem(env: NodeJS.ProcessEnv): string | null {
  for (const key of SECRET_KEYS) {
    const val = env[key];
    if (!val) continue;
    if (KNOWN_WEAK_SECRETS.includes(val)) {
      return `${key} está usando um valor de exemplo/dev conhecido — gere um segredo forte e único para produção antes de subir.`;
    }
    if (KNOWN_PUBLIC_SECRET_SHA256.includes(sha256(val))) {
      return `${key} usa um valor que já está publicado no repositório (scripts de auditoria/histórico) — gere um segredo novo para produção.`;
    }
    if (val.trim().toUpperCase().startsWith(PLACEHOLDER_PREFIX)) {
      return `${key} ainda está com o placeholder do .env.production.example — gere um valor real (openssl rand -base64 64) antes de subir.`;
    }
  }
  // Assinatura HS256: segredo curto é quebrável por força bruta offline a
  // partir de um único token capturado.
  for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
    const val = env[key];
    if (val && val.length < MIN_JWT_SECRET_LENGTH) {
      return `${key} tem menos de ${MIN_JWT_SECRET_LENGTH} caracteres — use um segredo forte (openssl rand -base64 64) em produção.`;
    }
  }
  // Mesmo segredo nos dois papéis = um refresh token vazado serve de access
  // token (e vice-versa) sem nenhuma outra barreira.
  if (env.JWT_SECRET && env.JWT_SECRET === env.JWT_REFRESH_SECRET) {
    return 'JWT_SECRET e JWT_REFRESH_SECRET são iguais — gere dois segredos independentes para produção.';
  }
  return null;
}
