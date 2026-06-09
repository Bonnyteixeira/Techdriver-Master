import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuditLogsService } from './audit-logs.service';
import { AuditLog } from './entities/audit-log.entity';

// RN-BD-003: toda movimentação financeira deve ser auditada

const mockQueryBuilder: any = {
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  getCount: jest.fn().mockResolvedValue(2),
  getMany: jest.fn().mockResolvedValue([{ id: 'log-1' }, { id: 'log-2' }]),
};

const mockRepo = {
  save: jest.fn(),
  create: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
};

describe('AuditLogsService — RN-BD-003', () => {
  let service: AuditLogsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditLogsService,
        { provide: getRepositoryToken(AuditLog), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<AuditLogsService>(AuditLogsService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);
    // Chainable methods return `this`; terminal methods return resolved values
    mockQueryBuilder.where.mockReturnThis();
    mockQueryBuilder.orderBy.mockReturnThis();
    mockQueryBuilder.skip.mockReturnThis();
    mockQueryBuilder.take.mockReturnThis();
    mockQueryBuilder.getCount.mockResolvedValue(2);
    mockQueryBuilder.getMany.mockResolvedValue([{ id: 'log-1' }, { id: 'log-2' }]);
  });

  describe('log', () => {
    it('persiste o log com todos os parâmetros fornecidos', async () => {
      const params = { tenantId: 'tenant-A', userId: 'user-1', action: 'PAYMENT_PROCESSED', resource: 'payments', resourceId: 'pay-1' };
      const entry = { id: 'log-new', ...params };
      mockRepo.create.mockReturnValue(entry);
      mockRepo.save.mockResolvedValue(entry);

      await service.log(params);

      expect(mockRepo.create).toHaveBeenCalledWith(params);
      expect(mockRepo.save).toHaveBeenCalledWith(entry);
    });

    it('aceita log sem userId (ações do sistema)', async () => {
      const params = { action: 'SYSTEM_CRON', resource: 'payments' };
      mockRepo.create.mockReturnValue(params);
      mockRepo.save.mockResolvedValue(params);

      await expect(service.log(params)).resolves.not.toThrow();
    });

    it.each(['PAYMENT_PROCESSED', 'PAYMENT_REFUNDED', 'WALLET_WITHDRAW'])(
      'registra ação financeira obrigatória: %s (RN-BD-003)',
      async (action) => {
        mockRepo.create.mockReturnValue({ action });
        mockRepo.save.mockResolvedValue({ action });
        await service.log({ action });
        expect(mockRepo.save).toHaveBeenCalled();
      },
    );
  });

  describe('findAll', () => {
    it('filtra por tenantId na query (RN-QA-006)', async () => {
      await service.findAll('tenant-A', 1, 50);
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        { tenantId: 'tenant-A' },
      );
    });

    it('retorna dados paginados com meta', async () => {
      const result = await service.findAll('tenant-A', 1, 50);
      expect(result.data).toHaveLength(2);
      expect(result.meta).toMatchObject({ total: 2, page: 1, limit: 50 });
    });

    it('retorna todos os logs quando tenantId não é fornecido (super admin)', async () => {
      await service.findAll(undefined, 1, 50);
      expect(mockQueryBuilder.where).not.toHaveBeenCalled();
    });
  });
});
