import { Test, TestingModule } from '@nestjs/testing';
import { MfaController } from './mfa.controller';
import { MfaService } from './mfa.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

const allowGuard = { canActivate: () => true };

const mockMfaService = {
  generateSecret: jest.fn(),
  verifyAndEnable: jest.fn(),
  disable: jest.fn(),
};

describe('MfaController', () => {
  let controller: MfaController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MfaController],
      providers: [{ provide: MfaService, useValue: mockMfaService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .compile();

    controller = module.get<MfaController>(MfaController);
    jest.clearAllMocks();
  });

  describe('setup', () => {
    it('gera o secret TOTP e QR code para o usuário atual', async () => {
      mockMfaService.generateSecret.mockResolvedValue({ secret: 'JBSWY3DPEHPK3PXP', qrCode: 'data:image/png;base64,...' });

      const result = await controller.setup('user-1');

      expect(mockMfaService.generateSecret).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ success: true, data: { secret: 'JBSWY3DPEHPK3PXP', qrCode: 'data:image/png;base64,...' } });
    });
  });

  describe('verifySetup', () => {
    it('confirma o código TOTP e ativa o MFA', async () => {
      mockMfaService.verifyAndEnable.mockResolvedValue(undefined);

      const result = await controller.verifySetup('user-1', '123456');

      expect(mockMfaService.verifyAndEnable).toHaveBeenCalledWith('user-1', '123456');
      expect(result).toEqual({ success: true, message: 'MFA ativado com sucesso' });
    });

    it('propaga a rejeição do service quando o código é inválido', async () => {
      mockMfaService.verifyAndEnable.mockRejectedValue(new Error('Código inválido'));

      await expect(controller.verifySetup('user-1', '000000')).rejects.toThrow('Código inválido');
    });
  });

  describe('disable', () => {
    it('desativa o MFA repassando senha e código TOTP corrente', async () => {
      mockMfaService.disable.mockResolvedValue(undefined);

      const result = await controller.disable('user-1', 'MinhaSenh@123', '123456');

      expect(mockMfaService.disable).toHaveBeenCalledWith('user-1', 'MinhaSenh@123', '123456');
      expect(result).toEqual({ success: true, message: 'MFA desativado' });
    });

    it('propaga a rejeição quando o service bloqueia (ex.: MASTER_ADMIN)', async () => {
      mockMfaService.disable.mockRejectedValue(new Error('MFA obrigatório para este perfil'));

      await expect(controller.disable('user-1', 'senha', '123456')).rejects.toThrow('MFA obrigatório para este perfil');
    });

    it('propaga a rejeição quando o código TOTP está incorreto (Fechamento pra produção 2026-09-22)', async () => {
      mockMfaService.disable.mockRejectedValue(new Error('Código MFA inválido'));

      await expect(controller.disable('user-1', 'MinhaSenh@123', '000000')).rejects.toThrow('Código MFA inválido');
    });
  });
});
