import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { FcmService } from './fcm.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockNotificationsService = {
  findAll: jest.fn(),
  markAsRead: jest.fn(),
  markAllAsRead: jest.fn(),
};

const mockFcmService = {
  isConfigured: jest.fn(),
  getProjectId: jest.fn(),
  configureAndPersist: jest.fn(),
};

describe('NotificationsController', () => {
  let controller: NotificationsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: FcmService, useValue: mockFcmService },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<NotificationsController>(NotificationsController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('repassa userId, tenantId e paginação numérica', async () => {
      mockNotificationsService.findAll.mockResolvedValue({ data: [{ id: 'n1' }], total: 1 });

      const result = await controller.findAll('user-1', 't1', 2 as any, 15 as any);

      expect(mockNotificationsService.findAll).toHaveBeenCalledWith('user-1', 't1', 2, 15);
      expect(result).toEqual({ success: true, data: [{ id: 'n1' }], total: 1 });
    });
  });

  describe('markAsRead', () => {
    it('marca a notificação como lida para o usuário atual', async () => {
      mockNotificationsService.markAsRead.mockResolvedValue({ id: 'n1', lida: true });

      const result = await controller.markAsRead('n1', 'user-1');

      expect(mockNotificationsService.markAsRead).toHaveBeenCalledWith('n1', 'user-1');
      expect(result).toEqual({ success: true, message: 'Notificação marcada como lida', data: { id: 'n1', lida: true } });
    });
  });

  describe('markAllAsRead', () => {
    it('marca todas como lidas para userId + tenantId', async () => {
      mockNotificationsService.markAllAsRead.mockResolvedValue(undefined);

      const result = await controller.markAllAsRead('user-1', 't1');

      expect(mockNotificationsService.markAllAsRead).toHaveBeenCalledWith('user-1', 't1');
      expect(result).toEqual({ success: true, message: 'Todas as notificações marcadas como lidas' });
    });
  });

  describe('fcmStatus', () => {
    it('retorna configured e projectId do escopo do chamador', async () => {
      mockFcmService.isConfigured.mockResolvedValue(true);
      mockFcmService.getProjectId.mockResolvedValue('proj-1');

      const result = await controller.fcmStatus('t1');

      expect(mockFcmService.isConfigured).toHaveBeenCalledWith('t1');
      expect(mockFcmService.getProjectId).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { configured: true, projectId: 'proj-1' } });
    });
  });

  describe('fcmConfig', () => {
    it('rejeita JSON malformado com BadRequestException', async () => {
      await expect(
        controller.fcmConfig({ serviceAccountJson: '{invalido' }, 't1', 'user-1', 'TENANT_ADMIN'),
      ).rejects.toThrow(BadRequestException);
      expect(mockFcmService.configureAndPersist).not.toHaveBeenCalled();
    });

    it('rejeita JSON válido mas sem os campos obrigatórios', async () => {
      const json = JSON.stringify({ project_id: 'p1' });

      await expect(
        controller.fcmConfig({ serviceAccountJson: json }, 't1', 'user-1', 'TENANT_ADMIN'),
      ).rejects.toThrow(BadRequestException);
      expect(mockFcmService.configureAndPersist).not.toHaveBeenCalled();
    });

    it('configura o FCM quando o JSON tem todos os campos obrigatórios', async () => {
      const json = JSON.stringify({ project_id: 'p1', client_email: 'a@b.iam', private_key: 'key' });
      mockFcmService.configureAndPersist.mockResolvedValue(true);
      mockFcmService.getProjectId.mockResolvedValue('p1');

      const result = await controller.fcmConfig({ serviceAccountJson: json }, 't1', 'user-1', 'TENANT_ADMIN');

      expect(mockFcmService.configureAndPersist).toHaveBeenCalledWith('t1', 'p1', 'a@b.iam', 'key', 'user-1', 'TENANT_ADMIN');
      expect(result).toEqual({
        success: true,
        message: 'FCM configurado com sucesso.',
        data: { configured: true, projectId: 'p1' },
      });
    });

    it('retorna sucesso=false com mensagem de aviso quando o Firebase Admin não inicializa', async () => {
      const json = JSON.stringify({ project_id: 'p1', client_email: 'a@b.iam', private_key: 'key' });
      mockFcmService.configureAndPersist.mockResolvedValue(false);
      mockFcmService.getProjectId.mockResolvedValue(null);

      const result = await controller.fcmConfig({ serviceAccountJson: json }, 't1', 'user-1', 'TENANT_ADMIN');

      expect(result.success).toBe(false);
      expect(result.message).toContain('não inicializou');
    });
  });
});
