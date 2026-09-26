import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { verifyPassword } from '../common/utils/password.util';
import { UsersService } from './users.service';
import { User, UserStatus } from './entities/user.entity';
import { Role } from '../roles/roles.enum';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const PASSWORD = 'Pass@123';
const HASH = bcrypt.hashSync(PASSWORD, 10);

const makeUser = (overrides: Partial<User> = {}): Partial<User> => ({
  id: 'user-1',
  name: 'Test User',
  email: 'test@td.com',
  role: Role.TENANT_ADMIN,
  tenantId: 'tenant-A',
  passwordHash: HASH,
  status: UserStatus.ATIVO,
  ...overrides,
});

const mockQueryBuilder: any = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getCount: jest.fn().mockResolvedValue(1),
  getMany: jest.fn().mockResolvedValue([makeUser()]),
  getOne: jest.fn().mockResolvedValue(makeUser()),
};

const mockRepo = {
  findOne: jest.fn(),
  find: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
};

const mockEmailService = { credenciaisFuncionario: jest.fn() };
const mockConfigService = { get: jest.fn().mockReturnValue('http://localhost:3000') };
const mockAuditLogs = { log: jest.fn().mockResolvedValue(undefined) };

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: mockRepo },
        { provide: EmailService, useValue: mockEmailService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: AuditLogsService, useValue: mockAuditLogs },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);
    Object.values(mockQueryBuilder).forEach((fn: any) => {
      if (typeof fn === 'function' && fn.mockReturnThis) fn.mockReturnThis();
    });
    mockQueryBuilder.getCount.mockResolvedValue(1);
    mockQueryBuilder.getMany.mockResolvedValue([makeUser()]);
    mockQueryBuilder.getOne.mockResolvedValue(makeUser());
    mockRepo.update.mockResolvedValue({ affected: 1 });
    mockRepo.softDelete.mockResolvedValue({ affected: 1 });
  });

  describe('create', () => {
    it('cria usuário com hash de senha em Argon2id (nunca plain text)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const captured: any = {};
      mockRepo.create.mockImplementation((data: any) => { Object.assign(captured, data); return data; });
      mockRepo.save.mockResolvedValue({ id: 'new-1', ...captured });

      await service.create({ email: 'new@td.com', password: PASSWORD, name: 'New', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' } as any);

      expect(captured.passwordHash).toBeDefined();
      expect(captured.passwordHash).not.toBe(PASSWORD);
      expect(captured.passwordHash).toMatch(/^\$argon2id\$/);
      expect(await verifyPassword(captured.passwordHash, PASSWORD)).toBe(true);
    });

    it('lança ConflictException quando e-mail já existe', async () => {
      mockRepo.findOne.mockResolvedValue(makeUser());
      await expect(
        service.create({ email: 'test@td.com', password: PASSWORD, name: 'Dup', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('não retorna passwordHash na resposta', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const user: any = { id: 'new-1', email: 'new@td.com', passwordHash: HASH };
      mockRepo.create.mockReturnValue(user);
      mockRepo.save.mockResolvedValue(user);

      const result = await service.create({ email: 'new@td.com', password: PASSWORD, name: 'U', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' } as any);

      expect(result.passwordHash).toBeUndefined();
    });

    // Achado real (Auditoria Enterprise Platinum): .save() devolve o mesmo
    // objeto em memória, ignorando `select: false` da entidade — só
    // passwordHash era removido da resposta, os outros campos sensíveis não.
    it('não retorna mfaSecret/refreshToken/resetPasswordToken/resetPasswordExpiry na resposta', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const user: any = {
        id: 'new-1', email: 'new@td.com', passwordHash: HASH,
        mfaSecret: 'segredo-totp', refreshToken: 'hash-refresh',
        resetPasswordToken: 'token-reset', resetPasswordExpiry: new Date(),
      };
      mockRepo.create.mockReturnValue(user);
      mockRepo.save.mockResolvedValue(user);

      const result = await service.create({ email: 'new@td.com', password: PASSWORD, name: 'U', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' } as any);

      expect(result.mfaSecret).toBeUndefined();
      expect(result.refreshToken).toBeUndefined();
      expect(result.resetPasswordToken).toBeUndefined();
      expect(result.resetPasswordExpiry).toBeUndefined();
    });

    // Achado real (Auditoria Enterprise Platinum): reproduzido ao vivo — um
    // ator SUPER_ADMIN conseguia criar uma conta MASTER_ADMIN livremente,
    // apesar de só MASTER_ADMIN poder excluir usuário (assimetria que o
    // próprio código já reconhecia como hierarquia real, TD-A12).
    it('bloqueia SUPER_ADMIN de criar uma conta MASTER_ADMIN', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(
        service.create(
          { email: 'novo-master@td.com', password: PASSWORD, name: 'Tentativa', role: Role.MASTER_ADMIN } as any,
          { sub: 'ator-1', role: Role.SUPER_ADMIN },
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('permite MASTER_ADMIN criar outra conta MASTER_ADMIN', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const user: any = { id: 'new-1', email: 'novo-master@td.com', role: Role.MASTER_ADMIN };
      mockRepo.create.mockReturnValue(user);
      mockRepo.save.mockResolvedValue(user);

      await expect(
        service.create(
          { email: 'novo-master@td.com', password: PASSWORD, name: 'OK', role: Role.MASTER_ADMIN } as any,
          { sub: 'ator-1', role: Role.MASTER_ADMIN },
        ),
      ).resolves.toBeDefined();
    });

    it('envia e-mail de boas-vindas com as credenciais quando sendWelcomeEmail=true (ex.: admin de franquia)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const user: any = { id: 'new-1', email: 'franquia@td.com', passwordHash: HASH };
      mockRepo.create.mockReturnValue(user);
      mockRepo.save.mockResolvedValue(user);

      await service.create({
        email: 'franquia@td.com', password: PASSWORD, name: 'Admin Franquia',
        role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sendWelcomeEmail: true,
      } as any);

      expect(mockEmailService.credenciaisFuncionario).toHaveBeenCalledWith(
        'franquia@td.com', 'Admin Franquia', 'franquia@td.com', PASSWORD, 'http://localhost:3000/login',
      );
    });

    it('não envia e-mail quando sendWelcomeEmail não é passado', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const user: any = { id: 'new-1', email: 'sem-email@td.com', passwordHash: HASH };
      mockRepo.create.mockReturnValue(user);
      mockRepo.save.mockResolvedValue(user);

      await service.create({ email: 'sem-email@td.com', password: PASSWORD, name: 'U', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' } as any);

      expect(mockEmailService.credenciaisFuncionario).not.toHaveBeenCalled();
    });

    it('nunca persiste o campo sendWelcomeEmail na entidade User', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const captured: any = {};
      mockRepo.create.mockImplementation((data: any) => { Object.assign(captured, data); return data; });
      mockRepo.save.mockResolvedValue({ id: 'new-1', ...captured });

      await service.create({
        email: 'x@td.com', password: PASSWORD, name: 'X', role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sendWelcomeEmail: true,
      } as any);

      expect(captured.sendWelcomeEmail).toBeUndefined();
    });
  });

  describe('findOne', () => {
    it('lança NotFoundException quando usuário não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('ghost')).rejects.toThrow(NotFoundException);
    });

    it('retorna usuário existente', async () => {
      mockRepo.findOne.mockResolvedValue(makeUser());
      const result = await service.findOne('user-1');
      expect(result.id).toBe('user-1');
    });
  });

  describe('softDelete', () => {
    it('executa softDelete (não deleta fisicamente) e audita', async () => {
      mockRepo.findOne.mockResolvedValue(makeUser());
      await service.softDelete('user-1', { sub: 'admin-1' });
      expect(mockRepo.softDelete).toHaveBeenCalledWith('user-1');
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'USER_DELETED', resourceId: 'user-1', userId: 'admin-1' }));
    });

    it('lança NotFoundException para usuário inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.softDelete('ghost')).rejects.toThrow(NotFoundException);
    });
  });

  describe('TD-A12 — auditoria de ações administrativas', () => {
    it('update audita USER_ROLE_CHANGED com o antes/depois quando o papel muda', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makeUser({ role: Role.TENANT_ADMIN }))
        .mockResolvedValueOnce(makeUser({ role: Role.MASTER_ADMIN }));
      await service.update('user-1', { role: Role.MASTER_ADMIN } as any, { sub: 'admin-1', role: Role.MASTER_ADMIN });
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'USER_ROLE_CHANGED',
        metadata: expect.objectContaining({ diff: { role: { de: Role.TENANT_ADMIN, para: Role.MASTER_ADMIN } } }),
      }));
    });

    // Achado real (Auditoria Enterprise Platinum): reproduzido ao vivo —
    // update() bloqueia SUPER_ADMIN promovendo alguém a MASTER_ADMIN.
    it('bloqueia SUPER_ADMIN de promover um usuário a MASTER_ADMIN', async () => {
      mockRepo.findOne.mockResolvedValueOnce(makeUser({ role: Role.TENANT_ADMIN }));
      await expect(
        service.update('user-1', { role: Role.MASTER_ADMIN } as any, { sub: 'ator-1', role: Role.SUPER_ADMIN }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    // O formulário de edição sempre reenvia o role atual, mesmo sem
    // alterá-lo — editar outro campo (ex.: telefone) de uma conta que JÁ
    // era MASTER_ADMIN não pode travar por causa disso.
    it('permite SUPER_ADMIN editar outros campos de uma conta que já era MASTER_ADMIN, sem mudar o papel', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makeUser({ role: Role.MASTER_ADMIN }))
        .mockResolvedValueOnce(makeUser({ role: Role.MASTER_ADMIN, phone: '11999999999' }));
      await expect(
        service.update('user-1', { role: Role.MASTER_ADMIN, phone: '11999999999' } as any, { sub: 'ator-1', role: Role.SUPER_ADMIN }),
      ).resolves.toBeDefined();
      expect(mockRepo.update).toHaveBeenCalled();
    });

    it('create audita USER_CREATED', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'novo-1', ...v }));
      await service.create({ email: 'x@td.com', password: PASSWORD, name: 'X', role: Role.MANAGER, tenantId: 'tenant-A' } as any, { sub: 'admin-1' });
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'USER_CREATED', userId: 'admin-1' }));
    });
  });

  describe('updateRefreshToken', () => {
    it('armazena hash do refreshToken (nunca plain text)', async () => {
      let storedHash: string | null = null;
      mockRepo.update.mockImplementation((_id: any, data: any) => {
        storedHash = data.refreshToken;
        return Promise.resolve({ affected: 1 });
      });

      await service.updateRefreshToken('user-1', 'raw-refresh-token');

      expect(storedHash).not.toBe('raw-refresh-token');
      expect(storedHash).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(service.refreshTokenConfere('raw-refresh-token', storedHash)).toBe(true);
    });

    // Regressão do achado de 2026-09-25: com bcrypt (só 72 bytes), um refresh
    // JWT ANTIGO do mesmo usuário conferia com o hash do atual.
    it('refresh antigo do mesmo usuário NÃO confere com o hash do atual (72 primeiros bytes iguais)', () => {
      const prefixo = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJmM2EzZDgzNy1mYjVhLTQ0OWMt'; // 73 bytes em comum
      const antigo = `${prefixo}ANTIGO.assinatura1`;
      const atual = `${prefixo}ATUAL.assinatura2`;
      expect(antigo.slice(0, 72)).toBe(atual.slice(0, 72));
      expect(service.refreshTokenConfere(antigo, service.hashRefreshToken(atual))).toBe(false);
      expect(service.refreshTokenConfere(atual, service.hashRefreshToken(atual))).toBe(true);
    });

    it('hash legado em bcrypt não é mais aceito (força novo login uma vez)', async () => {
      const legado = await bcrypt.hash('raw-refresh-token', 4);
      expect(service.refreshTokenConfere('raw-refresh-token', legado)).toBe(false);
      expect(service.refreshTokenConfere('raw-refresh-token', null)).toBe(false);
    });

    it('armazena null quando token é null (logout)', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      await service.updateRefreshToken('user-1', null);
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { refreshToken: null });
    });
  });

  describe('setBiometricEnabled', () => {
    // Regressão: sem estes campos no select, AuthService.biometricLogin lia
    // biometricEnabled=undefined e recusava (403) toda conta com biometria ativa.
    it('findOne traz biometricEnabled/lastDeviceId/lastBiometricLoginAt (lidos pelo login biométrico)', async () => {
      mockRepo.findOne.mockResolvedValue(makeUser());
      await service.findOne('user-1');
      expect(mockRepo.findOne).toHaveBeenCalledWith(expect.objectContaining({
        select: expect.objectContaining({ biometricEnabled: true, lastDeviceId: true, lastBiometricLoginAt: true }),
      }));
    });

    it('ativa a biometria e grava o deviceId informado', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      await service.setBiometricEnabled('user-1', true, 'device-abc');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { biometricEnabled: true, lastDeviceId: 'device-abc', biometricSecretHash: null });
    });

    it('ativa gravando o hash do segredo de aparelho', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      await service.setBiometricEnabled('user-1', true, 'device-abc', 'a'.repeat(64));
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { biometricEnabled: true, lastDeviceId: 'device-abc', biometricSecretHash: 'a'.repeat(64) });
    });

    it('desativar zera o hash do segredo junto (trocar/redefinir senha invalida o login biométrico)', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      await service.setBiometricEnabled('user-1', false, 'device-abc', 'a'.repeat(64));
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { biometricEnabled: false, lastDeviceId: null, biometricSecretHash: null });
    });

    it('desativa a biometria e limpa o lastDeviceId, mesmo se um deviceId for passado', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      await service.setBiometricEnabled('user-1', false, 'device-abc');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { biometricEnabled: false, lastDeviceId: null, biometricSecretHash: null });
    });
  });

  describe('registerBiometricLogin', () => {
    it('atualiza lastBiometricLoginAt e lastDeviceId', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      await service.registerBiometricLogin('user-1', 'device-abc');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { lastBiometricLoginAt: expect.any(Date), lastDeviceId: 'device-abc' });
    });
  });

  describe('storeResetToken / clearResetToken', () => {
    it('armazena o HASH (sha256) do token, nunca o valor cru — achado real: banco vazado não pode virar um reset de senha pronto pra uso', async () => {
      const expiry = new Date(Date.now() + 3_600_000);
      await service.storeResetToken('user-1', 'tok-abc', expiry);
      const hashEsperado = createHash('sha256').update('tok-abc').digest('hex');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', {
        resetPasswordToken: hashEsperado,
        resetPasswordExpiry: expiry,
      });
      expect(mockRepo.update).not.toHaveBeenCalledWith('user-1', expect.objectContaining({ resetPasswordToken: 'tok-abc' }));
    });

    it('limpa token após uso', async () => {
      await service.clearResetToken('user-1');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', {
        resetPasswordToken: null,
        resetPasswordExpiry: null,
      });
    });
  });

  describe('updatePreferredTheme', () => {
    it('persiste o tema escolhido e retorna o usuário atualizado', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      mockRepo.findOne.mockResolvedValue(makeUser({ preferredTheme: 'gold' } as any));

      const result = await service.updatePreferredTheme('user-1', 'gold');

      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { preferredTheme: 'gold' });
      expect((result as any).preferredTheme).toBe('gold');
    });
  });

  describe('updateNotificationPreferences', () => {
    it('persiste som/volume/vibração juntos e retorna o usuário atualizado', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      const prefs = { notificationSoundId: 'digital_ring', notificationVolume: 80, vibrationMode: 'strong', newRideSoundId: 'crystal', notificationRepeatMode: 'thrice' };
      mockRepo.findOne.mockResolvedValue(makeUser(prefs as any));

      const result = await service.updateNotificationPreferences('user-1', prefs);

      expect(mockRepo.update).toHaveBeenCalledWith('user-1', prefs);
      expect((result as any).notificationSoundId).toBe('digital_ring');
      expect((result as any).notificationVolume).toBe(80);
      expect((result as any).vibrationMode).toBe('strong');
      expect((result as any).newRideSoundId).toBe('crystal');
      expect((result as any).notificationRepeatMode).toBe('thrice');
    });
  });

  describe('isolamento multi-tenant (RN-QA-006)', () => {
    it('findAll filtra por tenantId na query', async () => {
      await service.findAll('tenant-A');
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        { tenantId: 'tenant-A' },
      );
    });
  });

  describe('findByIds', () => {
    it('retorna vazio sem consultar o banco quando a lista é vazia', async () => {
      const result = await service.findByIds([]);
      expect(result).toEqual([]);
      expect(mockRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('busca por múltiplos ids, deduplicando', async () => {
      mockQueryBuilder.getMany.mockResolvedValue([makeUser({ id: 'u1' }), makeUser({ id: 'u2' })]);
      const result = await service.findByIds(['u1', 'u2', 'u1']);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('user.id IN (:...ids)', { ids: ['u1', 'u2'] });
      expect(result).toHaveLength(2);
    });
  });

  describe('invalidateRefreshTokensByTenant', () => {
    it('zera o refreshToken de todos os usuários do tenant', async () => {
      const qb = { update: jest.fn().mockReturnThis(), set: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), execute: jest.fn().mockResolvedValue({}) };
      mockRepo.createQueryBuilder.mockReturnValueOnce(qb as any);
      await service.invalidateRefreshTokensByTenant('tenant-A');
      expect(qb.set).toHaveBeenCalledWith({ refreshToken: null });
      expect(qb.where).toHaveBeenCalledWith('tenant_id = :tenantId', { tenantId: 'tenant-A' });
    });
  });

  describe('findByEmail', () => {
    it('busca por e-mail incluindo passwordHash/refreshToken (login)', async () => {
      mockQueryBuilder.getOne.mockResolvedValue(makeUser());
      const result = await service.findByEmail('test@td.com');
      expect(mockQueryBuilder.addSelect).toHaveBeenCalledWith(['user.passwordHash', 'user.refreshToken']);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('user.email = :email', { email: 'test@td.com' });
      expect(result).toBeDefined();
    });
  });

  describe('findByResetToken', () => {
    it('busca pelo HASH (sha256) do token cru recebido, nunca pelo valor em claro', async () => {
      mockQueryBuilder.getOne.mockResolvedValue(makeUser());
      await service.findByResetToken('token-123');
      const hashEsperado = createHash('sha256').update('token-123').digest('hex');
      expect(mockQueryBuilder.addSelect).toHaveBeenCalledWith(['user.resetPasswordToken', 'user.resetPasswordExpiry']);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('user.reset_password_token = :token', { token: hashEsperado });
    });
  });

  describe('métodos de persistência dedicados (nunca expostos via PATCH genérico)', () => {
    it('updatePasswordHash grava o hash informado', async () => {
      await service.updatePasswordHash('user-1', 'novo-hash');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { passwordHash: 'novo-hash' });
    });

    it('setMustChangePassword grava a flag informada', async () => {
      await service.setMustChangePassword('user-1', true);
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { mustChangePassword: true });
    });

    it('bumpTokenVersion incrementa e devolve o novo valor', async () => {
      (mockRepo as any).increment = jest.fn().mockResolvedValue({});
      mockRepo.findOne.mockResolvedValue({ id: 'user-1', tokenVersion: 3 });
      const result = await service.bumpTokenVersion('user-1');
      expect((mockRepo as any).increment).toHaveBeenCalledWith({ id: 'user-1' }, 'tokenVersion', 1);
      expect(result).toBe(3);
    });

    it('updatePreferredLanguage persiste e retorna o usuário', async () => {
      mockRepo.findOne.mockResolvedValue(makeUser({ preferredLanguage: 'en-US' } as any));
      const result = await service.updatePreferredLanguage('user-1', 'en-US');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { preferredLanguage: 'en-US' });
      expect((result as any).preferredLanguage).toBe('en-US');
    });

    it('setBiometricEnabled grava o deviceId ao ativar', async () => {
      await service.setBiometricEnabled('user-1', true, 'device-abc');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { biometricEnabled: true, lastDeviceId: 'device-abc', biometricSecretHash: null });
    });

    it('setBiometricEnabled limpa o lastDeviceId ao desativar, mesmo se um deviceId for passado', async () => {
      await service.setBiometricEnabled('user-1', false, 'device-abc');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { biometricEnabled: false, lastDeviceId: null, biometricSecretHash: null });
    });

    it('registerBiometricLogin grava o horário e o deviceId', async () => {
      await service.registerBiometricLogin('user-1', 'device-abc');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', expect.objectContaining({ lastDeviceId: 'device-abc', lastBiometricLoginAt: expect.any(Date) }));
    });

    it('storeResetToken grava o hash do token e a expiração', async () => {
      const expiry = new Date();
      await service.storeResetToken('user-1', 'token-123', expiry);
      const hashEsperado = createHash('sha256').update('token-123').digest('hex');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { resetPasswordToken: hashEsperado, resetPasswordExpiry: expiry });
    });

    it('clearResetToken limpa token e expiração', async () => {
      await service.clearResetToken('user-1');
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { resetPasswordToken: null, resetPasswordExpiry: null });
    });

    it('updateStatus altera o status e retorna o usuário atualizado', async () => {
      mockRepo.findOne.mockResolvedValue(makeUser({ status: UserStatus.BLOQUEADO }));
      const result = await service.updateStatus('user-1', UserStatus.BLOQUEADO);
      expect(mockRepo.update).toHaveBeenCalledWith('user-1', { status: UserStatus.BLOQUEADO });
      expect(result.status).toBe(UserStatus.BLOQUEADO);
    });
  });
});
