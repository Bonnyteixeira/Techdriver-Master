import { BadRequestException, ConflictException } from '@nestjs/common';
import { SiteMediaService, SITE_MEDIA_MAX_BYTES } from './site-media.service';

jest.mock('../common/utils/clamav-client.util', () => ({ scanBuffer: jest.fn(async () => ({ status: 'clean' })) }));
import { scanBuffer } from '../common/utils/clamav-client.util';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const dataUrl = (b: Buffer, mime = 'image/png') => `data:${mime};base64,${b.toString('base64')}`;

function montar(emUsoEm: { chave: string }[] = []) {
  const salvos: any[] = [];
  const repo = {
    create: jest.fn((v) => v),
    save: jest.fn(async (v) => { const s = { ...v, id: '123e4567-e89b-12d3-a456-426614174000', createdAt: new Date() }; salvos.push(s); return s; }),
    findOne: jest.fn(async () => ({ id: 'm1', provider: 'local', storageKey: null })),
    delete: jest.fn(async () => ({ affected: 1 })),
  };
  const conteudoRepo = { createQueryBuilder: jest.fn(() => ({ where: () => ({ getMany: async () => emUsoEm }) })) };
  const storage = {
    upload: jest.fn(async (i) => ({ url: i.dataUrl, key: null, provider: 'local' })),
    delete: jest.fn(async () => undefined),
  };
  return { svc: new SiteMediaService(repo as any, conteudoRepo as any, storage as any), repo, storage, salvos };
}

describe('SiteMediaService', () => {
  it('aceita PNG de verdade e devolve a URL pública (nunca a data URL)', async () => {
    const { svc } = montar();
    const r = await svc.enviar(dataUrl(PNG), 'logo.png', 'master@x');
    expect(r.mime).toBe('image/png');
    expect(r.url).toBe('/api/v1/public/site-media/123e4567-e89b-12d3-a456-426614174000');
    expect(JSON.stringify(r)).not.toContain('base64');
  });

  it('ignora o mime declarado: grava o tipo real conferido pelos bytes', async () => {
    const { svc, storage } = montar();
    await svc.enviar(dataUrl(PNG, 'image/jpeg'), 'x.jpg', undefined);
    expect(storage.upload.mock.calls[0][0].mimeType).toBe('image/png');
    expect(storage.upload.mock.calls[0][0].dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it.each([
    ['SVG (documento ativo)', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'image/svg+xml'],
    ['HTML disfarçado de imagem', Buffer.from('<html><script>alert(1)</script></html>'), 'image/png'],
    ['executável', Buffer.from([0x4d, 0x5a, 0x90, 0x00]), 'image/png'],
  ])('recusa %s', async (_nome, bytes, mime) => {
    const { svc } = montar();
    await expect(svc.enviar(dataUrl(bytes, mime), 'x', undefined)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa arquivo acima de 5 MB', async () => {
    const { svc } = montar();
    const grande = Buffer.concat([PNG, Buffer.alloc(SITE_MEDIA_MAX_BYTES)]);
    await expect(svc.enviar(dataUrl(grande), 'x.png', undefined)).rejects.toThrow('maior que 5 MB');
  });

  it('recusa o que o antivírus sinalizar', async () => {
    (scanBuffer as jest.Mock).mockResolvedValueOnce({ status: 'infected', signature: 'Eicar' });
    const { svc } = montar();
    await expect(svc.enviar(dataUrl(PNG), 'x.png', undefined)).rejects.toThrow('antivírus');
  });

  it('não apaga imagem que alguma seção ainda usa', async () => {
    const { svc, repo } = montar([{ chave: 'inicio.sobre' }]);
    await expect(svc.remover('m1')).rejects.toBeInstanceOf(ConflictException);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('apaga imagem sem uso, no banco e no storage', async () => {
    const { svc, repo, storage } = montar();
    await svc.remover('m1');
    expect(repo.delete).toHaveBeenCalledWith('m1');
    expect(storage.delete).toHaveBeenCalledWith('local', null);
  });
});
