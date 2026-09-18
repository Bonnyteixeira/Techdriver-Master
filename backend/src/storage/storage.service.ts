import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalBase64Provider } from './local-base64.provider';
import { S3CompatibleProvider } from './s3-compatible.provider';
import { StorageProvider, StorageProviderName, StoredFile, UploadInput } from './storage-provider.interface';

// Facade que escolhe o provider ATIVO (STORAGE_PROVIDER, default "local" —
// nenhum módulo muda de comportamento até isso ser trocado explicitamente).
// delete() roteia pelo provider GRAVADO no próprio registro, não pelo ativo
// no momento — essencial pra continuar apagando de verdade objetos antigos
// (inclusive de antes desta migration, sempre "local") mesmo depois de trocar
// STORAGE_PROVIDER pra "s3" no meio do caminho.
@Injectable()
export class StorageService {
  private readonly providers: Record<StorageProviderName, StorageProvider>;
  private readonly active: StorageProvider;

  constructor(config: ConfigService, local: LocalBase64Provider, s3: S3CompatibleProvider) {
    this.providers = { local, s3 };
    const nome = config.get<string>('STORAGE_PROVIDER', 'local') as StorageProviderName;
    this.active = this.providers[nome] ?? local;
  }

  get providerName(): StorageProviderName {
    return this.active.name;
  }

  upload(input: UploadInput): Promise<StoredFile> {
    return this.active.upload(input);
  }

  delete(provider: StorageProviderName | null | undefined, key: string | null): Promise<void> {
    const alvo = provider ? this.providers[provider] : this.providers.local;
    return alvo.delete(key);
  }
}
