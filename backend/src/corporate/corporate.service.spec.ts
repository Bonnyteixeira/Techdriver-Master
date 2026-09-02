import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { CorporateService } from './corporate.service';
import { CorporateCompany } from './entities/corporate-company.entity';
import { CorporateContract } from './entities/corporate-contract.entity';
import { CorporateCostCenter } from './entities/corporate-cost-center.entity';
import { CorporateEmployee } from './entities/corporate-employee.entity';
import { CorporateUsageRule } from './entities/corporate-usage-rule.entity';
import { CorporateRideRequest } from './entities/corporate-ride-request.entity';
import { CorporateRide } from './entities/corporate-ride.entity';
import { CorporateInvoice } from './entities/corporate-invoice.entity';
import { DataSource } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// RN-QA-009: isolamento multi-tenant no módulo Corporativo — achado real de auditoria
// (nenhum endpoint de :id/criação checava tenantId antes desta correção).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockRepo = () => ({ findOne: jest.fn(), find: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0) });
const mockCompanyRepo = mockRepo();
const mockAuditLogsService = { log: jest.fn() };
const mockDataSource = { transaction: jest.fn(async (cb: any) => cb({ update: jest.fn(), delete: jest.fn(), query: jest.fn().mockResolvedValue([{}]), findOne: jest.fn(), save: jest.fn((_e: any, x: any) => x), create: jest.fn((_e: any, x: any) => x), createQueryBuilder: jest.fn() })), query: jest.fn().mockResolvedValue([{ n: 0 }]) };

describe('CorporateService — isolamento multi-tenant (RN-QA-009)', () => {
  let service: CorporateService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CorporateService,
        { provide: getRepositoryToken(CorporateCompany), useValue: mockCompanyRepo },
        { provide: getRepositoryToken(CorporateContract), useValue: mockRepo() },
        { provide: getRepositoryToken(CorporateCostCenter), useValue: mockRepo() },
        { provide: getRepositoryToken(CorporateEmployee), useValue: mockRepo() },
        { provide: getRepositoryToken(CorporateUsageRule), useValue: mockRepo() },
        { provide: getRepositoryToken(CorporateRideRequest), useValue: mockRepo() },
        { provide: getRepositoryToken(CorporateRide), useValue: mockRepo() },
        { provide: getRepositoryToken(CorporateInvoice), useValue: mockRepo() },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: DataSource, useValue: mockDataSource },
      ],
    }).compile();

    service = module.get<CorporateService>(CorporateService);
    jest.clearAllMocks();
    mockCompanyRepo.update.mockResolvedValue({ affected: 1 });
  });

  it('createCompany nega criação em tenant diferente do requester', async () => {
    await expect(service.createCompany('tenant-B', {}, franquiaA)).rejects.toThrow(ForbiddenException);
    expect(mockCompanyRepo.save).not.toHaveBeenCalled();
  });

  describe('TD-A07 — listagens GET são fail-closed e escopadas', () => {
    const makeQB = () => {
      const qb: any = {};
      ['where', 'orderBy'].forEach((m) => (qb[m] = jest.fn().mockReturnValue(qb)));
      qb.getMany = jest.fn().mockResolvedValue([]);
      return qb;
    };

    it('listCompanies de franquia A trava no próprio tenant, ignorando ?tenantId=B', async () => {
      const qb = makeQB();
      (mockCompanyRepo as any).createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.listCompanies(franquiaA as any, 'tenant-B');
      expect(qb.where).toHaveBeenCalledWith('c.tenant_id = :tenantId', { tenantId: 'tenant-A' });
    });

    it('listCompanies de franquia SEM tenant no token é negada (fail-closed)', async () => {
      await expect(
        service.listCompanies({ sub: 'x', role: Role.FRANCHISEE, tenantId: null } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('listCompanies de Matriz sem ?tenantId enxerga a rede inteira', async () => {
      const qb = makeQB();
      (mockCompanyRepo as any).createQueryBuilder = jest.fn().mockReturnValue(qb);
      await service.listCompanies(matriz as any);
      expect(qb.where).not.toHaveBeenCalled();
    });
  });

  it('createCompany permite criação no próprio tenant', async () => {
    mockCompanyRepo.save.mockResolvedValue({ id: 'c1', tenantId: 'tenant-A' });
    await expect(service.createCompany('tenant-A', {}, franquiaA)).resolves.toBeDefined();
  });

  it('updateCompany nega edição de empresa de outro tenant', async () => {
    mockCompanyRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-A' });
    await expect(service.updateCompany('c1', {}, franquiaB)).rejects.toThrow(ForbiddenException);
    expect(mockCompanyRepo.update).not.toHaveBeenCalled();
  });

  it('removeCompany nega exclusão de empresa de outro tenant', async () => {
    mockCompanyRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-A' });
    await expect(service.removeCompany('c1', franquiaB)).rejects.toThrow(ForbiddenException);
    expect(mockCompanyRepo.delete).not.toHaveBeenCalled();
  });

  it('MASTER_ADMIN cria/edita/exclui em qualquer tenant', async () => {
    mockCompanyRepo.save.mockResolvedValue({ id: 'c1', tenantId: 'tenant-B' });
    await expect(service.createCompany('tenant-B', {}, matriz)).resolves.toBeDefined();

    mockCompanyRepo.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-B' });
    await expect(service.updateCompany('c1', {}, matriz)).resolves.toBeDefined();
    await expect(service.removeCompany('c1', matriz)).resolves.not.toThrow();
  });
});
