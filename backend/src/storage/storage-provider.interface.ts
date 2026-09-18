// Gate 8 (2026-09) — Storage Corporativo: abstração única para onde um
// arquivo de verdade vive, independente do módulo que o produz. Hoje só a
// Central de Comunicação usa isto (achado real: 12 módulos/25 campos gravam
// base64 direto em coluna do Postgres — migrar todos exigiria tocar módulos
// já certificados em gates anteriores; fora do escopo deste gate, ver
// "Plano de Migração" no relatório final). `LocalBase64Provider` preserva o
// comportamento atual byte a byte (nenhuma mudança quando é o provider
// ativo); `S3CompatibleProvider` fala o protocolo S3 — funciona com MinIO,
// Cloudflare R2 e AWS S3 de verdade sem nenhum código específico por vendor.
export interface StoredFile {
  /** URL pronta pra uso direto (`<img src>`, download) — local: a própria data: URL; s3: URL do objeto. */
  url: string;
  /** Chave de armazenamento — null para local (o dado já está embutido na própria url, nada externo a apagar). */
  key: string | null;
  provider: StorageProviderName;
}

export type StorageProviderName = 'local' | 's3';

export interface UploadInput {
  /** data: URL completa (mesmo formato que validateChatAttachment já valida) ou base64 puro. */
  dataUrl: string;
  fileName: string;
  mimeType: string;
  /** Prefixo lógico de organização (ex.: "central-comunicacao") — vira parte da key no S3. */
  folder: string;
}

export interface StorageProvider {
  readonly name: StorageProviderName;
  upload(input: UploadInput): Promise<StoredFile>;
  /** Idempotente — apagar uma key inexistente (ou key=null) nunca deve lançar. */
  delete(key: string | null): Promise<void>;
}
