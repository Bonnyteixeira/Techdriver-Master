import { LocalBase64Provider } from './local-base64.provider';

describe('LocalBase64Provider — comportamento idêntico ao pré-Gate 8', () => {
  let provider: LocalBase64Provider;

  beforeEach(() => {
    provider = new LocalBase64Provider();
  });

  it('upload() devolve a própria data: URL sem transformação, key=null', async () => {
    const dataUrl = 'data:image/jpeg;base64,AAAA';
    const result = await provider.upload({ dataUrl, fileName: 'foto.jpg', mimeType: 'image/jpeg', folder: 'central-comunicacao' });
    expect(result).toEqual({ url: dataUrl, key: null, provider: 'local' });
  });

  it('delete() nunca lança, mesmo com key null/string qualquer (nada externo a apagar)', async () => {
    await expect(provider.delete(null)).resolves.toBeUndefined();
    await expect(provider.delete('qualquer-coisa')).resolves.toBeUndefined();
  });

  it('name é "local"', () => {
    expect(provider.name).toBe('local');
  });
});
