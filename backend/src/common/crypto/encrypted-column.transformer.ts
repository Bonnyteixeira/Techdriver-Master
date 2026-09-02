import * as crypto from 'crypto';
import { ValueTransformer } from 'typeorm';

// P7 (hardening): auditoria encontrou credenciais de gateway/WhatsApp/IA
// (secretKey, accessToken, webhookSecret, certificado mTLS, e toda chave
// salva em `settings`) em texto puro no banco — um dump/vazamento do Postgres
// expunha as credenciais financeiras de todas as franquias da rede
// (doc/SECURITY.md §12/§20). Este transformer criptografa em AES-256-GCM de
// forma transparente: toda leitura/escrita das colunas marcadas passa por
// aqui automaticamente, sem precisar tocar em nenhum service que já lê essas
// colunas (PaymentRouterService, TenantPaymentProvidersService,
// SettingsService continuam lendo `provider.secretKey`/`setting.value` como
// sempre leram — só que agora o valor em repouso no Postgres é cifrado).
//
// Migração sem downtime: `from()` reconhece dado legado em texto puro (sem o
// prefixo `enc:v1:`) e devolve como veio, em vez de tentar decifrar e quebrar
// a leitura — assim que qualquer UPDATE tocar a linha, ela vira cifrada
// (write-through), sem precisar de uma migration de dados rodando fora do
// ciclo normal de deploy.
const ALGO = 'aes-256-gcm';
const PREFIX = 'enc:v1:';

const DEV_INSECURE = 'techdriver-dev-insecure-key-do-not-use-in-prod';

function deriveKey(raw: string): Buffer {
  return crypto.createHash('sha256').update(raw).digest(); // 32 bytes, independente do tamanho
}

function getKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) {
    // eslint-disable-next-line no-console
    console.warn('[EncryptionService] ENCRYPTION_KEY não configurada — usando chave de desenvolvimento insegura. NUNCA use isto em produção.');
    return deriveKey(DEV_INSECURE);
  }
  return deriveKey(raw);
}

// GATE 6 (F-08) — rotação de chave sem downtime. Durante uma rotação, define-se
// ENCRYPTION_KEY = chave nova e ENCRYPTION_KEY_PREVIOUS = chave antiga. A
// escrita usa sempre a nova; a leitura tenta a nova e, se a decifragem falhar
// (dado ainda cifrado com a antiga), tenta a anterior. O comando
// `scripts/reencrypt-secrets.ts` percorre todas as colunas cifradas e as
// regrava com a chave nova; quando termina, ENCRYPTION_KEY_PREVIOUS pode sair.
function getDecryptKeys(): Buffer[] {
  const keys: Buffer[] = [getKey()];
  const prev = process.env.ENCRYPTION_KEY_PREVIOUS;
  if (prev && prev !== process.env.ENCRYPTION_KEY) keys.push(deriveKey(prev));
  return keys;
}

export function encryptValue(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptValue(stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored; // dado legado em texto puro
  const [ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(':');
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  // GATE 6 (F-08): tenta a chave corrente e, na rotação, a anterior.
  for (const key of getDecryptKeys()) {
    try {
      const decipher = crypto.createDecipheriv(ALGO, key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
      return decrypted.toString('utf8');
    } catch {
      /* tenta a próxima chave */
    }
  }
  return stored; // nenhuma chave decifrou (dado corrompido) — devolve como veio em vez de derrubar a leitura
}

export const encryptedColumn: ValueTransformer = {
  to(value: string | null | undefined): string | null {
    if (value === null || value === undefined || value === '') return value ?? null;
    return encryptValue(value);
  },
  from(value: string | null | undefined): string | null {
    if (value === null || value === undefined || value === '') return value ?? null;
    return decryptValue(value);
  },
};
