import { Test, TestingModule } from '@nestjs/testing';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { EmailService } from '../email/email.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

const allowGuard = { canActivate: () => true };

const mockSettingsService = {
  findAll: jest.fn(),
  upsertMany: jest.fn(),
};

const mockEmailService = {
  enviarTeste: jest.fn(),
};

describe('SettingsController', () => {
  let controller: SettingsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettingsController],
      providers: [
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .compile();

    controller = module.get<SettingsController>(SettingsController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('retorna as configurações do tenant do usuário atual', async () => {
      mockSettingsService.findAll.mockResolvedValue({ GOOGLE_MAPS_API_KEY: 'abc' });

      const result = await controller.findAll('t1');

      expect(mockSettingsService.findAll).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { GOOGLE_MAPS_API_KEY: 'abc' } });
    });
  });

  describe('update', () => {
    it('repassa tenantId, updates, userId e role ao service', async () => {
      mockSettingsService.upsertMany.mockResolvedValue({ GOOGLE_MAPS_API_KEY: 'nova-chave' });

      const result = await controller.update('t1', { GOOGLE_MAPS_API_KEY: 'nova-chave' }, 'u1', 'TENANT_ADMIN');

      expect(mockSettingsService.upsertMany).toHaveBeenCalledWith('t1', { GOOGLE_MAPS_API_KEY: 'nova-chave' }, 'u1', 'TENANT_ADMIN');
      expect(result).toEqual({ success: true, data: { GOOGLE_MAPS_API_KEY: 'nova-chave' } });
    });

    it('funciona sem tenantId (configuração global da Matriz)', async () => {
      mockSettingsService.upsertMany.mockResolvedValue({ FEATURE_X: 'on' });

      await controller.update(undefined as any, { FEATURE_X: 'on' }, 'u1', 'MASTER_ADMIN');

      expect(mockSettingsService.upsertMany).toHaveBeenCalledWith(undefined, { FEATURE_X: 'on' }, 'u1', 'MASTER_ADMIN');
    });
  });

  describe('testEmail', () => {
    it('repassa o destinatário ao EmailService e retorna o resultado real do envio', async () => {
      mockEmailService.enviarTeste.mockResolvedValue({ sent: true, from: 'TechDriver <noreply@techdriver.com.br>' });

      const result = await controller.testEmail('admin@techdriver.com.br');

      expect(mockEmailService.enviarTeste).toHaveBeenCalledWith('admin@techdriver.com.br');
      expect(result).toEqual({ success: true, data: { sent: true, from: 'TechDriver <noreply@techdriver.com.br>' } });
    });

    it('retorna success:false quando o envio falha (nunca finge sucesso)', async () => {
      mockEmailService.enviarTeste.mockResolvedValue({ sent: false, from: 'TechDriver <noreply@techdriver.com.br>', error: 'RESEND_API_KEY não está configurada' });

      const result = await controller.testEmail('admin@techdriver.com.br');

      expect(result.success).toBe(false);
    });
  });
});
