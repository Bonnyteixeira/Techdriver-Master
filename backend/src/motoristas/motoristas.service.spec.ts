import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';
import { MotoristasService } from './motoristas.service';
import { Motorista, MotoristaSatus, MotoristaOnlineStatus } from './entities/motorista.entity';
import { DriverServiceOption } from './entities/driver-service-option.entity';
import { DriverOnlineSession } from './entities/driver-online-session.entity';
import { DriverDocument } from './entities/driver-document.entity';
import { DriverDocumentType } from './entities/driver-document-type.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { DriverBillingPlan } from '../billing-plans/entities/driver-billing-plan.entity';
import { EmailService } from '../email/email.service';
import { LgpdService } from '../lgpd/lgpd.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { TenantsService } from '../tenants/tenants.service';
import { Role } from '../roles/roles.enum';
import { DiariaElegibilidadeService } from '../billing-plans/diaria-elegibilidade.service';

const mockDiaria = { exigeDiariaPendente: jest.fn().mockResolvedValue(false) };

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u1' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-2', sub: 'u2' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: 'u3' };

const mockMotorista: Partial<Motorista> = {
  id: 'motorista-uuid-1',
  tenantId: 'tenant-1',
  name: 'João Silva',
  email: 'joao@test.com',
  cpf: '123.456.789-00',
  status: MotoristaSatus.PENDENTE,
  rating: 0,
  totalRides: 0,
  balance: 0,
  suspensionReason: null,
};

// QueryBuilder chain mock — all methods return `this` by default
const qbMock: any = {
  where: jest.fn(),
  andWhere: jest.fn(),
  skip: jest.fn(),
  take: jest.fn(),
  orderBy: jest.fn(),
  select: jest.fn(),
  addSelect: jest.fn(),
  limit: jest.fn(),
  getCount: jest.fn(),
  getMany: jest.fn(),
  getRawMany: jest.fn(),
  getRawOne: jest.fn(),
  clone: jest.fn(),
};
Object.values(qbMock).forEach((fn: any) => {
  if (typeof fn === 'function') fn.mockReturnValue(qbMock);
});
qbMock.getRawMany.mockResolvedValue([]);

const mockRepo = {
  createQueryBuilder: jest.fn().mockReturnValue(qbMock),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
  manager: {
    query: jest.fn().mockResolvedValue([]),
    // Cadastro pelo painel: conta do app + motorista na mesma transação.
    transaction: jest.fn(async (cb: (m: unknown) => unknown) => cb(mockTxManager)),
  },
};
// Repositório de User dentro da transação (acesso ao app gerado no cadastro).
const mockUserRepo = {
  findOne: jest.fn().mockResolvedValue(null),
  create: jest.fn((d) => d),
  save: jest.fn(async (d) => ({ id: 'user-novo', ...d })),
  update: jest.fn().mockResolvedValue(undefined),
  increment: jest.fn().mockResolvedValue(undefined),
};
const mockTxManager = {
  getRepository: (entity: unknown) => (entity === User ? mockUserRepo : mockRepo),
  query: jest.fn().mockResolvedValue([]),
};

const mockDriverServiceOptionRepo = { find: jest.fn().mockResolvedValue([]), update: jest.fn().mockResolvedValue(undefined), save: jest.fn(async (d: unknown) => d), create: jest.fn((d: unknown) => d) };
const mockCustomServiceRepo = { findBy: jest.fn().mockResolvedValue([]), find: jest.fn().mockResolvedValue([]) };
const mockBillingPlanRepo = { findOne: jest.fn().mockResolvedValue(null) };
const mockUsersService = { findByEmail: jest.fn().mockResolvedValue(null), update: jest.fn().mockResolvedValue(undefined) };
const mockTenantsService = { findOne: jest.fn().mockResolvedValue({ id: 'tenant-1', name: 'Franquia', status: 'ATIVO' }) };
// Porteiro de elegibilidade (M-07): por padrão sem exigência documental e com 1 veículo ATIVO.
const mockDriverDocumentRepo = { find: jest.fn().mockResolvedValue([]) };
const mockDriverDocumentTypeRepo = { find: jest.fn().mockResolvedValue([]) };
const mockVeiculoRepo = { count: jest.fn().mockResolvedValue(1) };
// Motorista "apto" pra passar no porteiro de elegibilidade nas transições p/ ATIVO.
const motoristaApto = { cnhNumber: '12345678900', cnhExpiry: null };
const mockNotifications = { create: jest.fn(), notifyWithPush: jest.fn().mockResolvedValue(undefined) };

const onlineSessionQbMock: any = {
  where: jest.fn(),
  andWhere: jest.fn(),
  select: jest.fn(),
  setParameters: jest.fn(),
  getRawOne: jest.fn(),
};
Object.values(onlineSessionQbMock).forEach((fn: any) => {
  if (typeof fn === 'function' && fn !== onlineSessionQbMock.getRawOne) fn.mockReturnValue(onlineSessionQbMock);
});
const mockOnlineSessionRepo = {
  create: jest.fn((data) => data),
  save: jest.fn().mockResolvedValue({}),
  findOne: jest.fn(),
  update: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(onlineSessionQbMock),
};

describe('MotoristasService', () => {
  let service: MotoristasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MotoristasService,
        { provide: getRepositoryToken(Motorista), useValue: mockRepo },
        { provide: getRepositoryToken(DriverServiceOption), useValue: mockDriverServiceOptionRepo },
        { provide: getRepositoryToken(CustomService), useValue: mockCustomServiceRepo },
        { provide: getRepositoryToken(DriverOnlineSession), useValue: mockOnlineSessionRepo },
        { provide: getRepositoryToken(DriverBillingPlan), useValue: mockBillingPlanRepo },
        { provide: getRepositoryToken(DriverDocument), useValue: mockDriverDocumentRepo },
        { provide: getRepositoryToken(DriverDocumentType), useValue: mockDriverDocumentTypeRepo },
        { provide: getRepositoryToken(Veiculo), useValue: mockVeiculoRepo },
        { provide: EmailService, useValue: { boasVindas: jest.fn(), motoristaAprovado: jest.fn(), otpVerificacao: jest.fn(), corridaFinalizada: jest.fn() } },
        { provide: LgpdService, useValue: { recordConsent: jest.fn() } },
        { provide: AuditLogsService, useValue: { log: jest.fn(), findAll: jest.fn() } },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: UsersService, useValue: mockUsersService },
        { provide: TenantsService, useValue: mockTenantsService },
        { provide: DiariaElegibilidadeService, useValue: mockDiaria },
      ],
    }).compile();

    service = module.get<MotoristasService>(MotoristasService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(qbMock);
    // Re-apply chainable returns after clearAllMocks
    Object.values(qbMock).forEach((fn: any) => {
      if (typeof fn === 'function') fn.mockReturnValue(qbMock);
    });
    mockOnlineSessionRepo.createQueryBuilder.mockReturnValue(onlineSessionQbMock);
    Object.values(onlineSessionQbMock).forEach((fn: any) => {
      if (typeof fn === 'function' && fn !== onlineSessionQbMock.getRawOne) fn.mockReturnValue(onlineSessionQbMock);
    });
    mockOnlineSessionRepo.create.mockImplementation((data) => data);
    mockOnlineSessionRepo.save.mockResolvedValue({});
    // Re-aplica defaults limpos pelo clearAllMocks
    mockTenantsService.findOne.mockResolvedValue({ id: 'tenant-1', name: 'Franquia', status: 'ATIVO' });
    mockDriverDocumentRepo.find.mockResolvedValue([]);
    mockDriverDocumentTypeRepo.find.mockResolvedValue([]);
    mockVeiculoRepo.count.mockResolvedValue(1);
    mockUsersService.findByEmail.mockResolvedValue(null);
    mockUsersService.update.mockResolvedValue(undefined);
    mockNotifications.notifyWithPush.mockResolvedValue(undefined);
  });

  // PUSH-05 (RN-070): antes só NotificationsService.create (in-app, sem push).
  describe('PUSH-05 — cadastro aprovado/reprovado/bloqueado vai por push', () => {
    it.each([
      ['approve', MotoristaSatus.EM_ANALISE, (s: MotoristasService) => s.approve('motorista-uuid-1', tenantAdmin), 'Cadastro aprovado!'],
      ['reprovarCadastro', MotoristaSatus.EM_ANALISE, (s: MotoristasService) => s.reprovarCadastro('motorista-uuid-1', 'CNH ilegível', undefined, tenantAdmin), 'Cadastro reprovado'],
      ['block', MotoristaSatus.ATIVO, (s: MotoristasService) => s.block('motorista-uuid-1', 'Fraude', masterAdmin), 'Cadastro bloqueado'],
    ])('%s dispara notifyWithPush para o userId do motorista', async (_n, status, acao, titulo) => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, userId: 'user-mot-1', status });
      mockRepo.update.mockResolvedValue(undefined);
      await acao(service);
      expect(mockNotifications.notifyWithPush).toHaveBeenCalledWith('user-mot-1', 'tenant-1', titulo, expect.any(String), 'motorista-uuid-1', 'motorista_status');
      expect(mockNotifications.create).not.toHaveBeenCalled();
    });
  });

  // ────────────────────────────────────────────
  // findAll
  // ────────────────────────────────────────────
  describe('findAll', () => {
    it('returns paginated list with correct meta', async () => {
      qbMock.getCount.mockResolvedValue(1);
      qbMock.getMany.mockResolvedValue([mockMotorista]);
      const result = await service.findAll(masterAdmin);
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.page).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });

    it('calculates totalPages correctly for multiple pages', async () => {
      qbMock.getCount.mockResolvedValue(45);
      qbMock.getMany.mockResolvedValue([]);
      const result = await service.findAll(masterAdmin, undefined, undefined, 1, 20);
      expect(result.meta.totalPages).toBe(3);
    });

    // P7 (hardening — certificação nacional): achado CRÍTICO real por teste de
    // isolamento multi-tenant contra a API viva — findAll não escopava por
    // tenant nenhum, um TENANT_ADMIN via GET /motoristas listava motoristas
    // de qualquer franquia.
    it('TENANT_ADMIN é restrito ao próprio tenant mesmo pedindo outro na query', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll(otherTenantAdmin, 'tenant-1');
      expect(qbMock.andWhere).toHaveBeenCalledWith('m.tenant_id = :tenantId', { tenantId: 'tenant-2' });
    });

    it('MASTER_ADMIN usa o tenantId da query livremente', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll(masterAdmin, 'tenant-1');
      expect(qbMock.andWhere).toHaveBeenCalledWith('m.tenant_id = :tenantId', { tenantId: 'tenant-1' });
    });

    it('sem requester (chamada interna pré-escopada), usa o tenantId recebido como final', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll(undefined, 'tenant-1');
      expect(qbMock.andWhere).toHaveBeenCalledWith('m.tenant_id = :tenantId', { tenantId: 'tenant-1' });
    });
  });

  // ────────────────────────────────────────────
  // findOne
  // ────────────────────────────────────────────
  describe('findOne', () => {
    it('returns motorista when found', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      const result = await service.findOne('motorista-uuid-1');
      expect(result.id).toBe('motorista-uuid-1');
    });

    it('throws NotFoundException when motorista does not exist', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('nonexistent-id')).rejects.toThrow(NotFoundException);
    });
  });

  // ────────────────────────────────────────────
  // getMe — perfil mínimo pro app montar POST /tracking/location sozinho
  // ────────────────────────────────────────────
  describe('getMe', () => {
    it('retorna {id, tenantId, name, status, profilePhotoUrl} do motorista resolvido por userId', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      const result = await service.getMe('user-1');
      expect(result).toEqual({
        id: 'motorista-uuid-1',
        tenantId: 'tenant-1',
        name: mockMotorista.name,
        status: mockMotorista.status,
        onlineStatus: 'OFFLINE',
        profilePhotoUrl: mockMotorista.profilePhotoUrl ?? null,
      });
    });

    // P0-16 — o app inicializa o toggle pelo estado do servidor.
    it('devolve o onlineStatus real do servidor', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, onlineStatus: 'ONLINE' });
      const result = await service.getMe('user-1');
      expect(result.onlineStatus).toBe('ONLINE');
    });

    // A foto é a selfie do autocadastro — quem ainda não tem uma gravada
    // precisa receber null explícito (o app cai no avatar com a inicial),
    // nunca undefined sumindo do JSON.
    it('devolve profilePhotoUrl null quando o motorista não tem selfie gravada', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, profilePhotoUrl: null });
      const result = await service.getMe('user-1');
      expect(result.profilePhotoUrl).toBeNull();
    });

    it('lança NotFoundException quando o userId não corresponde a nenhum motorista', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.getMe('user-fantasma')).rejects.toThrow(NotFoundException);
    });
  });

  // ────────────────────────────────────────────
  // "Editar Perfil" (app motorista) — BR-PROF-*
  // ────────────────────────────────────────────

  describe('getMyProfile', () => {
    it('resolve categoriasAtivas a partir de enabledCategories e modalidade a partir do plano', async () => {
      mockRepo.findOne.mockResolvedValue({
        ...mockMotorista, enabledCategories: { economico: true, executivo: true, moto: false }, billingPlanId: 'plan-1',
      });
      mockBillingPlanRepo.findOne.mockResolvedValue({ id: 'plan-1', name: 'Comissão 20%' });

      const result = await service.getMyProfile('user-1');

      expect(result.categoriasAtivas).toEqual(['economico', 'executivo']);
      expect(result.modalidade).toBe('Comissão 20%');
    });

    it('nunca esconde CPF/data de nascimento (somente leitura na tela, não removidos do payload)', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      const result = await service.getMyProfile('user-1');
      expect(result.cpf).toBe(mockMotorista.cpf);
    });

    it('lança NotFoundException quando o userId não corresponde a nenhum motorista', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.getMyProfile('user-fantasma')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateMyProfile', () => {
    it('nunca aceita cpf/birthDate — não estão no DTO, um payload manipulado não altera nada crítico', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockMotorista).mockResolvedValueOnce(mockMotorista);
      await service.updateMyProfile('user-1', { name: 'João Atualizado' } as any);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', { name: 'João Atualizado' });
    });

    it('sincroniza name com users quando alterado (BR-PROF-009) — telefone/e-mail não fazem mais parte deste DTO (BR-PERFIL-004/005)', async () => {
      // updateMyProfile faz 2 chamadas de findOne, nesta ordem: (1) resolve
      // o motorista pelo userId, (2) o getMyProfile() interno no final do
      // método, pra montar o retorno. Telefone/e-mail saíram do DTO — a
      // checagem de unicidade de e-mail agora vive em requestEmailChange.
      mockRepo.findOne.mockResolvedValueOnce(mockMotorista).mockResolvedValueOnce(mockMotorista);

      await service.updateMyProfile('user-1', { name: 'Novo Nome' } as any);

      expect(mockUsersService.update).toHaveBeenCalledWith('user-1', { name: 'Novo Nome' });
    });

    it('registra auditoria com os campos alterados', async () => {
      const auditLog = jest.fn();
      (service as any).auditLogsService.log = auditLog;
      mockRepo.findOne.mockResolvedValueOnce(mockMotorista).mockResolvedValueOnce(mockMotorista);

      await service.updateMyProfile('user-1', { name: 'João Atualizado' } as any, '127.0.0.1');

      expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({
        action: 'PERFIL_ATUALIZADO', resource: 'motorista', resourceId: 'motorista-uuid-1', ip: '127.0.0.1',
      }));
    });
  });

  // BR-PERFIL-004/005 (achado de auditoria) — espelha a cobertura equivalente
  // de PassageirosService: telefone/e-mail só mudam via código de confirmação.
  describe('requestPhoneChange / confirmPhoneChange / requestEmailChange / confirmEmailChange', () => {
    const otpHash = (code: string) => createHash('sha256').update(code).digest('hex');

    it('requestPhoneChange grava o telefone pendente e envia o código pro e-mail já cadastrado', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockMotorista);
      const result = await service.requestPhoneChange('user-1', { newPhone: '11988887777' } as any);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', expect.objectContaining({ pendingPhone: '11988887777' }));
      expect(result).toEqual({ sentTo: 'joao@test.com' });
    });

    it('requestPhoneChange lança BadRequestException quando o motorista não tem e-mail cadastrado', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ ...mockMotorista, email: null });
      await expect(service.requestPhoneChange('user-1', { newPhone: '11988887777' } as any)).rejects.toThrow(BadRequestException);
    });

    it('confirmPhoneChange grava o telefone definitivo quando o código bate', async () => {
      const pendente = { ...mockMotorista, pendingPhone: '11988887777', phoneOtpHash: otpHash('123456'), phoneOtpExpiresAt: new Date(Date.now() + 60_000) };
      mockRepo.findOne.mockResolvedValueOnce(pendente).mockResolvedValueOnce(mockMotorista);
      await service.confirmPhoneChange('user-1', { code: '123456' } as any);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', expect.objectContaining({ phone: '11988887777', pendingPhone: null }));
    });

    it('confirmPhoneChange lança BadRequestException quando o código não bate', async () => {
      const pendente = { ...mockMotorista, pendingPhone: '11988887777', phoneOtpHash: otpHash('123456'), phoneOtpExpiresAt: new Date(Date.now() + 60_000) };
      mockRepo.findOne.mockResolvedValueOnce(pendente);
      await expect(service.confirmPhoneChange('user-1', { code: '000000' } as any)).rejects.toThrow(BadRequestException);
    });

    it('confirmPhoneChange lança BadRequestException quando o código expirou', async () => {
      const pendente = { ...mockMotorista, pendingPhone: '11988887777', phoneOtpHash: otpHash('123456'), phoneOtpExpiresAt: new Date(Date.now() - 1000) };
      mockRepo.findOne.mockResolvedValueOnce(pendente);
      await expect(service.confirmPhoneChange('user-1', { code: '123456' } as any)).rejects.toThrow(BadRequestException);
    });

    it('requestEmailChange lança ConflictException quando o novo e-mail já pertence a outro motorista', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockMotorista).mockResolvedValueOnce({ id: 'outro-motorista', email: 'ocupado@test.com' });
      await expect(service.requestEmailChange('user-1', { newEmail: 'ocupado@test.com' } as any)).rejects.toThrow(ConflictException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('requestEmailChange lança ConflictException quando o novo e-mail já pertence a um user de outro papel', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockMotorista).mockResolvedValueOnce(null);
      mockUsersService.findByEmail.mockResolvedValueOnce({ id: 'outro-user' });
      await expect(service.requestEmailChange('user-1', { newEmail: 'ocupado@test.com' } as any)).rejects.toThrow(ConflictException);
    });

    it('confirmEmailChange grava o e-mail definitivo e sincroniza com users quando o código bate', async () => {
      const pendente = { ...mockMotorista, pendingEmail: 'novo@test.com', emailOtpHash: otpHash('654321'), emailOtpExpiresAt: new Date(Date.now() + 60_000) };
      mockRepo.findOne.mockResolvedValueOnce(pendente).mockResolvedValueOnce(mockMotorista);
      await service.confirmEmailChange('user-1', { code: '654321' } as any);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', expect.objectContaining({ email: 'novo@test.com', pendingEmail: null }));
      expect(mockUsersService.update).toHaveBeenCalledWith('user-1', { email: 'novo@test.com' });
    });
  });

  describe('updateMyPhoto', () => {
    const JPEG_BASE64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64');
    const PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]).toString('base64');
    const PDF_BASE64 = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]).toString('base64');

    it('detecta JPEG pelos magic bytes e grava como data URI', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      const result = await service.updateMyPhoto('user-1', JPEG_BASE64);
      expect(result.profilePhotoUrl).toContain('data:image/jpeg;base64,');
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', expect.objectContaining({
        profilePhotoUrl: expect.stringContaining('image/jpeg'),
        photoUpdatedAt: expect.any(Date),
      }));
    });

    it('detecta PNG pelos magic bytes', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      const result = await service.updateMyPhoto('user-1', PNG_BASE64);
      expect(result.profilePhotoUrl).toContain('data:image/png;base64,');
    });

    it('rejeita PDF explicitamente (foto de perfil precisa ser imagem)', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      await expect(service.updateMyPhoto('user-1', PDF_BASE64)).rejects.toThrow(BadRequestException);
    });
  });

  describe('deleteMyPhoto', () => {
    it('limpa profilePhotoUrl e photoUpdatedAt', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      await service.deleteMyPhoto('user-1');
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', { profilePhotoUrl: null, photoUpdatedAt: null });
    });
  });

  // ────────────────────────────────────────────
  // create
  // ────────────────────────────────────────────
  describe('create', () => {
    const dto = { email: 'novo@test.com', cpf: '000.111.222-33', name: 'Maria', tenantId: 'tenant-1' } as any;

    it('throws ConflictException when email is already registered', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockMotorista);
      await expect(service.create(dto, tenantAdmin)).rejects.toThrow(ConflictException);
    });

    it('throws ConflictException when CPF is already registered', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(null)    // email check → not found
        .mockResolvedValueOnce(mockMotorista); // cpf check → found
      await expect(service.create(dto, tenantAdmin)).rejects.toThrow(ConflictException);
    });

    it('creates and returns motorista when email and CPF are unique', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockReturnValue(mockMotorista);
      mockRepo.save.mockResolvedValue(mockMotorista);
      const result = await service.create(dto, tenantAdmin);
      expect(mockRepo.save).toHaveBeenCalledTimes(1);
      expect(result).toEqual(expect.objectContaining({ ...mockMotorista, acessoApp: expect.any(Object) }));
    });

    // Cadastro manual → login do app com senha temporária e troca obrigatória.
    it('gera conta DRIVER com senha temporária, troca obrigatória e vincula userId', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockUserRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((d) => d);
      mockRepo.save.mockImplementation(async (d) => ({ id: 'm-novo', ...d }));
      const r = await service.create(dto, tenantAdmin);
      expect(mockUserRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        email: 'novo@test.com', role: Role.DRIVER, perfisApp: [Role.DRIVER], tenantId: 'tenant-1', mustChangePassword: true,
      }));
      const salvoUser = mockUserRepo.save.mock.calls.at(-1)[0];
      expect(salvoUser.passwordHash).toMatch(/^\$argon2id\$/);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-novo' }));
      expect(r.acessoApp.login).toBe('novo@test.com');
      expect(r.acessoApp.senhaTemporaria).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@#$%&*!?]).{12}$/);
      expect(r.acessoApp.contaExistente).toBe(false);
    });

    // RN-075 — e-mail já é de um passageiro da MESMA operação: vincula a conta
    // existente (perfil DRIVER acrescentado), sem trocar a senha dele.
    it('reaproveita conta de passageiro da mesma operação sem gerar senha nova', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockUserRepo.findOne.mockResolvedValueOnce({ id: 'user-pass', role: Role.PASSENGER, tenantId: 'tenant-1' });
      mockUserRepo.save.mockClear();
      mockRepo.create.mockImplementation((d) => d);
      mockRepo.save.mockImplementation(async (d) => ({ id: 'm-novo', ...d }));
      const r = await service.create(dto, tenantAdmin);
      expect(mockUserRepo.save).not.toHaveBeenCalled();
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-pass' }));
      expect(r.acessoApp).toEqual(expect.objectContaining({ senhaTemporaria: null, contaExistente: true }));
    });

    it('e-mail de conta administrativa (ou de outra operação) é conflito', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockUserRepo.findOne.mockResolvedValueOnce({ id: 'adm', role: Role.TENANT_ADMIN, tenantId: 'tenant-1' });
      await expect(service.create(dto, tenantAdmin)).rejects.toThrow(ConflictException);
      mockUserRepo.findOne.mockResolvedValueOnce({ id: 'p2', role: Role.PASSENGER, tenantId: 'tenant-OUTRA' });
      await expect(service.create(dto, tenantAdmin)).rejects.toThrow(ConflictException);
    });

    it('gerarAcessoApp: conta existente recebe nova senha temporária, troca obrigatória e sessão derrubada', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, userId: 'user-mot-1', tenantId: 'tenant-1', email: 'm@test.com' });
      mockUserRepo.update.mockClear();
      const r = await service.gerarAcessoApp('motorista-uuid-1', tenantAdmin);
      expect(mockUserRepo.update).toHaveBeenCalledWith('user-mot-1', expect.objectContaining({ mustChangePassword: true, refreshToken: null }));
      expect(mockUserRepo.increment).toHaveBeenCalledWith({ id: 'user-mot-1' }, 'tokenVersion', 1);
      expect(r).toEqual(expect.objectContaining({ login: 'm@test.com', contaExistente: false }));
      expect(r.senhaTemporaria).toHaveLength(12);
    });

    it('gerarAcessoApp: franquia não gera acesso de motorista de outra franquia', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, userId: 'u', tenantId: 'tenant-OUTRA' });
      await expect(service.gerarAcessoApp('motorista-uuid-1', tenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    // F0-04 — cadastro pelo painel fica marcado com origem PAINEL.
    it('F0-04: cadastro administrativo grava origem PAINEL', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((d) => d);
      mockRepo.save.mockImplementation(async (d) => ({ id: 'm-novo', ...d }));
      await service.create(dto, tenantAdmin);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ origem: 'PAINEL' }));
    });

    // M-01: TENANT_ADMIN não escolhe o tenant — vem sempre do JWT.
    it('M-01: ignora dto.tenantId de outra franquia e usa o tenant do JWT', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((d) => d);
      mockRepo.save.mockImplementation(async (d) => ({ id: 'm-novo', ...d }));
      await service.create({ ...dto, tenantId: 'tenant-DE-OUTRA-FRANQUIA' } as any, tenantAdmin);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1' }));
    });

    // M-01: MASTER escolhe o tenant, mas ele precisa existir.
    it('M-01: rejeita quando o tenant de destino não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockTenantsService.findOne.mockRejectedValue(new NotFoundException('x'));
      await expect(service.create({ ...dto, tenantId: 'tenant-inexistente' } as any, masterAdmin)).rejects.toThrow(BadRequestException);
    });
  });

  // ────────────────────────────────────────────
  // status transitions
  // ────────────────────────────────────────────
  describe('activate', () => {
    it('updates status to ATIVO and clears suspensionReason', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.SUSPENSO });
      mockRepo.update.mockResolvedValue(undefined);
      await service.activate('motorista-uuid-1', tenantAdmin);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.ATIVO,
        suspensionReason: null,
      });
    });

    it('throws NotFoundException when motorista does not exist', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.activate('nonexistent', tenantAdmin)).rejects.toThrow(NotFoundException);
    });

    it('lança ForbiddenException quando o motorista pertence a outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      await expect(service.activate('motorista-uuid-1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN consegue ativar motorista de qualquer tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.SUSPENSO });
      mockRepo.update.mockResolvedValue(undefined);
      await expect(service.activate('motorista-uuid-1', masterAdmin)).resolves.not.toThrow();
    });

    // M-06: TENANT_ADMIN não desfaz um BLOQUEIO (que é MASTER/SUPER-only).
    it('M-06: TENANT_ADMIN não consegue reativar motorista BLOQUEADO', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.BLOQUEADO });
      await expect(service.activate('motorista-uuid-1', tenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('M-06: MASTER_ADMIN consegue reativar motorista BLOQUEADO', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.BLOQUEADO });
      mockRepo.update.mockResolvedValue(undefined);
      await expect(service.activate('motorista-uuid-1', masterAdmin)).resolves.not.toThrow();
    });

    // M-10: REPROVADO não vai direto pra ATIVO.
    it('M-10: activate a partir de REPROVADO exige nova análise (400)', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.REPROVADO });
      await expect(service.activate('motorista-uuid-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    // M-07: porteiro de elegibilidade.
    it('M-07: bloqueia ativação sem CNH', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, cnhNumber: null, status: MotoristaSatus.SUSPENSO });
      await expect(service.activate('motorista-uuid-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('M-07: bloqueia ativação sem veículo ATIVO', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.SUSPENSO });
      mockVeiculoRepo.count.mockResolvedValue(0);
      await expect(service.activate('motorista-uuid-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('M-07: bloqueia ativação com documento obrigatório não aprovado', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.SUSPENSO });
      mockDriverDocumentTypeRepo.find.mockResolvedValue([{ id: 't-cnh', nome: 'CNH' }]);
      mockDriverDocumentRepo.find.mockResolvedValue([{ tipoDocumentoId: 't-cnh', status: 'PENDENTE' }]);
      await expect(service.activate('motorista-uuid-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });
  });

  describe('suspend', () => {
    it('updates status to SUSPENSO with provided reason', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista });
      mockRepo.update.mockResolvedValue(undefined);
      await service.suspend('motorista-uuid-1', 'Violação dos termos', tenantAdmin);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.SUSPENSO,
        suspensionReason: 'Violação dos termos',
      });
    });

    it('lança ForbiddenException quando o motorista pertence a outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      await expect(service.suspend('motorista-uuid-1', 'x', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });
  });

  // P0-16 / RN-037 — quem deixa de ser ATIVO sai do ar no servidor.
  describe('P0-16 — saída forçada do ar ao suspender/bloquear/reprovar', () => {
    it.each([
      ['suspend', (s: MotoristasService) => s.suspend('motorista-uuid-1', 'x', tenantAdmin)],
      ['block', (s: MotoristasService) => s.block('motorista-uuid-1', 'x', masterAdmin)],
      ['reprovarCadastro', (s: MotoristasService) => s.reprovarCadastro('motorista-uuid-1', 'x', undefined, tenantAdmin)],
    ])('%s com motorista ONLINE grava OFFLINE e fecha a sessão online', async (_n, acao) => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.ATIVO, onlineStatus: 'ONLINE' });
      mockRepo.update.mockResolvedValue(undefined);
      mockOnlineSessionRepo.findOne.mockResolvedValue({ id: 'sessao-1' });
      await acao(service);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', { onlineStatus: 'OFFLINE' });
      expect(mockOnlineSessionRepo.update).toHaveBeenCalledWith('sessao-1', expect.objectContaining({ finalizadoAt: expect.any(Date) }));
    });

    it('motorista já OFFLINE não gera escrita extra', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, onlineStatus: 'OFFLINE' });
      mockRepo.update.mockResolvedValue(undefined);
      await service.suspend('motorista-uuid-1', 'x', tenantAdmin);
      expect(mockRepo.update).not.toHaveBeenCalledWith('motorista-uuid-1', { onlineStatus: 'OFFLINE' });
    });
  });

  describe('RN-071 — suspenderPorDocumentoVencido', () => {
    it('ATIVO vira DOCUMENTACAO_PENDENTE (UPDATE condicional) e sai do ar', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      mockOnlineSessionRepo.findOne.mockResolvedValue({ id: 'sessao-1' });
      const ok = await service.suspenderPorDocumentoVencido({ ...mockMotorista, status: MotoristaSatus.ATIVO, onlineStatus: 'ONLINE' } as any, 'Documento vencido: CNH');
      expect(ok).toBe(true);
      expect(mockRepo.update).toHaveBeenCalledWith({ id: 'motorista-uuid-1', status: MotoristaSatus.ATIVO }, { status: MotoristaSatus.DOCUMENTACAO_PENDENTE, suspensionReason: 'Documento vencido: CNH' });
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', { onlineStatus: 'OFFLINE' });
    });

    it('quem já não está ATIVO não muda', async () => {
      mockRepo.update.mockResolvedValue({ affected: 0 });
      const ok = await service.suspenderPorDocumentoVencido({ ...mockMotorista, onlineStatus: 'ONLINE' } as any, 'x');
      expect(ok).toBe(false);
      expect(mockRepo.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('P0-16 / TELA-05 — getAccountStatus', () => {
    it('motorista ATIVO é operacional e não tem pendências', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.ATIVO, cnhNumber: '123', onlineStatus: 'ONLINE' });
      const r = await service.getAccountStatus('user-1');
      expect(r).toEqual(expect.objectContaining({ operacional: true, pendencias: [], motivo: null, onlineStatus: 'ONLINE' }));
    });

    it('motorista SUSPENSO não é operacional e traz o motivo gravado pela franquia', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.SUSPENSO, suspensionReason: 'Documento vencido', cnhNumber: '1' });
      const r = await service.getAccountStatus('user-1');
      expect(r.operacional).toBe(false);
      expect(r.motivo).toBe('Documento vencido');
    });

    it('PENDENTE lista CNH, documento reprovado (com motivo), não enviado e veículo inativo', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.PENDENTE, cnhNumber: null });
      mockDriverDocumentTypeRepo.find.mockResolvedValue([
        { id: 't-crlv', nome: 'CRLV', obrigatorio: true },
        { id: 't-antec', nome: 'Antecedentes', obrigatorio: true },
        { id: 't-opc', nome: 'Opcional', obrigatorio: false },
      ]);
      mockDriverDocumentRepo.find.mockResolvedValue([{ tipoDocumentoId: 't-crlv', status: 'REPROVADO', motivoReprovacao: 'Ilegível' }]);
      mockVeiculoRepo.count.mockResolvedValue(0);
      const r = await service.getAccountStatus('user-1');
      expect(r.operacional).toBe(false);
      expect(r.pendencias).toEqual([
        'CNH não informada',
        'CRLV: reprovado — Ilegível (reenvie)',
        'Antecedentes: não enviado',
        'Nenhum veículo cadastrado — fale com a franquia para cadastrar o seu veículo',
      ]);
      expect(r.documentos.find((d) => d.tipoDocumentoId === 't-opc')?.status).toBe('NAO_ENVIADO');
    });

    it('usuário sem motorista → 404', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.getAccountStatus('x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('block', () => {
    it('updates status to BLOQUEADO with provided reason', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista });
      mockRepo.update.mockResolvedValue(undefined);
      await service.block('motorista-uuid-1', 'Fraude detectada', tenantAdmin);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.BLOQUEADO,
        suspensionReason: 'Fraude detectada',
      });
    });

    it('lança ForbiddenException quando o motorista pertence a outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      await expect(service.block('motorista-uuid-1', 'x', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('setOnlineStatus', () => {
    afterEach(() => mockDiaria.exigeDiariaPendente.mockResolvedValue(false));

    // DIA-02 — o servidor recusa "ficar online" sem a diária de hoje paga.
    it('DIA-02: modalidade por diária sem a diária de hoje paga → 403 DIARIA_PENDENTE, sem abrir sessão', async () => {
      const driver = { role: Role.DRIVER, tenantId: 'tenant-1', sub: 'user-DONO' };
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.ATIVO, userId: 'user-DONO', onlineStatus: MotoristaOnlineStatus.OFFLINE });
      mockDiaria.exigeDiariaPendente.mockResolvedValue(true);

      const err = await service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.ONLINE, driver).catch((e) => e);

      expect(err).toBeInstanceOf(ForbiddenException);
      expect(err.getResponse()).toEqual(expect.objectContaining({ code: 'DIARIA_PENDENTE' }));
      expect(mockDiaria.exigeDiariaPendente).toHaveBeenCalledWith('tenant-1', 'motorista-uuid-1');
      expect(mockOnlineSessionRepo.create).not.toHaveBeenCalled();
      expect(mockRepo.update).not.toHaveBeenCalledWith('motorista-uuid-1', { onlineStatus: MotoristaOnlineStatus.ONLINE });
    });

    // RN-064 — limite de dívida (comissões de corridas em dinheiro).
    it('RN-064: bloqueado por dívida acima do limite → 403 DIVIDA_LIMITE, continua OFFLINE', async () => {
      const driver = { role: Role.DRIVER, tenantId: 'tenant-1', sub: 'user-DONO' };
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.ATIVO, userId: 'user-DONO', onlineStatus: MotoristaOnlineStatus.OFFLINE, bloqueioDividaLimite: 100 });
      mockRepo.manager.query.mockResolvedValueOnce([{ balance: '-130.00' }]);
      const err = await service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.ONLINE, driver).catch((e) => e);
      expect(err).toBeInstanceOf(ForbiddenException);
      expect(err.getResponse()).toEqual(expect.objectContaining({ code: 'DIVIDA_LIMITE' }));
      expect(mockRepo.update).not.toHaveBeenCalledWith('motorista-uuid-1', { onlineStatus: MotoristaOnlineStatus.ONLINE });
    });

    it('RN-064: dívida de volta dentro do limite → desbloqueia e fica online', async () => {
      const driver = { role: Role.DRIVER, tenantId: 'tenant-1', sub: 'user-DONO' };
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.ATIVO, userId: 'user-DONO', onlineStatus: MotoristaOnlineStatus.OFFLINE, bloqueioDividaLimite: 100 });
      mockRepo.update.mockResolvedValue(undefined);
      mockRepo.manager.query.mockResolvedValueOnce([{ balance: '-40.00' }]);
      await service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.ONLINE, driver);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', { bloqueioDividaLimite: null });
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', { onlineStatus: MotoristaOnlineStatus.ONLINE });
    });

    it('DIA-02: ficar OFFLINE nunca depende da diária', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, onlineStatus: MotoristaOnlineStatus.ONLINE });
      mockRepo.update.mockResolvedValue(undefined);
      mockOnlineSessionRepo.findOne.mockResolvedValue(null);
      mockDiaria.exigeDiariaPendente.mockResolvedValue(true);
      await expect(service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.OFFLINE, tenantAdmin)).resolves.toBeDefined();
      expect(mockDiaria.exigeDiariaPendente).not.toHaveBeenCalled();
    });

    it('abre uma sessão nova quando o motorista estava OFFLINE e vai para ONLINE', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, onlineStatus: MotoristaOnlineStatus.OFFLINE });
      mockRepo.update.mockResolvedValue(undefined);
      await service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.ONLINE, tenantAdmin);
      expect(mockOnlineSessionRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-1', motoristaId: 'motorista-uuid-1', iniciadoAt: expect.any(Date) }),
      );
      expect(mockOnlineSessionRepo.save).toHaveBeenCalled();
      expect(mockOnlineSessionRepo.findOne).not.toHaveBeenCalled();
    });

    it('fecha a sessão em aberto quando o motorista estava ONLINE e vai para OFFLINE', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, onlineStatus: MotoristaOnlineStatus.ONLINE });
      mockRepo.update.mockResolvedValue(undefined);
      mockOnlineSessionRepo.findOne.mockResolvedValue({ id: 'sessao-1', finalizadoAt: null });
      await service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.OFFLINE, tenantAdmin);
      expect(mockOnlineSessionRepo.update).toHaveBeenCalledWith('sessao-1', { finalizadoAt: expect.any(Date) });
      expect(mockOnlineSessionRepo.create).not.toHaveBeenCalled();
    });

    it('não abre nem fecha sessão na transição ONLINE ⇄ BUSY', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, onlineStatus: MotoristaOnlineStatus.ONLINE });
      mockRepo.update.mockResolvedValue(undefined);
      await service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.BUSY, tenantAdmin);
      expect(mockOnlineSessionRepo.create).not.toHaveBeenCalled();
      expect(mockOnlineSessionRepo.findOne).not.toHaveBeenCalled();
    });

    it('lança ForbiddenException quando o motorista pertence a outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, onlineStatus: MotoristaOnlineStatus.OFFLINE });
      await expect(service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.ONLINE, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    // M-11: DRIVER só altera o próprio status online.
    it('M-11: DRIVER não altera o status online de outro motorista', async () => {
      const driver = { role: Role.DRIVER, tenantId: 'tenant-1', sub: 'user-DONO' };
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.ATIVO, userId: 'user-OUTRO', onlineStatus: MotoristaOnlineStatus.OFFLINE });
      await expect(service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.ONLINE, driver)).rejects.toThrow(ForbiddenException);
    });

    it('M-11: DRIVER altera o próprio status online', async () => {
      const driver = { role: Role.DRIVER, tenantId: 'tenant-1', sub: 'user-DONO' };
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.ATIVO, userId: 'user-DONO', onlineStatus: MotoristaOnlineStatus.OFFLINE });
      mockRepo.update.mockResolvedValue(undefined);
      await expect(service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.ONLINE, driver)).resolves.not.toThrow();
    });

    it('M-11: DRIVER não-ATIVO não consegue ficar online', async () => {
      const driver = { role: Role.DRIVER, tenantId: 'tenant-1', sub: 'user-DONO' };
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.SUSPENSO, userId: 'user-DONO', onlineStatus: MotoristaOnlineStatus.OFFLINE });
      await expect(service.setOnlineStatus('motorista-uuid-1', MotoristaOnlineStatus.ONLINE, driver)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('somaTempoOnline', () => {
    it('converte a soma em segundos retornada pelo banco para minutos', async () => {
      onlineSessionQbMock.getRawOne.mockResolvedValue({ segundos: '7200' });
      const minutos = await service.somaTempoOnline('motorista-uuid-1', new Date('2026-01-01'), new Date('2026-01-02'));
      expect(minutos).toBe(120);
    });

    it('retorna 0 quando não há sessões', async () => {
      onlineSessionQbMock.getRawOne.mockResolvedValue({ segundos: '0' });
      const minutos = await service.somaTempoOnline('motorista-uuid-1');
      expect(minutos).toBe(0);
    });
  });

  describe('approve', () => {
    it('updates status to ATIVO', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.EM_ANALISE });
      mockRepo.update.mockResolvedValue(undefined);
      await service.approve('motorista-uuid-1', tenantAdmin);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.ATIVO,
        suspensionReason: null,
      });
    });

    it('lança ForbiddenException quando o motorista pertence a outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.EM_ANALISE });
      await expect(service.approve('motorista-uuid-1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    // M-07: aprovar sem CNH nem documento é bloqueado.
    it('M-07: não aprova motorista sem CNH', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, cnhNumber: null, status: MotoristaSatus.EM_ANALISE });
      await expect(service.approve('motorista-uuid-1', tenantAdmin)).rejects.toThrow(BadRequestException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    // M-04b/M-10: aprovar a partir de REPROVADO exige reabrir a análise.
    it('M-10: approve a partir de REPROVADO → 400', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, ...motoristaApto, status: MotoristaSatus.REPROVADO });
      await expect(service.approve('motorista-uuid-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });
  });

  // ────────────────────────────────────────────
  // getStats
  // ────────────────────────────────────────────
  describe('getStats', () => {
    it('returns aggregated counts for each status category', async () => {
      qbMock.getCount
        .mockResolvedValueOnce(10)  // total
        .mockResolvedValueOnce(6)   // ativos
        .mockResolvedValueOnce(2)   // pendentes
        .mockResolvedValueOnce(1)   // suspensos
        .mockResolvedValueOnce(1);  // inativos
      qbMock.getRawMany.mockResolvedValue([]);
      const result = await service.getStats();
      expect(result.total).toBe(10);
      expect(result.ativos).toBe(6);
      expect(result.pendentes).toBe(2);
      expect(result.suspensos).toBe(1);
      expect(result.inativos).toBe(1);
      expect(result.documentacaoVencendo).toEqual([]);
      expect(result.melhoresAvaliacoes).toEqual([]);
    });

    it('filters by tenantId when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getRawMany.mockResolvedValue([]);
      await service.getStats('tenant-x');
      expect(qbMock.andWhere).toHaveBeenCalledWith('m.tenant_id = :tenantId', { tenantId: 'tenant-x' });
    });

    it('agrega documentação vencendo e melhores avaliações via SQL, sem cap de linhas', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getRawMany
        .mockResolvedValueOnce([{ nome: 'Motorista A', cnhExpiry: '2026-10-01' }])
        .mockResolvedValueOnce([{ nome: 'Motorista B', rating: '4.90' }]);
      const result = await service.getStats();
      expect(result.documentacaoVencendo).toEqual([{ nome: 'Motorista A', detalhe: expect.stringContaining('CNH vence em') }]);
      expect(result.melhoresAvaliacoes).toEqual([{ nome: 'Motorista B', rating: 4.9 }]);
    });
  });

  // ────────────────────────────────────────────
  // softDelete
  // ────────────────────────────────────────────
  describe('softDelete', () => {
    it('calls softDelete on repository when motorista exists', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      mockRepo.softDelete.mockResolvedValue(undefined);
      await service.softDelete('motorista-uuid-1', tenantAdmin);
      expect(mockRepo.softDelete).toHaveBeenCalledWith('motorista-uuid-1');
    });

    it('throws NotFoundException before deleting when motorista does not exist', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.softDelete('nonexistent', tenantAdmin)).rejects.toThrow(NotFoundException);
      expect(mockRepo.softDelete).not.toHaveBeenCalled();
    });

    it('lança ForbiddenException quando o motorista pertence a outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      await expect(service.softDelete('motorista-uuid-1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.softDelete).not.toHaveBeenCalled();
    });
  });

  // ────────────────────────────────────────────
  // categorias habilitadas
  // ────────────────────────────────────────────
  describe('getEnabledCategories/updateEnabledCategories', () => {
    it('getEnabledCategories retorna o default (só econômico) quando nunca configurado', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, enabledCategories: null });
      const result = await service.getEnabledCategories('motorista-uuid-1');
      expect(result).toEqual({ moto: false, economico: true, executivo: false, suv: false, taxi: false });
    });

    it('updateEnabledCategories aplica patch por cima do valor atual e persiste', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, enabledCategories: { moto: false, economico: true, executivo: false, suv: false, taxi: false } });
      const result = await service.updateEnabledCategories('motorista-uuid-1', { suv: true }, tenantAdmin);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', { enabledCategories: expect.objectContaining({ suv: true, economico: true }) });
      expect(result.suv).toBe(true);
    });

    it('updateEnabledCategories lança ForbiddenException pra motorista de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      await expect(service.updateEnabledCategories('motorista-uuid-1', { suv: true }, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });
  });

  // ────────────────────────────────────────────
  // histórico de atividades
  // ────────────────────────────────────────────
  describe('listActivities', () => {
    const linha = (over: Record<string, unknown> = {}) => ({
      id: 'log-1', action: 'DRIVER_APPROVED', resource_id: 'motorista-uuid-1', tenant_id: 'tenant-1', user_id: 'admin-1',
      created_at: new Date('2026-01-01'), metadata: { descricao: 'João: PENDENTE → ATIVO' },
      alvo_nome: 'João Silva', alvo_foto: null, alvo_user_id: 'user-joao', alvo_excluido: false,
      tenant_nome: 'Franquia X', tenant_cidade: 'Catanduva', tenant_uf: 'SP', ator_nome: 'Ana', ator_papel: 'TENANT_ADMIN', ...over,
    });
    const responder = (linhas: unknown[], total: number, porAcao: Array<{ action: string; total: number }>) => {
      mockRepo.manager.query.mockReset();
      mockRepo.manager.query.mockResolvedValueOnce(linhas).mockResolvedValueOnce([{ total }]).mockResolvedValueOnce(porAcao);
    };

    it('painel: recursos de motorista, sem Acessos no "Tudo", rótulos do catálogo de motoristas', async () => {
      responder([linha()], 1, [{ action: 'DRIVER_APPROVED', total: 1 }, { action: 'VISUALIZACAO_DOCUMENTO', total: 4 }]);
      const result = await service.listActivities('tenant-1', {});
      const [sql, params] = mockRepo.manager.query.mock.calls[0];
      expect(sql).toContain(`log.resource IN ('motorista', 'motoristas', 'motorista_categorias')`);
      expect(sql).toContain('LEFT JOIN motoristas a');
      expect(params).toContainEqual(['VISUALIZACAO_DOCUMENTO']);
      expect(result.resumo.porGrupo).toEqual(expect.objectContaining({ STATUS: 1, ACESSOS: 4 }));
      expect(result.resumo.totalPadrao).toBe(1);
      expect(result.data[0]).toEqual(expect.objectContaining({ alvoNome: 'João Silva', rotulo: 'Cadastro aprovado', grupo: 'STATUS' }));
    });

    it('app do motorista: sem janela de tempo, inclui acessos e esconde quem operou o painel', async () => {
      jest.spyOn(service, 'getMe').mockResolvedValue({ id: 'motorista-uuid-1', tenantId: 'tenant-1' } as any);
      responder([linha()], 1, []);
      const result = await service.listMinhasAtividades('user-joao');
      const [sql, params] = mockRepo.manager.query.mock.calls[0];
      expect(sql).toContain('$1::timestamptz IS NOT NULL');
      expect(sql).not.toContain('log.action <> ALL(');
      expect(params).toContain('motorista-uuid-1');
      expect(result.data[0].ator).toEqual({ tipo: 'PAINEL', nome: null, papel: null });
      expect(result).not.toHaveProperty('resumo');
    });
  });

  describe('"Meus serviços" (app do motorista)', () => {
    const motorista = { id: 'mot-1', tenantId: 'tenant-1', userId: 'user-mot', name: 'João' };
    const wifi = { id: '11111111-1111-4111-8111-111111111111', nome: 'Wi-Fi', descricao: null, icone: 'Wifi', cor: '#0055FF', config: { precificacao: { tipo: 'FIXO', valor: 8 } } };
    const pet = { id: '22222222-2222-4222-8222-222222222222', nome: 'Pet', descricao: 'Aceito pet', icone: 'PawPrint', cor: '#10B981', config: { precificacao: { tipo: 'FIXO', valor: 5 } } };

    beforeEach(() => {
      mockRepo.findOne.mockResolvedValue(motorista);
      mockCustomServiceRepo.find.mockResolvedValue([wifi, pet]);
      mockDriverServiceOptionRepo.update.mockClear();
      mockDriverServiceOptionRepo.save.mockClear();
    });

    it('lista os serviços ativos da PRÓPRIA franquia (do JWT) com o valor e o que ele já aceita', async () => {
      mockDriverServiceOptionRepo.find.mockResolvedValueOnce([]).mockResolvedValueOnce([{ serviceOptionId: wifi.id, active: true }]);
      mockDriverServiceOptionRepo.find.mockReset();
      mockDriverServiceOptionRepo.find.mockResolvedValue([{ serviceOptionId: wifi.id, active: true }]);

      const r = await service.listarMeusServicos('user-mot');

      expect(mockRepo.findOne).toHaveBeenCalledWith({ where: { userId: 'user-mot' } });
      const where = mockCustomServiceRepo.find.mock.calls[0][0].where;
      expect(where.every((w: any) => w.tenantId === 'tenant-1' && w.status === 'ATIVO')).toBe(true);
      expect(r).toEqual([
        expect.objectContaining({ id: wifi.id, valor: 8, aceito: true }),
        expect.objectContaining({ id: pet.id, valor: 5, aceito: false }),
      ]);
    });

    it('salvar liga o novo, desliga o que saiu da lista e não aceita serviço de fora da franquia', async () => {
      const vinculoWifi = { id: 'v-wifi', serviceOptionId: wifi.id, active: true };
      mockDriverServiceOptionRepo.find.mockReset();
      mockDriverServiceOptionRepo.find.mockResolvedValue([vinculoWifi]);

      await service.salvarMeusServicos('user-mot', [pet.id]);

      expect(mockDriverServiceOptionRepo.update).toHaveBeenCalledWith('v-wifi', { active: false });
      expect(mockDriverServiceOptionRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', driverId: 'mot-1', serviceOptionId: pet.id, active: true }));

      await expect(service.salvarMeusServicos('user-mot', ['33333333-3333-4333-8333-333333333333'])).rejects.toThrow('Serviço indisponível');
    });
  });
});
