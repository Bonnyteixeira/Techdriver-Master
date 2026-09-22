import { ConfigService } from '@nestjs/config';
import { S3CompatibleProvider } from './s3-compatible.provider';

const mockSend = jest.fn();
jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send: mockSend })),
  PutObjectCommand: jest.fn().mockImplementation((input) => ({ __type: 'Put', input })),
  DeleteObjectCommand: jest.fn().mockImplementation((input) => ({ __type: 'Delete', input })),
}));

function makeConfig(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    STORAGE_S3_ENDPOINT: 'http://localhost:9000',
    STORAGE_S3_BUCKET: 'techdriver-teste',
    STORAGE_S3_REGION: 'us-east-1',
    STORAGE_S3_FORCE_PATH_STYLE: 'true',
    STORAGE_S3_ACCESS_KEY_ID: 'minioadmin',
    STORAGE_S3_SECRET_ACCESS_KEY: 'minioadmin',
    STORAGE_S3_PUBLIC_URL_BASE: '',
    ...overrides,
  };
  return { get: (key: string, fallback?: string) => values[key] || fallback } as unknown as ConfigService;
}

describe('S3CompatibleProvider — MinIO/S3/R2 via protocolo S3 puro', () => {
  beforeEach(() => jest.clearAllMocks());

  it('upload() decodifica a data: URL, envia PutObjectCommand e devolve URL pública + key', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    mockSend.mockResolvedValue({});

    const result = await provider.upload({
      dataUrl: 'data:image/jpeg;base64,QUJD', fileName: 'foto.jpg', mimeType: 'image/jpeg', folder: 'central-comunicacao',
    });

    expect(mockSend).toHaveBeenCalledTimes(1);
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd.__type).toBe('Put');
    expect(cmd.input.Bucket).toBe('techdriver-teste');
    expect(cmd.input.Key).toMatch(/^central-comunicacao\/[0-9a-f-]+\.jpg$/);
    expect(cmd.input.Body).toEqual(Buffer.from('QUJD', 'base64'));
    expect(cmd.input.ContentType).toBe('image/jpeg');
    expect(result.provider).toBe('s3');
    expect(result.key).toBe(cmd.input.Key);
    expect(result.url).toBe(`http://localhost:9000/techdriver-teste/${cmd.input.Key}`);
  });

  it('upload() aceita base64 puro (sem prefixo data:) — decodifica o payload inteiro', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    mockSend.mockResolvedValue({});
    await provider.upload({ dataUrl: 'QUJD', fileName: 'x.jpg', mimeType: 'image/jpeg', folder: 'central-comunicacao' });
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd.input.Body).toEqual(Buffer.from('QUJD', 'base64'));
  });

  it('upload() deriva extensão do mimeType quando o nome do arquivo não tem uma', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    mockSend.mockResolvedValue({});
    const result = await provider.upload({ dataUrl: 'data:audio/webm;base64,QUJD', fileName: 'audio-sem-extensao', mimeType: 'audio/webm', folder: 'central-comunicacao' });
    expect(result.key).toMatch(/\.webm$/);
  });

  // Achado real (Auditoria Analytics/AI/Comunicação) — `fileName` vem do
  // cliente sem sanitização; um valor com `/`/`..` não pode vazar pra dentro
  // da key do objeto (path traversal em backends S3-compatíveis baseados em
  // filesystem, como MinIO). Cai pro mimeType — nunca pro nome bruto.
  it('upload() rejeita "extensão" com path traversal (../) e cai pro mimeType', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    mockSend.mockResolvedValue({});
    const result = await provider.upload({
      dataUrl: 'data:image/png;base64,QUJD', fileName: 'x.png/../../outro-tenant/segredo', mimeType: 'image/png', folder: 'central-comunicacao',
    });
    expect(result.key).not.toContain('..');
    expect(result.key).not.toMatch(/\/central-comunicacao\/[0-9a-f-]+\.png\/\.\./);
    expect(result.key).toMatch(/^central-comunicacao\/[0-9a-f-]+\.png$/);
  });

  it('upload() rejeita "extensão" com barra/espaço/caracteres especiais e cai pro mimeType', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    mockSend.mockResolvedValue({});
    const result = await provider.upload({
      dataUrl: 'data:image/jpeg;base64,QUJD', fileName: 'a.b c/d', mimeType: 'image/jpeg', folder: 'central-comunicacao',
    });
    expect(result.key).toMatch(/^central-comunicacao\/[0-9a-f-]+\.jpeg$/);
  });

  it('upload() aceita extensão simples normal (case-insensitive) do nome do arquivo', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    mockSend.mockResolvedValue({});
    const result = await provider.upload({
      dataUrl: 'data:image/png;base64,QUJD', fileName: 'foto.PNG', mimeType: 'image/png', folder: 'central-comunicacao',
    });
    expect(result.key).toMatch(/^central-comunicacao\/[0-9a-f-]+\.png$/);
  });

  it('upload() usa STORAGE_S3_PUBLIC_URL_BASE quando configurado (CDN na frente do bucket)', async () => {
    const provider = new S3CompatibleProvider(makeConfig({ STORAGE_S3_PUBLIC_URL_BASE: 'https://cdn.techdriver.app' }));
    mockSend.mockResolvedValue({});
    const result = await provider.upload({ dataUrl: 'data:image/png;base64,QUJD', fileName: 'x.png', mimeType: 'image/png', folder: 'central-comunicacao' });
    expect(result.url.startsWith('https://cdn.techdriver.app/')).toBe(true);
  });

  it('delete() com key null nunca chama o S3 (nada a apagar)', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    await provider.delete(null);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('delete() envia DeleteObjectCommand com a key', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    mockSend.mockResolvedValue({});
    await provider.delete('central-comunicacao/abc.jpg');
    expect(mockSend).toHaveBeenCalledTimes(1);
    const cmd = mockSend.mock.calls[0][0];
    expect(cmd.__type).toBe('Delete');
    expect(cmd.input).toEqual({ Bucket: 'techdriver-teste', Key: 'central-comunicacao/abc.jpg' });
  });

  it('delete() nunca lança quando o S3 falha — loga e segue (não derruba apagar mensagem/retenção)', async () => {
    const provider = new S3CompatibleProvider(makeConfig());
    mockSend.mockRejectedValue(new Error('bucket indisponível'));
    await expect(provider.delete('central-comunicacao/abc.jpg')).resolves.toBeUndefined();
  });

  it('sem STORAGE_S3_ENDPOINT (AWS S3 real, sem endpoint customizado) — publicUrlBase cai pra "/bucket/key"', async () => {
    const provider = new S3CompatibleProvider(makeConfig({ STORAGE_S3_ENDPOINT: '' }));
    mockSend.mockResolvedValue({});
    const result = await provider.upload({ dataUrl: 'data:image/png;base64,QUJD', fileName: 'x.png', mimeType: 'image/png', folder: 'central-comunicacao' });
    expect(result.url.startsWith('/techdriver-teste/')).toBe(true);
  });

  it('STORAGE_S3_FORCE_PATH_STYLE=false (S3/R2 virtual-hosted-style) não quebra o upload', async () => {
    const provider = new S3CompatibleProvider(makeConfig({ STORAGE_S3_FORCE_PATH_STYLE: 'false' }));
    mockSend.mockResolvedValue({});
    await expect(provider.upload({ dataUrl: 'data:image/png;base64,QUJD', fileName: 'x.png', mimeType: 'image/png', folder: 'central-comunicacao' })).resolves.toBeDefined();
  });

  it('name é "s3"', () => {
    const provider = new S3CompatibleProvider(makeConfig());
    expect(provider.name).toBe('s3');
  });
});
