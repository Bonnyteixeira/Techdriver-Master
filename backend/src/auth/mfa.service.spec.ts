import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import * as speakeasy from 'speakeasy';
import * as bcrypt from 'bcryptjs';
import { MfaService, MFA_REQUIRED_ROLES } from './mfa.service';
import { User } from '../users/entities/user.entity';
import { Role } from '../roles/roles.enum';

const mockSecret = speakeasy.generateSecret({ length: 20 });

const baseUser = {
  id: 'user-1',
  email: 'test@td.com',
  role: Role.TENANT_ADMIN,
  passwordHash: bcrypt.hashSync('Pass@123', 10),
  mfaEnabled: false,
  mfaSecret: mockSecret.base32,
};

// QueryBuilder encadeável — getOne() retornará o valor configurado por cada teste
const mockQB: any = {
  addSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  getOne: jest.fn(),
};

const mockUserRepo = {
  findOne: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockQB),
};

describe('MfaService', () => {
  let service: MfaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MfaService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
      ],
    }).compile();

    service = module.get<MfaService>(MfaService);
    jest.clearAllMocks();
    mockUserRepo.createQueryBuilder.mockReturnValue(mockQB);
    mockQB.addSelect.mockReturnThis();
    mockQB.where.mockReturnThis();
    mockUserRepo.update.mockResolvedValue({ affected: 1 });
  });

  describe('isMfaRequired', () => {
    it.each(MFA_REQUIRED_ROLES)('retorna true para role obrigatório: %s', (role) => {
      expect(service.isMfaRequired(role)).toBe(true);
    });

    // RBAC Closure Audit (item 2 §10): papéis funcionais com escopo global de
    // dado sensível (LGPD/PII, trilhas financeiras/SIEM) passam a exigir MFA.
    it('SUPPORT_ADMIN e AUDITOR_ADMIN exigem MFA', () => {
      expect(service.isMfaRequired(Role.SUPPORT_ADMIN)).toBe(true);
      expect(service.isMfaRequired(Role.AUDITOR_ADMIN)).toBe(true);
    });

    it('retorna false para DRIVER', () => {
      expect(service.isMfaRequired(Role.DRIVER)).toBe(false);
    });
  });

  describe('generateSecret', () => {
    it('retorna otpauthUrl e qrCode em base64', async () => {
      mockUserRepo.findOne.mockResolvedValue({ ...baseUser });

      const result = await service.generateSecret('user-1');

      expect(result.otpauthUrl).toBeDefined();
      expect(result.qrCode).toMatch(/^data:image\/png;base64,/);
    });

    it('lança BadRequestException quando usuário não existe', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);
      await expect(service.generateSecret('ghost')).rejects.toThrow(BadRequestException);
    });
  });

  describe('generateSecret — MFA já ativo (achado de segurança)', () => {
    it('recusa com 409 e NÃO sobrescreve o mfaSecret quando o MFA já está ativo', async () => {
      mockUserRepo.findOne.mockResolvedValueOnce({ ...baseUser, mfaEnabled: true });
      await expect(service.generateSecret('user-1')).rejects.toThrow(ConflictException);
      expect(mockUserRepo.update).not.toHaveBeenCalled();
    });

    it('continua gerando normalmente quando o MFA ainda não foi ativado', async () => {
      mockUserRepo.findOne.mockResolvedValueOnce({ ...baseUser, mfaEnabled: false });
      await expect(service.generateSecret('user-1')).resolves.toHaveProperty('secret');
      expect(mockUserRepo.update).toHaveBeenCalledWith('user-1', expect.objectContaining({ mfaSecret: expect.any(String) }));
    });
  });

  describe('verifyAndEnable', () => {
    it('ativa MFA quando código TOTP é válido', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, mfaSecret: mockSecret.base32 });

      const validCode = speakeasy.totp({ secret: mockSecret.base32, encoding: 'base32' });
      await service.verifyAndEnable('user-1', validCode);

      expect(mockUserRepo.update).toHaveBeenCalledWith('user-1', { mfaEnabled: true });
    });

    it('lança BadRequestException quando código é inválido', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, mfaSecret: mockSecret.base32 });
      await expect(service.verifyAndEnable('user-1', '000000')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException quando usuário não tem secret gerado', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, mfaSecret: null });
      await expect(service.verifyAndEnable('user-1', '123456')).rejects.toThrow(BadRequestException);
    });
  });

  describe('validateCode', () => {
    it('retorna true para código TOTP válido', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, mfaEnabled: true, mfaSecret: mockSecret.base32 });
      const validCode = speakeasy.totp({ secret: mockSecret.base32, encoding: 'base32' });
      expect(await service.validateCode('user-1', validCode)).toBe(true);
    });

    it('retorna false para código TOTP inválido', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, mfaEnabled: true, mfaSecret: mockSecret.base32 });
      expect(await service.validateCode('user-1', '000000')).toBe(false);
    });

    it('retorna false quando usuário não tem mfaSecret', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, mfaSecret: null });
      expect(await service.validateCode('user-1', '123456')).toBe(false);
    });
  });

  describe('disable — RN-SEC-005', () => {
    it('lança BadRequestException para MASTER_ADMIN (MFA obrigatório)', async () => {
      // baseUser.mfaEnabled=false, então a checagem de TOTP nem entra em jogo
      // aqui — o teste cobre especificamente o bloqueio por role.
      const admin = { ...baseUser, role: Role.MASTER_ADMIN };
      mockQB.getOne.mockResolvedValue(admin);
      // senha correta para chegar na verificação do role
      await expect(service.disable('user-1', 'Pass@123', '000000')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException para SUPER_ADMIN (MFA obrigatório)', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, role: Role.SUPER_ADMIN });
      await expect(service.disable('user-1', 'Pass@123', '000000')).rejects.toThrow(BadRequestException);
    });

    it.each([Role.FINANCIAL_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE])(
      'lança BadRequestException para %s (MFA obrigatório)',
      async (role) => {
        mockQB.getOne.mockResolvedValue({ ...baseUser, role });
        await expect(service.disable('user-1', 'Pass@123', '000000')).rejects.toThrow(BadRequestException);
      },
    );

    it('lança UnauthorizedException quando senha está incorreta', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser });
      await expect(service.disable('user-1', 'SenhaErrada@1', '000000')).rejects.toThrow(UnauthorizedException);
    });

    // Fechamento pra produção (2026-09-22) — achado real: disable() só exigia
    // senha, nunca o código TOTP corrente. Um atacante com só a senha
    // comprometida (sem o dispositivo TOTP) conseguia desligar o 2º fator —
    // exatamente o cenário que o MFA existe pra cobrir.
    it('lança UnauthorizedException quando o código TOTP está incorreto, mesmo com senha certa', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, role: Role.DRIVER, mfaEnabled: true, mfaSecret: mockSecret.base32 });
      await expect(service.disable('user-1', 'Pass@123', '000000')).rejects.toThrow(UnauthorizedException);
      expect(mockUserRepo.update).not.toHaveBeenCalled();
    });

    it('lança UnauthorizedException quando nenhum código é enviado', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, role: Role.DRIVER, mfaEnabled: true, mfaSecret: mockSecret.base32 });
      await expect(service.disable('user-1', 'Pass@123', undefined as unknown as string)).rejects.toThrow(UnauthorizedException);
    });

    it('desativa MFA quando senha e código TOTP corrente estão corretos', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, role: Role.DRIVER, mfaEnabled: true, mfaSecret: mockSecret.base32 });
      const validCode = speakeasy.totp({ secret: mockSecret.base32, encoding: 'base32' });
      await service.disable('user-1', 'Pass@123', validCode);
      expect(mockUserRepo.update).toHaveBeenCalledWith('user-1', { mfaEnabled: false, mfaSecret: null });
    });

    it('desativa MFA só com senha quando o usuário nunca chegou a ativar o MFA (mfaEnabled=false)', async () => {
      mockQB.getOne.mockResolvedValue({ ...baseUser, role: Role.DRIVER, mfaEnabled: false });
      await service.disable('user-1', 'Pass@123', '');
      expect(mockUserRepo.update).toHaveBeenCalledWith('user-1', { mfaEnabled: false, mfaSecret: null });
    });
  });
});
