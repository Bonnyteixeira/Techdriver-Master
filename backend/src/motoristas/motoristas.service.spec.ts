import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { MotoristasService } from './motoristas.service';
import { Motorista, MotoristaSatus, MotoristaOnlineStatus } from './entities/motorista.entity';
import { DriverServiceOption } from './entities/driver-service-option.entity';
import { DriverOnlineSession } from './entities/driver-online-session.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { EmailService } from '../email/email.service';
import { LgpdService } from '../lgpd/lgpd.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role } from '../roles/roles.enum';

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
  getCount: jest.fn(),
  getMany: jest.fn(),
  clone: jest.fn(),
};
Object.values(qbMock).forEach((fn: any) => {
  if (typeof fn === 'function') fn.mockReturnValue(qbMock);
});

const mockRepo = {
  createQueryBuilder: jest.fn().mockReturnValue(qbMock),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  softDelete: jest.fn(),
};

const mockDriverServiceOptionRepo = { find: jest.fn().mockResolvedValue([]) };
const mockCustomServiceRepo = { findBy: jest.fn().mockResolvedValue([]) };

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
        { provide: EmailService, useValue: { boasVindas: jest.fn(), motoristaAprovado: jest.fn() } },
        { provide: LgpdService, useValue: { recordConsent: jest.fn() } },
        { provide: AuditLogsService, useValue: { log: jest.fn(), findAll: jest.fn() } },
        { provide: NotificationsService, useValue: { create: jest.fn() } },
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
    it('retorna {id, tenantId, name, status} do motorista resolvido por userId', async () => {
      mockRepo.findOne.mockResolvedValue(mockMotorista);
      const result = await service.getMe('user-1');
      expect(result).toEqual({ id: 'motorista-uuid-1', tenantId: 'tenant-1', name: mockMotorista.name, status: mockMotorista.status });
    });

    it('lança NotFoundException quando o userId não corresponde a nenhum motorista', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.getMe('user-fantasma')).rejects.toThrow(NotFoundException);
    });
  });

  // ────────────────────────────────────────────
  // create
  // ────────────────────────────────────────────
  describe('create', () => {
    const dto = { email: 'novo@test.com', cpf: '000.111.222-33', name: 'Maria', tenantId: 'tenant-1' } as any;

    it('throws ConflictException when email is already registered', async () => {
      mockRepo.findOne.mockResolvedValueOnce(mockMotorista);
      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });

    it('throws ConflictException when CPF is already registered', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(null)    // email check → not found
        .mockResolvedValueOnce(mockMotorista); // cpf check → found
      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });

    it('creates and returns motorista when email and CPF are unique', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockReturnValue(mockMotorista);
      mockRepo.save.mockResolvedValue(mockMotorista);
      const result = await service.create(dto);
      expect(mockRepo.save).toHaveBeenCalledTimes(1);
      expect(result).toEqual(mockMotorista);
    });
  });

  // ────────────────────────────────────────────
  // status transitions
  // ────────────────────────────────────────────
  describe('activate', () => {
    it('updates status to ATIVO and clears suspensionReason', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.SUSPENSO });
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
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.SUSPENSO });
      mockRepo.update.mockResolvedValue(undefined);
      await expect(service.activate('motorista-uuid-1', masterAdmin)).resolves.not.toThrow();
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
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.EM_ANALISE });
      mockRepo.update.mockResolvedValue(undefined);
      await service.approve('motorista-uuid-1', tenantAdmin);
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.ATIVO,
        suspensionReason: null,
      });
    });

    it('lança ForbiddenException quando o motorista pertence a outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.EM_ANALISE });
      await expect(service.approve('motorista-uuid-1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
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
        .mockResolvedValueOnce(1);  // suspensos
      const result = await service.getStats();
      expect(result.total).toBe(10);
      expect(result.ativos).toBe(6);
      expect(result.pendentes).toBe(2);
      expect(result.suspensos).toBe(1);
    });

    it('filters by tenantId when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      await service.getStats('tenant-x');
      expect(qbMock.andWhere).toHaveBeenCalledWith('m.tenant_id = :tenantId', { tenantId: 'tenant-x' });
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
    it('mapeia audit logs pro shape de atividade, resolvendo o nome do motorista', async () => {
      const auditLogsService = (service as any).auditLogsService;
      auditLogsService.findAll.mockResolvedValue({
        data: [{ id: 'log-1', resourceId: 'motorista-uuid-1', action: 'APROVACAO', metadata: { descricao: 'João aprovado' }, createdAt: new Date('2026-01-01') }],
        meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
      });
      mockRepo.findOne.mockResolvedValue(mockMotorista);

      const result = await service.listActivities('tenant-1');

      expect(auditLogsService.findAll).toHaveBeenCalledWith({ tenantId: 'tenant-1', resource: 'motorista', resourceId: undefined, page: 1, limit: 50 });
      expect(result.data[0]).toEqual(expect.objectContaining({ motoristaNome: 'João Silva', tipo: 'APROVACAO', descricao: 'João aprovado' }));
    });
  });
});
