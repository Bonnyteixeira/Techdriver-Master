import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException, BadRequestException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'crypto';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { MfaService } from './mfa.service';
import { LoginThrottleService } from './login-throttle.service';
import { EmailService } from '../email/email.service';
import { TenantsService } from '../tenants/tenants.service';
import { SiemService } from '../siem/siem.service';
import { SettingsService } from '../settings/settings.service';
import { Role } from '../roles/roles.enum';
import { TenantStatus } from '../tenants/entities/tenant.entity';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { ConflictException } from '@nestjs/common';

const mockReadiness = { assertPronto: jest.fn() };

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
  biometricEnabled: false,
  lastDeviceId: null as string | null,
};

const mockUsersService = {
  findByEmail: jest.fn(),
  findOne: jest.fn(),
  updateRefreshToken: jest.fn(),
  refreshTokenConfere: jest.fn().mockReturnValue(true),
  updateLastLogin: jest.fn(),
  updatePasswordHash: jest.fn(),
  storeResetToken: jest.fn(),
  findByResetToken: jest.fn(),
  clearResetToken: jest.fn(),
  setBiometricEnabled: jest.fn(),
  registerBiometricLogin: jest.fn(),
  findBiometricCredential: jest.fn(),
  setMustChangePassword: jest.fn(),
  bumpTokenVersion: jest.fn().mockResolvedValue(1),
};

// GATE HR — Configurações real enforcement: `findOwn` vazio = tenant nunca
// configurou nada em RH > Configurações = AuthService.resolveHrPolicy()
// devolve null = ZERO mudança de comportamento nos testes pré-existentes
// (mesmo racional documentado em resolveHrPolicy).
const mockSettingsService = { findOwn: jest.fn().mockResolvedValue({}) };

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
  generateSecret: jest.fn(),
  verifyAndEnable: jest.fn(),
};

const mockEmailService = {
  resetSenha: jest.fn(),
};

const mockTenantsService = {
  findOne: jest.fn(),
};

const mockSiemService = {
  emit: jest.fn(),
  findByUser: jest.fn(),
  findDevicesByUser: jest.fn(),
};

const mockLoginThrottle = {
  assertNaoBloqueado: jest.fn().mockResolvedValue(undefined),
  registrarFalha: jest.fn().mockResolvedValue(0),
  registrarSucesso: jest.fn().mockResolvedValue(undefined),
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
        { provide: TenantsService, useValue: mockTenantsService },
        { provide: SiemService, useValue: mockSiemService },
        { provide: LoginThrottleService, useValue: mockLoginThrottle },
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: TenantReadinessService, useValue: mockReadiness },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
    mockJwtService.signAsync.mockResolvedValue('signed-token');
    mockUsersService.updateRefreshToken.mockResolvedValue(undefined);
    mockUsersService.updateLastLogin.mockResolvedValue(undefined);
    mockMfaService.isMfaRequired.mockReturnValue(false);
    mockTenantsService.findOne.mockResolvedValue({ id: 'tenant-1', status: TenantStatus.ATIVO });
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

    // 2026-09-25: sem jti, dois refresh do mesmo segundo eram idênticos e a
    // rotação não invalidava o anterior.
    it('refresh token leva jti aleatório (cada emissão é única); access token não', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      await service.login(mockUser);
      await service.login(mockUser);
      const payloads = mockJwtService.signAsync.mock.calls.map((c: any[]) => c[0]);
      const refresh = payloads.filter((p: any) => p.jti);
      const access = payloads.filter((p: any) => !p.jti);
      expect(refresh).toHaveLength(2);
      expect(access).toHaveLength(2);
      expect(refresh[0].jti).toMatch(/^[0-9a-f]{32}$/);
      expect(refresh[0].jti).not.toBe(refresh[1].jti);
    });
  });

  describe('login — bloqueio por franquia suspensa/bloqueada (P5 — hardening)', () => {
    it('rejeita login quando a franquia (tenant) está SUSPENSO', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockTenantsService.findOne.mockResolvedValue({ id: 'tenant-1', status: TenantStatus.SUSPENSO });

      await expect(service.login(mockUser)).rejects.toThrow('A operação (franquia) deste usuário está suspensa ou bloqueada. Fale com a Matriz.');
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
    });

    it('rejeita login quando a franquia está BLOQUEADO', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockTenantsService.findOne.mockResolvedValue({ id: 'tenant-1', status: TenantStatus.BLOQUEADO });

      await expect(service.login(mockUser)).rejects.toThrow(/suspensa ou bloqueada/);
    });

    it('rejeita login quando a franquia está ENCERRADO', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockTenantsService.findOne.mockResolvedValue({ id: 'tenant-1', status: TenantStatus.ENCERRADO });

      await expect(service.login(mockUser)).rejects.toThrow(/suspensa ou bloqueada/);
    });

    it('permite login normalmente quando a franquia está ATIVO', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockTenantsService.findOne.mockResolvedValue({ id: 'tenant-1', status: TenantStatus.ATIVO });

      const result: any = await service.login(mockUser);
      expect(result.access_token).toBe('signed-token');
    });

    it('não consulta tenant nenhum para usuário global (sem tenantId — MASTER_ADMIN/SUPER_ADMIN)', async () => {
      const userGlobal = { ...mockUser, tenantId: undefined };
      mockUsersService.findOne.mockResolvedValue(userGlobal);

      await service.login(userGlobal);
      expect(mockTenantsService.findOne).not.toHaveBeenCalled();
    });
  });

  // RN-036 — app (DRIVER/PASSENGER) só entra em operação pronta para produção.
  describe('login — prontidão do tenant (RN-036)', () => {
    beforeEach(() => mockTenantsService.findOne.mockResolvedValue({ id: 'tenant-1', status: TenantStatus.ATIVO }));

    it('PASSENGER em tenant não pronto → 409 TENANT_NOT_PRODUCTION_READY e nenhum token', async () => {
      const passageiro = { ...mockUser, role: Role.PASSENGER, tenantId: 'tenant-1' };
      mockReadiness.assertPronto.mockRejectedValueOnce(new ConflictException({ code: 'TENANT_NOT_PRODUCTION_READY', message: 'x' }));
      await expect(service.login(passageiro)).rejects.toThrow(ConflictException);
      expect(mockReadiness.assertPronto).toHaveBeenCalledWith('tenant-1', 'PASSAGEIRO');
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
    });

    it('DRIVER é avaliado pelo público MOTORISTA', async () => {
      const motorista = { ...mockUser, role: Role.DRIVER, tenantId: 'tenant-1' };
      mockUsersService.findOne.mockResolvedValue(motorista);
      mockReadiness.assertPronto.mockResolvedValueOnce(undefined);
      await service.login(motorista);
      expect(mockReadiness.assertPronto).toHaveBeenCalledWith('tenant-1', 'MOTORISTA');
    });

    it('admin da franquia (painel) não passa pela prontidão — é quem configura', async () => {
      const admin = { ...mockUser, role: Role.TENANT_ADMIN, tenantId: 'tenant-1' };
      mockUsersService.findOne.mockResolvedValue(admin);
      await service.login(admin);
      expect(mockReadiness.assertPronto).not.toHaveBeenCalled();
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

    it('retorna mfaSetupRequired:true e tempToken, sem emitir tokens finais, para role obrigatório sem MFA configurado', async () => {
      // RN-SEC-005: MASTER_ADMIN/SUPER_ADMIN/FINANCIAL_ADMIN sem MFA configurado
      // não recebem access_token/refresh_token — só um tempToken de escopo
      // restrito, que só serve para completar o setup (mfaSetupStart/Complete).
      mockMfaService.isMfaRequired.mockReturnValue(true);
      const adminUser = { ...mockUser, role: Role.TENANT_ADMIN, mfaEnabled: false };
      const result: any = await service.login(adminUser);
      expect(result.mfaSetupRequired).toBe(true);
      expect(result.tempToken).toBeDefined();
      expect(result.access_token).toBeUndefined();
      expect(result.refresh_token).toBeUndefined();
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
    });
  });

  // GATE HR — Configurações real enforcement ("Forçar Troca de Senha no
  // Primeiro Acesso" + isolamento por tenant do "MFA Obrigatório").
  describe('login — Forçar Troca de Senha (GATE HR)', () => {
    it('retorna passwordChangeRequired:true e tempToken quando mustChangePassword=true, sem emitir tokens', async () => {
      const userMustChange = { ...mockUser, mustChangePassword: true };
      const result: any = await service.login(userMustChange);
      expect(result.passwordChangeRequired).toBe(true);
      expect(result.tempToken).toBeDefined();
      expect(result.access_token).toBeUndefined();
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
    });

    it('intercepta ANTES do MFA — mustChangePassword=true e mfaEnabled=true ainda assim pede troca de senha primeiro', async () => {
      const userAmbos = { ...mockUser, mustChangePassword: true, mfaEnabled: true };
      const result: any = await service.login(userAmbos);
      expect(result.passwordChangeRequired).toBe(true);
      expect(result.mfaRequired).toBeUndefined();
    });
  });

  describe('completePasswordChange (GATE HR)', () => {
    beforeEach(() => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'password-change-required' });
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, mustChangePassword: true, mfaEnabled: false });
    });

    it('lança BadRequestException quando as senhas não coincidem', async () => {
      await expect(service.completePasswordChange('temp', 'SenhaForte#1', 'Diferente#2')).rejects.toThrow(BadRequestException);
      expect(mockUsersService.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('lança BadRequestException quando a senha nova não atende a política do tenant', async () => {
      mockSettingsService.findOwn.mockResolvedValueOnce({ HR_POLITICA_SENHA: 'FORTE' });
      await expect(service.completePasswordChange('temp', 'fraca', 'fraca')).rejects.toThrow(BadRequestException);
      expect(mockUsersService.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('troca a senha, zera mustChangePassword e emite tokens finais quando não há MFA pendente', async () => {
      const result: any = await service.completePasswordChange('temp', 'SenhaForte#1', 'SenhaForte#1');
      expect(mockUsersService.updatePasswordHash).toHaveBeenCalled();
      expect(mockUsersService.setMustChangePassword).toHaveBeenCalledWith(mockUser.id, false);
      expect(result.access_token).toBeDefined();
    });

    // Achado real corrigido nesta correção: a 1ª versão emitia os tokens
    // finais direto depois da troca de senha, pulando o MFA obrigatório do
    // tenant inteiro — quem tinha as duas políticas ligadas driblava o MFA.
    it('NUNCA pula o MFA obrigatório do tenant — retorna mfaSetupRequired em vez de tokens finais', async () => {
      mockSettingsService.findOwn.mockResolvedValueOnce({ HR_MFA_OBRIGATORIO: 'true' });
      const result: any = await service.completePasswordChange('temp', 'SenhaForte#1', 'SenhaForte#1');
      expect(result.mfaSetupRequired).toBe(true);
      expect(result.access_token).toBeUndefined();
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
    });

    it('NUNCA pula o MFA já ativado pelo usuário (mfaEnabled=true) — retorna mfaRequired em vez de tokens finais', async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, mustChangePassword: true, mfaEnabled: true });
      const result: any = await service.completePasswordChange('temp', 'SenhaForte#1', 'SenhaForte#1');
      expect(result.mfaRequired).toBe(true);
      expect(result.access_token).toBeUndefined();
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

    describe('refresh — MFA obrigatório para administradores de franquia', () => {
      it('rejeita refresh válido de sessão antiga quando o MFA ainda não foi configurado', async () => {
        mockUsersService.findOne.mockResolvedValue(mockUser);
        mockUsersService.findByEmail.mockResolvedValue({ ...mockUser, refreshToken: 'stored-refresh' });
        mockUsersService.refreshTokenConfere.mockReturnValue(true);
        mockMfaService.isMfaRequired.mockReturnValue(true);

        await expect(service.refresh(mockUser.id, 'valid-refresh')).rejects.toThrow(UnauthorizedException);
        expect(mockUsersService.refreshTokenConfere).toHaveBeenCalledWith('valid-refresh', 'stored-refresh');
        expect(mockJwtService.signAsync).not.toHaveBeenCalled();
      });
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

  describe('mfaSetupStart (RN-SEC-005)', () => {
    it('gera o secret/QR code quando o tempToken é do tipo mfa-setup-required', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'mfa-setup-required' });
      mockMfaService.generateSecret.mockResolvedValue({ otpauthUrl: 'otpauth://x', qrCode: 'data:image/png;base64,x', secret: 'BASE32SECRET' });
      const result = await service.mfaSetupStart('valid-setup-temp');
      expect(mockMfaService.generateSecret).toHaveBeenCalledWith(mockUser.id);
      expect(result.secret).toBe('BASE32SECRET');
    });

    it('lança UnauthorizedException quando o tipo do token não é mfa-setup-required', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'mfa-pending' });
      await expect(service.mfaSetupStart('wrong-type-temp')).rejects.toThrow(UnauthorizedException);
    });

    it('lança UnauthorizedException quando o tempToken está expirado/inválido', async () => {
      mockJwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));
      await expect(service.mfaSetupStart('expired-temp')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('mfaSetupComplete (RN-SEC-005)', () => {
    it('ativa o MFA e só então emite os tokens finais', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'mfa-setup-required' });
      mockMfaService.verifyAndEnable.mockResolvedValue(undefined);
      mockUsersService.findOne.mockResolvedValue(mockUser);
      const result: any = await service.mfaSetupComplete('valid-setup-temp', '123456');
      expect(mockMfaService.verifyAndEnable).toHaveBeenCalledWith(mockUser.id, '123456');
      expect(result.access_token).toBeDefined();
      expect(result.refresh_token).toBeDefined();
      expect(mockUsersService.updateRefreshToken).toHaveBeenCalledWith(mockUser.id, 'signed-token');
    });

    it('lança UnauthorizedException quando o tipo do token não é mfa-setup-required', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'mfa-pending' });
      await expect(service.mfaSetupComplete('wrong-type-temp', '123456')).rejects.toThrow(UnauthorizedException);
    });

    it('propaga o erro do MfaService quando o código TOTP é inválido, sem emitir tokens', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({ sub: mockUser.id, type: 'mfa-setup-required' });
      mockMfaService.verifyAndEnable.mockRejectedValue(new BadRequestException('Código MFA inválido'));
      await expect(service.mfaSetupComplete('valid-setup-temp', '000000')).rejects.toThrow(BadRequestException);
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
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

    // BR-BIO-005
    it('desativa a biometria ao trocar a senha com sucesso', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      mockUsersService.updatePasswordHash.mockResolvedValue(undefined);
      await service.changePassword(mockUser.id, {
        currentPassword: PASSWORD, newPassword: 'NewPass@123', confirmPassword: 'NewPass@123',
      });
      expect(mockUsersService.setBiometricEnabled).toHaveBeenCalledWith(mockUser.id, false);
      // TD-M05: também revoga o refresh token
      expect(mockUsersService.updateRefreshToken).toHaveBeenCalledWith(mockUser.id, null);
    });

    it('não desativa biometria quando a troca de senha falha (senha atual incorreta)', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      await expect(
        service.changePassword(mockUser.id, {
          currentPassword: 'WrongCurrent@1', newPassword: 'NewPass@123', confirmPassword: 'NewPass@123',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockUsersService.setBiometricEnabled).not.toHaveBeenCalled();
    });
  });

  describe('verifyCurrentPassword — Excluir Conta (BR-DEL-002)', () => {
    it('retorna true quando a senha confere, sem alterar nada', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      const result = await service.verifyCurrentPassword(mockUser.id, PASSWORD);
      expect(result).toBe(true);
      expect(mockUsersService.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('retorna false quando a senha não confere', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockUsersService.findByEmail.mockResolvedValue(mockUser);
      const result = await service.verifyCurrentPassword(mockUser.id, 'SenhaErrada@1');
      expect(result).toBe(false);
    });
  });

  describe('enableBiometric (BR-BIO-002/010)', () => {
    it('ativa biometria com o deviceId informado e emite evento SIEM', async () => {
      mockUsersService.setBiometricEnabled.mockResolvedValue(undefined);
      const result = await service.enableBiometric(mockUser.id, 'device-abc');
      expect(mockUsersService.setBiometricEnabled).toHaveBeenCalledWith(mockUser.id, true, 'device-abc', expect.stringMatching(/^[0-9a-f]{64}$/));
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({ action: 'BIOMETRIC_ENABLED', userId: mockUser.id }));
      expect(result.success).toBe(true);
    });

    it('devolve o segredo de aparelho ao app e grava só o SHA-256 dele', async () => {
      mockUsersService.setBiometricEnabled.mockResolvedValue(undefined);
      const result = await service.enableBiometric(mockUser.id, 'device-abc');
      const hashGravado = mockUsersService.setBiometricEnabled.mock.calls[0][3];
      expect(result.data.userId).toBe(mockUser.id);
      expect(result.data.biometricSecret.length).toBeGreaterThanOrEqual(43); // 32 bytes base64url
      expect(hashGravado).not.toContain(result.data.biometricSecret);
      expect(hashGravado).toBe(createHash('sha256').update(result.data.biometricSecret).digest('hex'));
    });

    it('cada ativação emite um segredo novo', async () => {
      mockUsersService.setBiometricEnabled.mockResolvedValue(undefined);
      const a = await service.enableBiometric(mockUser.id, 'device-abc');
      const b = await service.enableBiometric(mockUser.id, 'device-abc');
      expect(a.data.biometricSecret).not.toBe(b.data.biometricSecret);
    });

    it('inclui deviceModel/platform no metadata do evento SIEM quando informados (Central de Segurança)', async () => {
      mockUsersService.setBiometricEnabled.mockResolvedValue(undefined);
      await service.enableBiometric(mockUser.id, 'device-abc', '127.0.0.1', 'jest-agent', 'Samsung Galaxy S24', 'Android 14');
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({
        action: 'BIOMETRIC_ENABLED',
        metadata: { deviceId: 'device-abc', deviceModel: 'Samsung Galaxy S24', platform: 'Android 14' },
      }));
    });
  });

  describe('biometricTokenLogin — digital/rosto na tela de Login, sem sessão', () => {
    const DEVICE = 'device-abc';
    let segredo: string;

    beforeEach(async () => {
      mockUsersService.setBiometricEnabled.mockResolvedValue(undefined);
      const ativacao = await service.enableBiometric(mockUser.id, DEVICE);
      segredo = ativacao.data.biometricSecret;
      const hash = mockUsersService.setBiometricEnabled.mock.calls[0][3];
      mockUsersService.findBiometricCredential.mockResolvedValue({ id: mockUser.id, biometricEnabled: true, lastDeviceId: DEVICE, biometricSecretHash: hash });
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, biometricEnabled: true, lastDeviceId: DEVICE });
      jest.clearAllMocks();
      mockJwtService.signAsync.mockResolvedValue('signed-token');
    });

    it('segredo + aparelho corretos: emite tokens pelo mesmo login() do e-mail/senha', async () => {
      const result: any = await service.biometricTokenLogin(mockUser.id, DEVICE, segredo);
      expect(result.access_token).toBe('signed-token');
      expect(result.refresh_token).toBe('signed-token');
      expect(mockUsersService.updateRefreshToken).toHaveBeenCalledWith(mockUser.id, 'signed-token');
      expect(mockUsersService.registerBiometricLogin).toHaveBeenCalledWith(mockUser.id, DEVICE);
      expect(mockLoginThrottle.registrarSucesso).toHaveBeenCalledWith(`bio:${mockUser.id}`);
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({ action: 'BIOMETRIC_LOGIN_SUCCESS' }));
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({ action: 'LOGIN_SUCCESS' }));
    });

    it.each([
      ['segredo errado', () => [mockUser.id, DEVICE, 'x'.repeat(43)], 'invalid_secret', 'BIOMETRIC_LOGIN_FAILED'],
      ['outro aparelho (BR-BIO-007)', () => [mockUser.id, 'device-outro', segredo], 'device_mismatch', 'BIOMETRIC_DEVICE_MISMATCH'],
    ])('%s: 401, falha contada, sem tokens', async (_nome, args, reason, action) => {
      await expect(service.biometricTokenLogin(...(args() as [string, string, string]))).rejects.toThrow(UnauthorizedException);
      expect(mockLoginThrottle.registrarFalha).toHaveBeenCalledWith(`bio:${mockUser.id}`);
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({ action, metadata: expect.objectContaining({ reason }) }));
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
    });

    it('biometria desativada (ex.: senha trocada/redefinida zerou o hash): 401', async () => {
      mockUsersService.findBiometricCredential.mockResolvedValue({ id: mockUser.id, biometricEnabled: false, lastDeviceId: null, biometricSecretHash: null });
      await expect(service.biometricTokenLogin(mockUser.id, DEVICE, segredo)).rejects.toThrow(UnauthorizedException);
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
    });

    it('usuário inexistente: mesma resposta 401 (sem enumerar contas)', async () => {
      mockUsersService.findBiometricCredential.mockResolvedValue(null);
      await expect(service.biometricTokenLogin(mockUser.id, DEVICE, segredo))
        .rejects.toThrow('Login biométrico indisponível neste aparelho. Entre com e-mail e senha.');
    });

    it('bloqueio progressivo ativo: recusa antes de consultar a credencial', async () => {
      mockLoginThrottle.assertNaoBloqueado.mockRejectedValueOnce(new ForbiddenException('bloqueado'));
      await expect(service.biometricTokenLogin(mockUser.id, DEVICE, segredo)).rejects.toThrow(ForbiddenException);
      expect(mockUsersService.findBiometricCredential).not.toHaveBeenCalled();
    });

    it('conta bloqueada continua barrada mesmo com a biometria certa', async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, status: 'BLOQUEADO' });
      await expect(service.biometricTokenLogin(mockUser.id, DEVICE, segredo)).rejects.toThrow(ForbiddenException);
      expect(mockUsersService.updateRefreshToken).not.toHaveBeenCalled();
    });

    it('MFA ativo continua exigido: devolve mfaRequired, não tokens', async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, mfaEnabled: true });
      const result: any = await service.biometricTokenLogin(mockUser.id, DEVICE, segredo);
      expect(result.mfaRequired).toBe(true);
      expect(result.access_token).toBeUndefined();
    });
  });

  describe('getMyAccessHistory (BR-SEC-009/010)', () => {
    it('delega ao SiemService.findByUser escopado pelo próprio usuário', async () => {
      mockSiemService.findByUser.mockResolvedValue({ data: [{ id: 'ev-1' }], meta: { total: 1, page: 1, limit: 20, totalPages: 1 } });
      const result = await service.getMyAccessHistory(mockUser.id, 1, 20);
      expect(mockSiemService.findByUser).toHaveBeenCalledWith(mockUser.id, 1, 20);
      expect(result.data).toEqual([{ id: 'ev-1' }]);
    });
  });

  describe('getMyDevices (BR-SEC-006)', () => {
    it('marca isCurrentBiometricDevice=true só para o deviceId registrado em user.lastDeviceId', async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, biometricEnabled: true, lastDeviceId: 'device-abc' });
      mockSiemService.findDevicesByUser.mockResolvedValue([
        { deviceId: 'device-abc', deviceModel: 'Samsung Galaxy S24', platform: 'Android 14', lastAccessAt: new Date() },
        { deviceId: 'device-antigo', deviceModel: 'iPhone 15', platform: 'iOS 17', lastAccessAt: new Date() },
      ]);

      const result = await service.getMyDevices(mockUser.id);

      expect(result.find((d) => d.deviceId === 'device-abc')?.isCurrentBiometricDevice).toBe(true);
      expect(result.find((d) => d.deviceId === 'device-antigo')?.isCurrentBiometricDevice).toBe(false);
    });
  });

  describe('logoutAllDevices (BR-SEC-008)', () => {
    it('revoga o refresh token único e emite LOGOUT com escopo all_devices', async () => {
      mockUsersService.updateRefreshToken.mockResolvedValue(undefined);
      const result = await service.logoutAllDevices(mockUser.id, '127.0.0.1', 'jest-agent');
      expect(mockUsersService.updateRefreshToken).toHaveBeenCalledWith(mockUser.id, null);
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({
        action: 'LOGOUT', userId: mockUser.id, metadata: { scope: 'all_devices' },
      }));
      expect(result.success).toBe(true);
    });
  });

  describe('disableBiometric (BR-BIO-010)', () => {
    it('desativa biometria e emite evento SIEM', async () => {
      mockUsersService.setBiometricEnabled.mockResolvedValue(undefined);
      const result = await service.disableBiometric(mockUser.id);
      expect(mockUsersService.setBiometricEnabled).toHaveBeenCalledWith(mockUser.id, false);
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({ action: 'BIOMETRIC_DISABLED' }));
      expect(result.success).toBe(true);
    });
  });

  describe('biometricLogin', () => {
    it('lança ForbiddenException quando o usuário não tem biometria ativada', async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, biometricEnabled: false });
      await expect(service.biometricLogin(mockUser.id, 'device-abc')).rejects.toThrow(ForbiddenException);
      expect(mockUsersService.registerBiometricLogin).not.toHaveBeenCalled();
    });

    // BR-BIO-007
    it('lança ForbiddenException quando o deviceId não bate com o último aparelho registrado', async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, biometricEnabled: true, lastDeviceId: 'device-original' });
      await expect(service.biometricLogin(mockUser.id, 'device-novo')).rejects.toThrow('Novo dispositivo detectado. Faça login com email e senha.');
      expect(mockUsersService.registerBiometricLogin).not.toHaveBeenCalled();
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({ action: 'BIOMETRIC_DEVICE_MISMATCH' }));
    });

    it('registra o login biométrico e retorna o usuário quando o dispositivo confere', async () => {
      mockUsersService.findOne
        .mockResolvedValueOnce({ ...mockUser, biometricEnabled: true, lastDeviceId: 'device-abc' })
        .mockResolvedValueOnce({ ...mockUser, biometricEnabled: true, lastDeviceId: 'device-abc' });
      mockUsersService.registerBiometricLogin.mockResolvedValue(undefined);
      const result: any = await service.biometricLogin(mockUser.id, 'device-abc');
      expect(mockUsersService.registerBiometricLogin).toHaveBeenCalledWith(mockUser.id, 'device-abc');
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({ action: 'BIOMETRIC_LOGIN_SUCCESS' }));
      expect(result.id).toBe(mockUser.id);
    });

    it('permite o primeiro login biométrico quando ainda não há lastDeviceId registrado', async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, biometricEnabled: true, lastDeviceId: null });
      mockUsersService.registerBiometricLogin.mockResolvedValue(undefined);
      await service.biometricLogin(mockUser.id, 'device-abc');
      expect(mockUsersService.registerBiometricLogin).toHaveBeenCalledWith(mockUser.id, 'device-abc');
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
      // TD-M05: revoga sessões e biometria ao redefinir a senha
      expect(mockUsersService.updateRefreshToken).toHaveBeenCalledWith(validUser.id, null);
      expect(mockUsersService.setBiometricEnabled).toHaveBeenCalledWith(validUser.id, false);
    });
  });

  // RN-QA-012: Sidebar do painel precisa saber os módulos habilitados do tenant pra
  // não oferecer links pra módulos que ModuleAccessGuard vai rejeitar com 403.
  describe('me', () => {
    it('inclui tenantEnabledModules quando o usuário pertence a um tenant', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockTenantsService.findOne.mockResolvedValue({ id: 'tenant-1', enabledModules: { motoristas: { habilitado: true, itens: {} } } });

      const result = await service.me('user-uuid-1');

      expect(mockTenantsService.findOne).toHaveBeenCalledWith('tenant-1');
      expect((result as any).tenantEnabledModules).toEqual({ motoristas: { habilitado: true, itens: {} } });
    });

    it('não busca tenant e não inclui tenantEnabledModules para usuário sem tenantId (MASTER_ADMIN)', async () => {
      mockUsersService.findOne.mockResolvedValue({ ...mockUser, tenantId: null });

      const result = await service.me('user-uuid-1');

      expect(mockTenantsService.findOne).not.toHaveBeenCalled();
      expect((result as any).tenantEnabledModules).toBeUndefined();
    });
  });
});
