import { Injectable } from '@nestjs/common';
import { StorageProvider, StoredFile, UploadInput } from './storage-provider.interface';

// Provider padrão — reproduz EXATAMENTE o comportamento anterior a este gate
// (o anexo inteiro vive embutido na própria coluna `file_url`, como
// data: URL). Nenhum módulo muda de comportamento enquanto STORAGE_PROVIDER
// não for explicitamente trocado para "s3" — "sem quebrar compatibilidade
// atual" (requisito explícito do gate).
@Injectable()
export class LocalBase64Provider implements StorageProvider {
  readonly name = 'local' as const;

  async upload(input: UploadInput): Promise<StoredFile> {
    return { url: input.dataUrl, key: null, provider: this.name };
  }

  // Nada externo a apagar — o dado é liberado quando a própria coluna
  // file_url é zerada pelo chamador (deleteMessage / retenção).
  async delete(_key: string | null): Promise<void> {}
}
