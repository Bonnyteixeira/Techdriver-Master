import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { StorageProvider, StoredFile, UploadInput } from './storage-provider.interface';

// Fala o protocolo S3 puro — funciona com MinIO, Cloudflare R2 e AWS S3 sem
// nenhum código específico por vendor (só endpoint/forcePathStyle mudam por
// provedor, tudo via .env). Nunca instanciado a menos que STORAGE_PROVIDER=s3
// (ver storage.module.ts) — em "local" (o padrão), este arquivo nunca roda.
function parseDataUrl(dataUrl: string): Buffer {
  const idx = dataUrl.indexOf(',');
  const payload = idx >= 0 && dataUrl.startsWith('data:') ? dataUrl.slice(idx + 1) : dataUrl;
  return Buffer.from(payload, 'base64');
}

// AUDITORIA ENTERPRISE — Analytics/AI/Comunicação (achado real): `fileName`
// chega direto do cliente (nome do anexo do chat/documento) sem nenhuma
// sanitização antes de virar parte da KEY do objeto S3
// (`${folder}/${uuid}.${extensaoDe(...)}`). Um `fileName` como
// "x.png/../../outro-tenant/segredo" fazia `.split('.').pop()` devolver
// `png/../../outro-tenant/segredo` inteiro — a key final carregava `/` e
// `..` como texto. Isso nunca afeta o AWS S3 real (namespace plano, `..` é
// só um caractere na key), mas MinIO (o backend local/self-hosted mais comum
// pra STORAGE_PROVIDER=s3 em dev/on-prem) grava objetos usando a key como
// caminho real no disco por baixo do S3 gateway — um `..` na extensão vira
// vetor de path traversal/write fora do bucket dependendo da versão/config
// do MinIO. Corrigido restringindo a extensão a `[a-z0-9]`, no máximo 10
// caracteres — qualquer coisa fora disso (incluindo `/`, `..`, espaço, nulo)
// cai no fallback seguro pelo mimeType, que nunca contém esses caracteres.
const EXTENSAO_SEGURA_RE = /^[a-z0-9]{1,10}$/;

function extensaoDe(fileName: string, mimeType: string): string {
  const doNome = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() : undefined;
  if (doNome && EXTENSAO_SEGURA_RE.test(doNome)) return doNome;
  // mimeType.split('/') nunca devolve array vazio (mesmo em '' → ['']), então
  // .pop() aqui nunca é undefined na prática — sem fallback morto tipo "bin".
  const doMime = mimeType.split('/').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
  return doMime || 'bin';
}

@Injectable()
export class S3CompatibleProvider implements StorageProvider {
  readonly name = 's3' as const;
  private readonly logger = new Logger(S3CompatibleProvider.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicUrlBase: string;

  constructor(private readonly config: ConfigService) {
    const endpoint = this.config.get<string>('STORAGE_S3_ENDPOINT');
    this.bucket = this.config.get<string>('STORAGE_S3_BUCKET', 'techdriver');
    this.client = new S3Client({
      region: this.config.get<string>('STORAGE_S3_REGION', 'us-east-1'),
      endpoint: endpoint || undefined,
      // MinIO exige path-style (http://host/bucket/key); S3/R2 usam
      // virtual-hosted-style por padrão — configurável porque cada provedor
      // tem uma convenção diferente.
      forcePathStyle: this.config.get<string>('STORAGE_S3_FORCE_PATH_STYLE', 'true') === 'true',
      credentials: {
        accessKeyId: this.config.get<string>('STORAGE_S3_ACCESS_KEY_ID', ''),
        secretAccessKey: this.config.get<string>('STORAGE_S3_SECRET_ACCESS_KEY', ''),
      },
    });
    // Permite apontar pra um domínio próprio/CDN na frente do bucket (comum
    // em R2/CloudFront) em vez do endpoint bruto do provedor de storage.
    this.publicUrlBase = this.config.get<string>('STORAGE_S3_PUBLIC_URL_BASE', '') || `${endpoint ?? ''}/${this.bucket}`;
  }

  async upload(input: UploadInput): Promise<StoredFile> {
    const buffer = parseDataUrl(input.dataUrl);
    const key = `${input.folder}/${randomUUID()}.${extensaoDe(input.fileName, input.mimeType)}`;
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket, Key: key, Body: buffer, ContentType: input.mimeType,
    }));
    return { url: `${this.publicUrlBase}/${key}`, key, provider: this.name };
  }

  async delete(key: string | null): Promise<void> {
    if (!key) return;
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch (err) {
      // Nunca derruba o fluxo de negócio (apagar mensagem / retenção) por uma
      // falha de storage externo — loga e segue; o objeto órfão é achável
      // depois via lifecycle policy do bucket, não é um dado sensível perdido.
      this.logger.error(`Falha ao apagar objeto ${key} do bucket ${this.bucket}: ${(err as Error).message}`);
    }
  }
}
