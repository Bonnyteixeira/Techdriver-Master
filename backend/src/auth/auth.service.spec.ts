import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { MfaService } from './mfa.service';
import { EmailService } from '../email/email.service';
import { Role } from '../roles/roles.enum';

const PASSWORD = 'Password@123';
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 10);

const mockUser = {
  id: 'user-uuid-1',
  email: 'test@techdriver.com',
  role: Role.TENANT_ADMIN,
  tenantId: 'tenant-1',
  passwordHash: PASSWORD_HASH,
  refreshToken: null as string | null,
  mfaEnabled: false,
};

const mockUsersService = {
  findByEmail: jest.fn(),
  findOne: jest.fn(),
  updateRefreshToken: jest.fn(),
  updateLastLogin: jest.fn(),
  updatePasswordHash: jest.fn(),
  storeResetToken: jest.fn(),
  findByResetToken: jest.fn(),
  clearResetToken: jest.fn(),
};

const mockJwtService = {
  signAsync: jest.fn(),
  verifyAsync: jest.fn(),
};

const mockConfigService = {
  get: jest.fn((_key: string, defaultVal?: string) => defaultVal ?? 'test-secret'),
};

const mockMfaService = {
  isMfaRequired: jest.fn().mockReturnValue(false),
  validateCode: jest.fn(),
};

const mockEmailService = {
  resetSenha: jest.fn(),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: mockUsersService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: MfaService, useValue: mockMfaService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
    mockJwtService.signAsync.mockResolvedValue('signed-token');
    mockUsersService.updateRefreshToken.mockResolvedValue(undefined);
    mockUsersService.updateLastLogin.mockResolvedValue(undefined);
    mockMfaService.isMfaRequired.mockReturnValue(false);
  });

  describe('validateUser', () => {
    it('returns null when user does not exist', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      expect(await service.validateUser('ghost@test.com', PASSWORD)).toBeNull();
    });

    it('returns null when password is wrong', async () => {
      mockUsersService.findByEmail.mockResolvedValue({ ...mockUser });
      expect(await service.validateUser(mockUser.email, 'WrongPass@999')).toBeNull();
    });

    it('returns user when credentials are valid', async () => {
      mockUsersService.findByEmail.mockResolvedValue({ ...mockUser });
      const result = await service.validateUser(mockUser.email, PASSWORD);
      expect(result?.email).toBe(mockUser.email);
    });
  });

  describe('login — sem MFA', () => {
    it('returns access_token, refresh_token e user', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      const result: any = await service.login(mockUser);
      expect(result.access_token).toBe('signed-token');
      expect(result.refresh_token).toBe('signed-token');
      expect(result.user).toBeDefined();
    });

    it('atualiza refreshToken e lastLogin', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      await service.login(mockUser);
      expect(mockUsersService.updateRefreshToken).toHaveBeenCalledWith(mockUser.id, 'signed-token');
      expect(mockUsersService.updateLastLogin).toHaveBeenCalledWith(mockUser.id);
    });
  });

  describe('login — com MFA ativo (RN-SEC-005)', () => {
    it('retorna mfaRequired:true e tempToken quando mfaEnabled=true', async () => {
      const userWithMfa = { ...mockUser, mfaEnabled: true };
      const result: any = await service.login(userWithMfa);
      expect(result.mfaRequired).toBe(true);
      expect(result.tempToken).toBeDefined();
      expect(result.access_token).toBeUndefined();
    });

    it('retorna mfaSetupRequired:true (e acesso liberado) para role obrigatório sem MFA configurado', async () => {
      // MASTER_ADMIN sem MFA configurado é um aviso não-bloqueante — o login segue
      // emitindo tokens normalmente, só sinaliza que a configuração está pendente.
      mockMfaService.isMfaRequired.mockReturnValue(true);
      const adminUser = { ...mockUser, role: Role.MASTER_ADMIN, mfaEnabled: false };
      const result: any = await service.login(adminUser);
      expect(result.mfaSetupRequired).toBe(true);
      expect(result.access_token).toBeDefined();
    });
  });

  describe('loginWithMfa', () => {
    it('retorna tokens quando tempToken e código TOTP são válidos', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'mfa-pending' });
      mockMfaService.validateCode.mockResolvedValue(true);
      mockUsersService.findOne.mockResolvedValue(mockUser);
      const result = await service.loginWithMfa('valid-temp', '123456');
      expect(result.access_token).toBeDefined();
    });

    it('lança UnauthorizedException quando tipo do token não é mfa-pending', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'wrong-type' });
      await expect(service.loginWithMfa('invalid-temp', '123456')).rejects.toThrow(UnauthorizedException);
    });

    it('lança UnauthorizedException quando código TOTP é inválido', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'mfa-pending' });
      mockMfaService.validateCode.mockResolvedValue(false);
      await expect(service.loginWithMfa('valid-temp', '000000')).rejects.toThrow(UnauthorizedException);
    });

    it('lança UnauthorizedException quando tempToken está expirado/inválido', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));
      await expect(service.loginWithMfa('expired-temp', '123456')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('limpa refresh token e retorna success:true', async () => {
      const result = await service.logout(mockUser.id);
      expect(result.success).toBe(true);
      expect(mockUsersService.updateRefreshToken).toHaveBeenCalledWith(mockUser.id, null);
    });
  });

  describe('changePassword', () => {
    it('lança BadRequestException quando senhas não coincidem', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      await expect(
        service.changePassword(mockUser.id, {
          currentPassword: PASSWORD, newPassword: 'NewPass@123', confirmPassword: 'Different@999',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException quando senha atual está errada', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      await expect(
        service.changePassword(mockUser.id, {
          currentPassword: 'WrongCurrent@1', newPassword: 'NewPass@123', confirmPassword: 'NewPass@123',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('retorna success:true quando inputs são válidos', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      mockUsersService.updatePasswordHash.mockResolvedValue(undefined);
      const result = await service.changePassword(mockUser.id, {
        currentPassword: PASSWORD, newPassword: 'NewPass@123', confirmPassword: 'NewPass@123',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('forgotPassword', () => {
    it('retorna mensagem genérica mesmo quando e-mail não existe (anti-enumeration)', async () => {
      mockUsersService.findByEmail.mockResolvedValue(null);
      const result = await service.forgotPassword('naoexiste@test.com');
      expect(result.success).toBe(true);
      expect(result.message).toContain('Se o e-mail existir');
    });

    it('gera token e armazena quando e-mail existe', async () => {
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      mockUsersService.storeResetToken.mockResolvedValue(undefined);
      await service.forgotPassword(mockUser.email);
      expect(mockUsersService.storeResetToken).toHaveBeenCalledWith(
        mockUser.id,
        expect.any(String),
        expect.any(Date),
      );
    });
  });

  describe('resetPassword', () => {
    it('lança BadRequestException quando token é inválido', async () => {
      mockUsersService.findByResetToken.mockResolvedValue(null);
      await expect(service.resetPassword('bad-token', 'NewPass@123')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException quando token está expirado', async () => {
      const expiredUser = { ...mockUser, resetPasswordExpiry: new Date(Date.now() - 1000) };
      mockUsersService.findByResetToken.mockResolvedValue(expiredUser);
      mockUsersService.clearResetToken.mockResolvedValue(undefined);
      await expect(service.resetPassword('expired-token', 'NewPass@123')).rejects.toThrow(BadRequestException);
    });

    it('redefine senha e limpa token quando válido', async () => {
      const validUser = { ...mockUser, resetPasswordExpiry: new Date(Date.now() + 3_600_000) };
      mockUsersService.findByResetToken.mockResolvedValue(validUser);
      mockUsersService.updatePasswordHash.mockResolvedValue(undefined);
      mockUsersService.clearResetToken.mockResolvedValue(undefined);
      const result = await service.resetPassword('valid-token', 'NewPass@123');
      expect(result.success).toBe(true);
      expect(mockUsersService.clearResetToken).toHaveBeenCalledWith(validUser.id);
    });
  });
});
