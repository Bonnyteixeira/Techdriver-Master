import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuditLogsService } from './audit-logs.service';
import { AuditLog } from './entities/audit-log.entity';
import { rlsStore } from '../common/rls/rls-context';

// RN-BD-003: toda movimentação financeira deve ser auditada

const mockQueryBuilder: any = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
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
    mockQueryBuilder.andWhere.mockReturnThis();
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

    // RLS Fase B: dentro de um request de franquia, a política do banco só
    // aceita linha do próprio tenant — log sem tenant herda o de quem agiu.
    it('sem tenant explícito, dentro do contexto RLS, grava o tenant de quem agiu', async () => {
      mockRepo.create.mockImplementation((x: unknown) => x);
      await rlsStore.run({ tenantId: 'tenant-B' }, () => service.log({ userId: 'u', action: 'X' }));
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-B' }));
    });

    it('tenant explícito sempre vence o do contexto', async () => {
      mockRepo.create.mockImplementation((x: unknown) => x);
      await rlsStore.run({ tenantId: 'tenant-B' }, () => service.log({ tenantId: 'tenant-A', action: 'X' }));
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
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
      await service.findAll({ tenantId: 'tenant-A', page: 1, limit: 50 });
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        { tenantId: 'tenant-A' },
      );
    });

    it('retorna dados paginados com meta', async () => {
      const result = await service.findAll({ tenantId: 'tenant-A', page: 1, limit: 50 });
      expect(result.data).toHaveLength(2);
      expect(result.meta).toMatchObject({ total: 2, page: 1, limit: 50 });
    });

    it('retorna todos os logs quando tenantId não é fornecido (super admin)', async () => {
      await service.findAll({ page: 1, limit: 50 });
      expect(mockQueryBuilder.andWhere).not.toHaveBeenCalled();
    });

    it('filtra por resource (módulo) para a consolidação de auditoria', async () => {
      await service.findAll({ tenantId: 'tenant-A', resource: 'contracts' });
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('resource'),
        { resource: 'contracts' },
      );
    });

    it('usa page=1/limit=50 como padrão quando não informados', async () => {
      const result = await service.findAll({ tenantId: 'tenant-A' });
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(50);
    });

    it('filtra por período (from/to)', async () => {
      const from = new Date('2026-01-01');
      const to = new Date('2026-01-31');
      await service.findAll({ tenantId: 'tenant-A', from, to });
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(expect.stringContaining('created_at >='), { from });
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(expect.stringContaining('created_at <='), { to });
    });
  });
});
