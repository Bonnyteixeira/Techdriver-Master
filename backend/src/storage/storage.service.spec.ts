import { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service';
import { LocalBase64Provider } from './local-base64.provider';
import { S3CompatibleProvider } from './s3-compatible.provider';

function makeConfig(provider?: string) {
  return { get: (key: string, fallback?: string) => (key === 'STORAGE_PROVIDER' ? (provider ?? fallback) : fallback) } as unknown as ConfigService;
}

describe('StorageService — facade de seleção de provider ativo', () => {
  let local: LocalBase64Provider;
  let s3: S3CompatibleProvider;

  beforeEach(() => {
    local = { name: 'local', upload: jest.fn(), delete: jest.fn() } as unknown as LocalBase64Provider;
    s3 = { name: 's3', upload: jest.fn(), delete: jest.fn() } as unknown as S3CompatibleProvider;
  });

  it('sem STORAGE_PROVIDER configurado, usa "local" por padrão (compatibilidade atual)', () => {
    const service = new StorageService(makeConfig(), local, s3);
    expect(service.providerName).toBe('local');
  });

  it('STORAGE_PROVIDER=s3 ativa o provider S3-compatível', async () => {
    const service = new StorageService(makeConfig('s3'), local, s3);
    expect(service.providerName).toBe('s3');
    await service.upload({ dataUrl: 'x', fileName: 'x', mimeType: 'x', folder: 'x' });
    expect(s3.upload).toHaveBeenCalled();
    expect(local.upload).not.toHaveBeenCalled();
  });

  it('valor desconhecido de STORAGE_PROVIDER cai no fallback "local"', () => {
    const service = new StorageService(makeConfig('bogus'), local, s3);
    expect(service.providerName).toBe('local');
  });

  it('delete() roteia pelo provider GRAVADO no registro, não pelo ativo no momento', async () => {
    // Ativo é "s3", mas o registro sendo apagado foi gravado quando era "local"
    // (ou é uma linha de antes deste gate) — tem que ir pro provider correto.
    const service = new StorageService(makeConfig('s3'), local, s3);
    await service.delete('local', null);
    expect(local.delete).toHaveBeenCalledWith(null);
    expect(s3.delete).not.toHaveBeenCalled();
  });

  it('delete() com provider null/undefined (linha de antes da migration) sempre usa "local"', async () => {
    const service = new StorageService(makeConfig('s3'), local, s3);
    await service.delete(null, null);
    await service.delete(undefined, null);
    expect(local.delete).toHaveBeenCalledTimes(2);
    expect(s3.delete).not.toHaveBeenCalled();
  });

  it('delete() com provider="s3" explícito usa o provider s3 mesmo se o ativo agora for "local"', async () => {
    const service = new StorageService(makeConfig('local'), local, s3);
    await service.delete('s3', 'central-comunicacao/x.jpg');
    expect(s3.delete).toHaveBeenCalledWith('central-comunicacao/x.jpg');
    expect(local.delete).not.toHaveBeenCalled();
  });
});
