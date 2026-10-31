import { NotFoundException, BadRequestException } from '@nestjs/common';
import { UserAvatarService } from './user-avatar.service';

// PNG 1x1 real — validarImagemDataUrl confere os bytes, não o mime declarado.
const PNG_1X1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function montar(userAtual: Record<string, unknown> | null) {
  const qb = { addSelect: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(userAtual) };
  const repo = { createQueryBuilder: jest.fn(() => qb), update: jest.fn().mockResolvedValue({ affected: 1 }) };
  const storage = {
    upload: jest.fn(async (i: { dataUrl: string }) => ({ url: i.dataUrl, key: null, provider: 'local' })),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const service = new UserAvatarService(repo as any, storage as any, audit as any);
  return { service, repo, storage, audit };
}

describe('UserAvatarService', () => {
  it('grava a foto validada no próprio usuário e registra auditoria', async () => {
    const { service, repo, storage, audit } = montar({ id: 'u1', tenantId: null, avatarUrl: null });
    const r = await service.definir('u1', PNG_1X1, 'eu.png');
    expect(r.avatarAtualizadoEm).toBeInstanceOf(Date);
    expect(storage.upload).toHaveBeenCalledWith(expect.objectContaining({ mimeType: 'image/png', folder: 'avatars/u1' }));
    expect(repo.update).toHaveBeenCalledWith('u1', expect.objectContaining({ avatarMime: 'image/png', avatarProvider: 'local' }));
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'USER_AVATAR_UPDATED', resourceId: 'u1' }));
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('ao trocar, apaga do storage a foto anterior', async () => {
    const { service, storage } = montar({ id: 'u1', avatarUrl: 'https://s3/x.png', avatarProvider: 's3', avatarStorageKey: 'avatars/u1/x.png' });
    await service.definir('u1', PNG_1X1);
    expect(storage.delete).toHaveBeenCalledWith('s3', 'avatars/u1/x.png');
  });

  it('recusa conteúdo que não é imagem (SVG/texto disfarçado)', async () => {
    const { service, repo } = montar({ id: 'u1', avatarUrl: null });
    const falso = `data:image/png;base64,${Buffer.from('<svg onload="x()"/>').toString('base64')}`;
    await expect(service.definir('u1', falso)).rejects.toThrow(BadRequestException);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('remover limpa as colunas; sem foto é no-op', async () => {
    const com = montar({ id: 'u1', avatarUrl: PNG_1X1, avatarProvider: 'local', avatarStorageKey: null });
    expect(await com.service.remover('u1')).toEqual({ avatarAtualizadoEm: null });
    expect(com.repo.update).toHaveBeenCalledWith('u1', expect.objectContaining({ avatarUrl: null, avatarAtualizadoEm: null }));

    const sem = montar({ id: 'u1', avatarUrl: null });
    await sem.service.remover('u1');
    expect(sem.repo.update).not.toHaveBeenCalled();
  });

  it('arquivo devolve os bytes (local) e 404 sem foto', async () => {
    const { service } = montar({ id: 'u1', avatarUrl: PNG_1X1, avatarMime: 'image/png', avatarProvider: 'local' });
    const a = await service.arquivo('u1');
    expect(a.mime).toBe('image/png');
    expect(a.buffer?.subarray(1, 4).toString()).toBe('PNG');

    await expect(montar({ id: 'u1', avatarUrl: null }).service.arquivo('u1')).rejects.toThrow(NotFoundException);
  });
});
