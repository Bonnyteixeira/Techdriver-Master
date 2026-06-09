import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { MotoristasService } from './motoristas.service';
import { Motorista, MotoristaSatus } from './entities/motorista.entity';
import { EmailService } from '../email/email.service';
import { LgpdService } from '../lgpd/lgpd.service';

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

describe('MotoristasService', () => {
  let service: MotoristasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MotoristasService,
        { provide: getRepositoryToken(Motorista), useValue: mockRepo },
        { provide: EmailService, useValue: { boasVindas: jest.fn(), motoristaAprovado: jest.fn() } },
        { provide: LgpdService, useValue: { recordConsent: jest.fn() } },
      ],
    }).compile();

    service = module.get<MotoristasService>(MotoristasService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(qbMock);
    // Re-apply chainable returns after clearAllMocks
    Object.values(qbMock).forEach((fn: any) => {
      if (typeof fn === 'function') fn.mockReturnValue(qbMock);
    });
  });

  // ────────────────────────────────────────────
  // findAll
  // ────────────────────────────────────────────
  describe('findAll', () => {
    it('returns paginated list with correct meta', async () => {
      qbMock.getCount.mockResolvedValue(1);
      qbMock.getMany.mockResolvedValue([mockMotorista]);
      const result = await service.findAll();
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.page).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });

    it('calculates totalPages correctly for multiple pages', async () => {
      qbMock.getCount.mockResolvedValue(45);
      qbMock.getMany.mockResolvedValue([]);
      const result = await service.findAll(undefined, undefined, 1, 20);
      expect(result.meta.totalPages).toBe(3);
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
      await service.activate('motorista-uuid-1');
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.ATIVO,
        suspensionReason: null,
      });
    });

    it('throws NotFoundException when motorista does not exist', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.activate('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('suspend', () => {
    it('updates status to SUSPENSO with provided reason', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista });
      mockRepo.update.mockResolvedValue(undefined);
      await service.suspend('motorista-uuid-1', 'Violação dos termos');
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.SUSPENSO,
        suspensionReason: 'Violação dos termos',
      });
    });
  });

  describe('block', () => {
    it('updates status to BLOQUEADO with provided reason', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista });
      mockRepo.update.mockResolvedValue(undefined);
      await service.block('motorista-uuid-1', 'Fraude detectada');
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.BLOQUEADO,
        suspensionReason: 'Fraude detectada',
      });
    });
  });

  describe('approve', () => {
    it('updates status to ATIVO', async () => {
      mockRepo.findOne.mockResolvedValue({ ...mockMotorista, status: MotoristaSatus.EM_ANALISE });
      mockRepo.update.mockResolvedValue(undefined);
      await service.approve('motorista-uuid-1');
      expect(mockRepo.update).toHaveBeenCalledWith('motorista-uuid-1', {
        status: MotoristaSatus.ATIVO,
      });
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
      await service.softDelete('motorista-uuid-1');
      expect(mockRepo.softDelete).toHaveBeenCalledWith('motorista-uuid-1');
    });

    it('throws NotFoundException before deleting when motorista does not exist', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.softDelete('nonexistent')).rejects.toThrow(NotFoundException);
      expect(mockRepo.softDelete).not.toHaveBeenCalled();
    });
  });
});
