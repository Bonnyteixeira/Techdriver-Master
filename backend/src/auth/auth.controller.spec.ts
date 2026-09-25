import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

const mockAuthService = {
  login: jest.fn(),
  refresh: jest.fn(),
  logout: jest.fn(),
  me: jest.fn(),
  changePassword: jest.fn(),
  loginWithMfa: jest.fn(),
  mfaSetupStart: jest.fn(),
  mfaSetupComplete: jest.fn(),
  forgotPassword: jest.fn(),
  resetPassword: jest.fn(),
  enableBiometric: jest.fn(),
  disableBiometric: jest.fn(),
  biometricLogin: jest.fn(),
  getMyAccessHistory: jest.fn(),
  getMyDevices: jest.fn(),
  logoutAllDevices: jest.fn(),
  verifyCurrentPassword: jest.fn(),
};

const mockReq = { ip: '127.0.0.1', headers: { 'user-agent': 'jest-test-agent' } } as any;
const mockRes = { cookie: jest.fn(), clearCookie: jest.fn() } as any;

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    jest.clearAllMocks();
  });

  describe('login', () => {
    it('delega ao AuthService.login com o usuário resolvido pelo LocalAuthGuard e envelopa a resposta', async () => {
      const user = { sub: 'user-1', email: 'a@b.com' };
      mockAuthService.login.mockResolvedValue({ accessToken: 'at', refreshToken: 'rt' });

      const result = await controller.login({ email: 'a@b.com', password: '123456' } as any, user, mockReq, mockRes);

      expect(mockAuthService.login).toHaveBeenCalledWith(user, mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({
        success: true,
        message: 'Login realizado com sucesso',
        data: { accessToken: 'at', refreshToken: 'rt' },
      });
    });
  });

  describe('refresh', () => {
    it('passa o sub do usuário e o refreshToken do body para AuthService.refresh', async () => {
      mockAuthService.refresh.mockResolvedValue({ accessToken: 'new-at' });

      const result = await controller.refresh({ refreshToken: 'rt-123' } as any, { sub: 'user-1', refreshToken: 'rt-123', refreshOrigem: 'corpo' }, mockReq, mockRes);

      expect(mockAuthService.refresh).toHaveBeenCalledWith('user-1', 'rt-123');
      expect(result).toEqual({ success: true, data: { accessToken: 'new-at' } });
    });
  });

  describe('logout', () => {
    it('delega ao AuthService.logout com o userId', async () => {
      mockAuthService.logout.mockResolvedValue({ success: true });

      const result = await controller.logout('user-1', mockReq, mockRes);

      expect(mockAuthService.logout).toHaveBeenCalledWith('user-1', mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({ success: true });
    });
  });

  describe('me', () => {
    it('retorna os dados do usuário logado envelopados', async () => {
      mockAuthService.me.mockResolvedValue({ id: 'user-1', email: 'a@b.com' });

      const result = await controller.me('user-1');

      expect(mockAuthService.me).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ success: true, data: { id: 'user-1', email: 'a@b.com' } });
    });
  });

  describe('changePassword', () => {
    it('delega ao AuthService.changePassword com userId e dto', async () => {
      const dto = { currentPassword: 'old', newPassword: 'New@123', confirmPassword: 'New@123' };
      mockAuthService.changePassword.mockResolvedValue({ success: true });

      const result = await controller.changePassword('user-1', dto as any, mockReq);

      expect(mockAuthService.changePassword).toHaveBeenCalledWith('user-1', dto, mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({ success: true });
    });
  });

  describe('validateMfa', () => {
    it('troca tempToken + code por tokens finais via loginWithMfa', async () => {
      mockAuthService.loginWithMfa.mockResolvedValue({ accessToken: 'at' });

      const result = await controller.validateMfa({ tempToken: 'temp-1', code: '123456' }, mockReq, mockRes);

      expect(mockAuthService.loginWithMfa).toHaveBeenCalledWith('temp-1', '123456', mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({ success: true, data: { accessToken: 'at' } });
    });
  });

  describe('mfaSetupStart', () => {
    it('inicia o setup obrigatório de MFA a partir do tempToken', async () => {
      mockAuthService.mfaSetupStart.mockResolvedValue({ qrCode: 'data:image/png;base64,...' });

      const result = await controller.mfaSetupStart('temp-1');

      expect(mockAuthService.mfaSetupStart).toHaveBeenCalledWith('temp-1');
      expect(result).toEqual({ success: true, data: { qrCode: 'data:image/png;base64,...' } });
    });
  });

  describe('mfaVerifySetupToken', () => {
    it('confirma o setup de MFA e retorna os tokens finais', async () => {
      mockAuthService.mfaSetupComplete.mockResolvedValue({ accessToken: 'at' });

      const result = await controller.mfaVerifySetupToken({ tempToken: 'temp-1', code: '654321' }, mockReq, mockRes);

      expect(mockAuthService.mfaSetupComplete).toHaveBeenCalledWith('temp-1', '654321', mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({ success: true, data: { accessToken: 'at' } });
    });
  });

  describe('forgotPassword', () => {
    it('delega ao AuthService.forgotPassword com o email', async () => {
      mockAuthService.forgotPassword.mockResolvedValue({ success: true });

      const result = await controller.forgotPassword('a@b.com');

      expect(mockAuthService.forgotPassword).toHaveBeenCalledWith('a@b.com');
      expect(result).toEqual({ success: true });
    });
  });

  describe('resetPassword', () => {
    it('delega ao AuthService.resetPassword com token e newPassword', async () => {
      mockAuthService.resetPassword.mockResolvedValue({ success: true });

      const result = await controller.resetPassword({ token: 'reset-tok', newPassword: 'New@123' }, mockReq);

      expect(mockAuthService.resetPassword).toHaveBeenCalledWith('reset-tok', 'New@123', mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({ success: true });
    });
  });

  describe('enableBiometric', () => {
    it('delega ao AuthService.enableBiometric com userId e deviceId', async () => {
      mockAuthService.enableBiometric.mockResolvedValue({ success: true });

      const result = await controller.enableBiometric('user-1', { deviceId: 'device-abc' }, mockReq);

      expect(mockAuthService.enableBiometric).toHaveBeenCalledWith('user-1', 'device-abc', mockReq.ip, mockReq.headers['user-agent'], undefined, undefined);
      expect(result).toEqual({ success: true });
    });

    it('repassa deviceModel/platform quando o app mobile envia', async () => {
      mockAuthService.enableBiometric.mockResolvedValue({ success: true });

      await controller.enableBiometric('user-1', { deviceId: 'device-abc', deviceModel: 'Samsung Galaxy S24', platform: 'Android 14' }, mockReq);

      expect(mockAuthService.enableBiometric).toHaveBeenCalledWith(
        'user-1', 'device-abc', mockReq.ip, mockReq.headers['user-agent'], 'Samsung Galaxy S24', 'Android 14',
      );
    });
  });

  describe('disableBiometric', () => {
    it('delega ao AuthService.disableBiometric com userId', async () => {
      mockAuthService.disableBiometric.mockResolvedValue({ success: true });

      const result = await controller.disableBiometric('user-1', mockReq);

      expect(mockAuthService.disableBiometric).toHaveBeenCalledWith('user-1', mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({ success: true });
    });
  });

  describe('biometricLogin', () => {
    it('delega ao AuthService.biometricLogin e envelopa a resposta', async () => {
      mockAuthService.biometricLogin.mockResolvedValue({ id: 'user-1' });

      const result = await controller.biometricLogin('user-1', { deviceId: 'device-abc' }, mockReq);

      expect(mockAuthService.biometricLogin).toHaveBeenCalledWith('user-1', 'device-abc', mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({ success: true, data: { id: 'user-1' } });
    });
  });

  describe('verifyPassword', () => {
    it('retorna success=true quando a senha confere', async () => {
      mockAuthService.verifyCurrentPassword.mockResolvedValue(true);

      const result = await controller.verifyPassword('user-1', 'Senha@123');

      expect(mockAuthService.verifyCurrentPassword).toHaveBeenCalledWith('user-1', 'Senha@123');
      expect(result).toEqual({ success: true, message: 'Senha confirmada' });
    });

    it('retorna success=false quando a senha não confere', async () => {
      mockAuthService.verifyCurrentPassword.mockResolvedValue(false);

      const result = await controller.verifyPassword('user-1', 'errada');

      expect(result).toEqual({ success: false, message: 'Senha incorreta' });
    });
  });

  describe('myAccessHistory', () => {
    it('delega ao AuthService.getMyAccessHistory e envelopa a resposta', async () => {
      mockAuthService.getMyAccessHistory.mockResolvedValue({ data: [{ id: 'ev-1' }], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } });

      const result = await controller.myAccessHistory('user-1', 1, 20);

      expect(mockAuthService.getMyAccessHistory).toHaveBeenCalledWith('user-1', 1, 20);
      expect(result).toEqual({ success: true, data: [{ id: 'ev-1' }], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } });
    });
  });

  describe('myDevices', () => {
    it('delega ao AuthService.getMyDevices e envelopa a resposta', async () => {
      mockAuthService.getMyDevices.mockResolvedValue([{ deviceId: 'device-abc' }]);

      const result = await controller.myDevices('user-1');

      expect(mockAuthService.getMyDevices).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ success: true, data: [{ deviceId: 'device-abc' }] });
    });
  });

  describe('logoutAll', () => {
    it('delega ao AuthService.logoutAllDevices', async () => {
      mockAuthService.logoutAllDevices.mockResolvedValue({ success: true, message: 'Todas as sessões foram encerradas' });

      const result = await controller.logoutAll('user-1', mockReq, mockRes);

      expect(mockAuthService.logoutAllDevices).toHaveBeenCalledWith('user-1', mockReq.ip, mockReq.headers['user-agent']);
      expect(result).toEqual({ success: true, message: 'Todas as sessões foram encerradas' });
    });
  });
});
