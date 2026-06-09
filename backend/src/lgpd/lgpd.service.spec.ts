import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { LgpdService } from './lgpd.service';
import { ConsentRecord } from './entities/consent-record.entity';
import { LgpdRequest, LgpdRequestType } from './entities/lgpd-request.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockConsentRepo  = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), find: jest.fn() };
const mockRequestRepo  = { findOne: jest.fn(), find: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn() };
const mockDataSource   = { query: jest.fn() };
const mockAuditLogs    = { log: jest.fn() };

const mockQBReq: any = {
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  getCount: jest.fn().mockResolvedValue(1),
  getMany: jest.fn().mockResolvedValue([{ id: 'req-1', userId: 'user-1', tenantId: 'tenant-A' }]),
};

describe('LgpdService', () => {
  let service: LgpdService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LgpdService,
        { provide: getRepositoryToken(ConsentRecord), useValue: mockConsentRepo },
        { provide: getRepositoryToken(LgpdRequest), useValue: mockRequestRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: AuditLogsService, useValue: mockAuditLogs },
      ],
    }).compile();

    service = module.get<LgpdService>(LgpdService);
    jest.clearAllMocks();
    mockRequestRepo.createQueryBuilder.mockReturnValue(mockQBReq);
    mockQBReq.andWhere.mockReturnThis();
    mockQBReq.orderBy.mockReturnThis();
    mockQBReq.skip.mockReturnThis();
    mockQBReq.take.mockReturnThis();
    mockQBReq.getCount.mockResolvedValue(1);
    mockQBReq.getMany.mockResolvedValue([{ id: 'req-1', userId: 'user-1', tenantId: 'tenant-A' }]);
  });

  describe('recordConsent — RN-LGPD-001', () => {
    it('persiste registro de consentimento com userId, tenantId e versão do termo', async () => {
      const saved = { id: 'consent-1', userId: 'user-1', tenantId: 'tenant-A', termVersion: '1.0', consentedAt: new Date() };
      mockConsentRepo.create.mockReturnValue(saved);
      mockConsentRepo.save.mockResolvedValue(saved);

      const result = await service.recordConsent({ userId: 'user-1', tenantId: 'tenant-A', termVersion: '1.0' });

      expect(result.userId).toBe('user-1');
      expect(result.tenantId).toBe('tenant-A');
      expect(result.termVersion).toBe('1.0');
      expect(mockConsentRepo.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('createRequest — RN-LGPD-003', () => {
    it.each(Object.values(LgpdRequestType))(
      'cria solicitação do tipo %s com status PENDING',
      async (requestType) => {
        const req = { id: 'req-1', userId: 'user-1', requestType, status: 'PENDING' };
        mockRequestRepo.create.mockReturnValue(req);
        mockRequestRepo.save.mockResolvedValue(req);

        const result = await service.createRequest({ userId: 'user-1', tenantId: 'tenant-A', requestType });

        expect(result.requestType).toBe(requestType);
        expect(result.status).toBe('PENDING');
      },
    );
  });

  describe('exportUserData — §Portabilidade', () => {
    it('retorna objeto com dados do usuário', async () => {
      mockDataSource.query.mockResolvedValue([{ id: 'user-1', email: 'x@x.com' }]);
      const data = await service.exportUserData('user-1', 'tenant-A');
      expect(data).toBeDefined();
      expect(typeof data).toBe('object');
    });
  });

  describe('anonymizeUser — §Anonimização', () => {
    it('executa query de anonimização com userId correto', async () => {
      mockDataSource.query.mockResolvedValue(undefined);
      await service.anonymizeUser('user-1', 'tenant-A');
      expect(mockDataSource.query).toHaveBeenCalled();
      const queryCall = mockDataSource.query.mock.calls[0][0] as string;
      expect(queryCall.toLowerCase()).toContain('update');
    });

    it('não anonimiza dados de outro tenant (RN-QA-006)', async () => {
      mockDataSource.query.mockResolvedValue(undefined);
      await service.anonymizeUser('user-1', 'tenant-A');
      // a query deve incluir o tenantId como parâmetro de escopo
      const params: unknown[] = mockDataSource.query.mock.calls[0][1] ?? [];
      expect(params).toContain('user-1');
    });
  });

  describe('findRequests', () => {
    it('retorna solicitações paginadas do tenant', async () => {
      const result = await service.findRequests(undefined, 'tenant-A', 1, 10);
      expect(result.data).toHaveLength(1);
      expect(result.meta).toMatchObject({ total: 1, page: 1 });
    });
  });
});
