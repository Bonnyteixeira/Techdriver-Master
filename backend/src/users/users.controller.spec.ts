import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { LanguagesService } from '../languages/languages.service';
import { Role } from '../roles/roles.enum';

const mockUsersService = {
  findAll: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
  updatePreferredLanguage: jest.fn(),
  updatePreferredTheme: jest.fn(),
  updateNotificationPreferences: jest.fn(),
};

const mockLanguagesService = {
  listActive: jest.fn(),
};

describe('UsersController', () => {
  let controller: UsersController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: mockUsersService },
        { provide: LanguagesService, useValue: mockLanguagesService },
      ],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    jest.clearAllMocks();
  });

  describe('updateMyLanguage', () => {
    it('atualiza o idioma quando ele está ativo na plataforma', async () => {
      mockLanguagesService.listActive.mockResolvedValue([{ codigo: 'pt-BR' }, { codigo: 'en-US' }]);
      mockUsersService.updatePreferredLanguage.mockResolvedValue({ id: 'u1', preferredLanguage: 'en-US' });

      const result = await controller.updateMyLanguage('u1', { language: 'en-US' });

      expect(mockUsersService.updatePreferredLanguage).toHaveBeenCalledWith('u1', 'en-US');
      expect(result).toEqual({ success: true, message: 'Idioma atualizado', data: { id: 'u1', preferredLanguage: 'en-US' } });
    });

    it('rejeita idioma que não está ativo na plataforma', async () => {
      mockLanguagesService.listActive.mockResolvedValue([{ codigo: 'pt-BR' }]);

      await expect(controller.updateMyLanguage('u1', { language: 'fr-FR' })).rejects.toThrow('não está disponível na plataforma');
      expect(mockUsersService.updatePreferredLanguage).not.toHaveBeenCalled();
    });
  });

  describe('updateMyTheme', () => {
    it('atualiza o tema do usuário logado e envelopa com mensagem de sucesso', async () => {
      mockUsersService.updatePreferredTheme.mockResolvedValue({ id: 'u1', preferredTheme: 'gold' });

      const result = await controller.updateMyTheme('u1', { theme: 'gold' });

      expect(mockUsersService.updatePreferredTheme).toHaveBeenCalledWith('u1', 'gold');
      expect(result).toEqual({
        success: true,
        message: 'Tema atualizado',
        data: { id: 'u1', preferredTheme: 'gold' },
      });
    });
  });

  describe('updateMyNotificationPreferences', () => {
    it('atualiza som/volume/vibração do usuário logado e envelopa com mensagem de sucesso', async () => {
      const dto = { notificationSoundId: 'digital_ring', notificationVolume: 80, vibrationMode: 'strong', newRideSoundId: 'crystal', notificationRepeatMode: 'thrice' };
      mockUsersService.updateNotificationPreferences.mockResolvedValue({ id: 'u1', ...dto });

      const result = await controller.updateMyNotificationPreferences('u1', dto);

      expect(mockUsersService.updateNotificationPreferences).toHaveBeenCalledWith('u1', dto);
      expect(result).toEqual({
        success: true,
        message: 'Preferências de notificação atualizadas',
        data: { id: 'u1', ...dto },
      });
    });
  });

  describe('findAll', () => {
    it('repassa tenantId/role/page/limit como número e envelopa a resposta', async () => {
      mockUsersService.findAll.mockResolvedValue({ data: [{ id: 'u1' }], total: 1 });

      const result = await controller.findAll('tenant-1', Role.MANAGER, 2 as any, 10 as any);

      expect(mockUsersService.findAll).toHaveBeenCalledWith('tenant-1', Role.MANAGER, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'u1' }], total: 1 });
    });

    it('usa page=1 e limit=20 por padrão quando não informados', async () => {
      mockUsersService.findAll.mockResolvedValue({ data: [], total: 0 });

      await controller.findAll();

      expect(mockUsersService.findAll).toHaveBeenCalledWith(undefined, undefined, 1, 20);
    });
  });

  describe('findOne', () => {
    it('retorna o usuário encontrado envelopado', async () => {
      mockUsersService.findOne.mockResolvedValue({ id: 'u1', email: 'a@b.com' });

      const result = await controller.findOne('u1');

      expect(mockUsersService.findOne).toHaveBeenCalledWith('u1');
      expect(result).toEqual({ success: true, data: { id: 'u1', email: 'a@b.com' } });
    });
  });

  describe('create', () => {
    it('cria o usuário e envelopa com mensagem de sucesso', async () => {
      const dto = { email: 'novo@b.com', name: 'Novo', role: Role.MANAGER } as any;
      mockUsersService.create.mockResolvedValue({ id: 'u2', ...dto });

      const ator = { sub: 'admin-1', role: Role.MASTER_ADMIN, tenantId: null };
      const result = await controller.create(dto, ator);

      expect(mockUsersService.create).toHaveBeenCalledWith(dto, expect.objectContaining({ sub: 'admin-1' }));
      expect(result).toEqual({
        success: true,
        message: 'Usuário criado com sucesso',
        data: { id: 'u2', ...dto },
      });
    });
  });

  describe('update', () => {
    it('atualiza o usuário e envelopa com mensagem de sucesso', async () => {
      const dto = { name: 'Atualizado' } as any;
      mockUsersService.update.mockResolvedValue({ id: 'u1', name: 'Atualizado' });

      const ator = { sub: 'admin-1', role: Role.MASTER_ADMIN, tenantId: null };
      const result = await controller.update('u1', dto, ator);

      expect(mockUsersService.update).toHaveBeenCalledWith('u1', dto, expect.objectContaining({ sub: 'admin-1' }));
      expect(result).toEqual({
        success: true,
        message: 'Usuário atualizado',
        data: { id: 'u1', name: 'Atualizado' },
      });
    });
  });

  describe('remove', () => {
    it('faz soft delete e retorna mensagem de sucesso', async () => {
      mockUsersService.softDelete.mockResolvedValue(undefined);

      const ator = { sub: 'admin-1', role: Role.MASTER_ADMIN, tenantId: null };
      const result = await controller.remove('u1', ator);

      expect(mockUsersService.softDelete).toHaveBeenCalledWith('u1', expect.objectContaining({ sub: 'admin-1' }));
      expect(result).toEqual({ success: true, message: 'Usuário removido com sucesso' });
    });
  });
});
