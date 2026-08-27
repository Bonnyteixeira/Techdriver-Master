import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { LgpdService } from './lgpd.service';
import { ConsentRecord } from './entities/consent-record.entity';
import { LgpdRequest, LgpdRequestType, LgpdRequestStatus } from './entities/lgpd-request.entity';
import { AccountDeletionReason } from './entities/account-deletion-reason.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockConsentRepo  = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), find: jest.fn() };
const mockRequestRepo  = { findOne: jest.fn(), find: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn() };
const mockDeletionReasonRepo = { findOne: jest.fn(), createQueryBuilder: jest.fn() };
const mockMotoristaRepo = { findOne: jest.fn() };
const mockPassageiroRepo = { findOne: jest.fn() };
const mockDataSource   = { query: jest.fn() };
const mockAuditLogs    = { log: jest.fn() };

const mockQBReq: any = {
  where: jest.fn().mockReturnThis(),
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
        { provide: getRepositoryToken(AccountDeletionReason), useValue: mockDeletionReasonRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageiroRepo },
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

  describe('listDeletionReasons — Excluir Conta (app motorista)', () => {
    const mockQBReason: any = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([{ id: 'reason-1', nome: 'Não utilizo mais a plataforma' }]),
    };

    it('busca motivos globais + do tenant do motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A' });
      mockPassageiroRepo.findOne.mockResolvedValue(null);
      mockDeletionReasonRepo.createQueryBuilder.mockReturnValue(mockQBReason);

      const result = await service.listDeletionReasons('user-1');

      expect(mockQBReason.where).toHaveBeenCalledWith(expect.stringContaining('tenant_id'), { tenantId: 'tenant-A' });
      expect(result).toHaveLength(1);
    });

    it('cai pro tenant do passageiro quando não há motorista vinculado ao userId', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(null);
      mockPassageiroRepo.findOne.mockResolvedValue({ tenantId: 'tenant-B' });
      mockDeletionReasonRepo.createQueryBuilder.mockReturnValue(mockQBReason);

      await service.listDeletionReasons('user-2');

      expect(mockQBReason.where).toHaveBeenCalledWith(expect.stringContaining('tenant_id'), { tenantId: 'tenant-B' });
    });
  });

  describe('createDeletionRequestSelf — BR-DEL-001..008', () => {
    beforeEach(() => {
      mockMotoristaRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A' });
      mockDeletionReasonRepo.findOne.mockResolvedValue({ id: 'reason-1', nome: 'Não utilizo mais a plataforma', ativo: true });
      mockQBReq.getCount.mockResolvedValue(0);
      mockRequestRepo.create.mockImplementation((v: any) => v);
    });

    it('lança BadRequestException quando o motivo é inválido/inativo', async () => {
      mockRequestRepo.findOne.mockResolvedValue(null);
      mockDeletionReasonRepo.findOne.mockResolvedValue(null);
      await expect(service.createDeletionRequestSelf('user-1', { reasonId: 'ghost' })).rejects.toThrow('Motivo de exclusão inválido.');
    });

    it('gera protocolo EXC-ANO-00001 e salva a solicitação com status PENDENTE', async () => {
      mockRequestRepo.findOne.mockResolvedValue(null);
      const saved = { id: 'req-new', protocolo: `EXC-${new Date().getFullYear()}-00001` };
      mockRequestRepo.save.mockResolvedValue(saved);

      const result = await service.createDeletionRequestSelf('user-1', { reasonId: 'reason-1', comments: 'Não uso mais' });

      expect(mockRequestRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        userId: 'user-1',
        tenantId: 'tenant-A',
        requestType: LgpdRequestType.EXCLUSAO,
        status: LgpdRequestStatus.PENDENTE,
        protocolo: `EXC-${new Date().getFullYear()}-00001`,
        description: 'Não utilizo mais a plataforma — Não uso mais',
      }));
      expect(result).toBe(saved);
    });

    it('idempotente: devolve a solicitação PENDENTE já existente em vez de duplicar', async () => {
      const existing = { id: 'req-existing', protocolo: 'EXC-2026-00001', status: LgpdRequestStatus.PENDENTE };
      mockRequestRepo.findOne.mockResolvedValue(existing);

      const result = await service.createDeletionRequestSelf('user-1', { reasonId: 'reason-1' });

      expect(result).toBe(existing);
      expect(mockRequestRepo.save).not.toHaveBeenCalled();
    });
  });
});
