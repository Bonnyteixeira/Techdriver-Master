import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BadRequestException, ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { CorporateService } from './corporate.service';
import { CorporateCompany } from './entities/corporate-company.entity';
import { CorporateContract } from './entities/corporate-contract.entity';
import { CorporateCostCenter } from './entities/corporate-cost-center.entity';
import { CorporateEmployee } from './entities/corporate-employee.entity';
import { CorporateUsageRule } from './entities/corporate-usage-rule.entity';
import { CorporateRideRequest, CorporateRequestStatus } from './entities/corporate-ride-request.entity';
import { CorporateRide } from './entities/corporate-ride.entity';
import { CorporateInvoice } from './entities/corporate-invoice.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// GATE 8 — regras de negócio puras (máquina de estados, validação de enum,
// período de fatura). O enforcement completo (contrato/limites/horário) é
// coberto por scripts/audit/gate8/ contra Postgres real.

const repo = () => ({ findOne: jest.fn(), find: jest.fn(), save: jest.fn((x: any) => x), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0), createQueryBuilder: jest.fn() });

function qbLock(result: any) {
  const b: any = {};
  ['setLock', 'where', 'andWhere', 'orderBy'].forEach((m) => (b[m] = jest.fn(() => b)));
  b.getOne = jest.fn(async () => result);
  b.getMany = jest.fn(async () => (Array.isArray(result) ? result : []));
  return b;
}

describe('CorporateService — regras Gate 8', () => {
  let svc: CorporateService;
  const admA = { sub: 'u', role: Role.TENANT_ADMIN, tenantId: 'A' };
  let requestRepo: any, dataSource: any;

  beforeEach(async () => {
    requestRepo = repo();
    const mgrOf = (over: any = {}) => ({
      query: jest.fn().mockResolvedValue([{ n: 0 }]),
      update: jest.fn(), delete: jest.fn(), save: jest.fn((_e: any, x: any) => x), create: jest.fn((_e: any, x: any) => x),
      findOne: jest.fn(), createQueryBuilder: jest.fn(() => qbLock(null)), ...over,
    });
    dataSource = { transaction: jest.fn(async (cb: any) => cb(mgrOf())), query: jest.fn().mockResolvedValue([{ n: 0 }]), __mgrOf: mgrOf };
    const mod = await Test.createTestingModule({
      providers: [
        CorporateService,
        { provide: getRepositoryToken(CorporateCompany), useValue: repo() },
        { provide: getRepositoryToken(CorporateContract), useValue: repo() },
        { provide: getRepositoryToken(CorporateCostCenter), useValue: repo() },
        { provide: getRepositoryToken(CorporateEmployee), useValue: repo() },
        { provide: getRepositoryToken(CorporateUsageRule), useValue: repo() },
        { provide: getRepositoryToken(CorporateRideRequest), useValue: requestRepo },
        { provide: getRepositoryToken(CorporateRide), useValue: repo() },
        { provide: getRepositoryToken(CorporateInvoice), useValue: repo() },
        { provide: AuditLogsService, useValue: { log: jest.fn() } },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();
    svc = mod.get(CorporateService);
  });

  it('updateRequestStatus rejeita status inválido (400)', async () => {
    await expect(svc.updateRequestStatus('r1', 'BANANA', admA)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updateRequestStatus bloqueia PENDENTE → CONVERTIDA (pula aprovação, 422)', async () => {
    dataSource.transaction = jest.fn(async (cb: any) => cb(dataSource.__mgrOf({
      createQueryBuilder: jest.fn(() => qbLock({ id: 'r1', tenantId: 'A', status: CorporateRequestStatus.PENDENTE })),
    })));
    await expect(svc.updateRequestStatus('r1', 'CONVERTIDA', admA)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('updateRequestStatus bloqueia re-set do mesmo status (409)', async () => {
    dataSource.transaction = jest.fn(async (cb: any) => cb(dataSource.__mgrOf({
      createQueryBuilder: jest.fn(() => qbLock({ id: 'r1', tenantId: 'A', status: CorporateRequestStatus.APROVADA })),
    })));
    await expect(svc.updateRequestStatus('r1', 'APROVADA', admA)).rejects.toBeInstanceOf(ConflictException);
  });

  it('updateRequestStatus bloqueia alteração retroativa CONVERTIDA → PENDENTE (422)', async () => {
    dataSource.transaction = jest.fn(async (cb: any) => cb(dataSource.__mgrOf({
      createQueryBuilder: jest.fn(() => qbLock({ id: 'r1', tenantId: 'A', status: CorporateRequestStatus.CONVERTIDA })),
    })));
    await expect(svc.updateRequestStatus('r1', 'PENDENTE', admA)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('createInvoice rejeita período mal formado (400)', async () => {
    const companyRepo = (svc as any).companyRepo;
    companyRepo.findOne.mockResolvedValue({ id: 'e1', tenantId: 'A' });
    await expect(svc.createInvoice('A', { empresaId: 'e1', periodoInicio: 'xx', periodoFim: '2026-07-31' } as any, admA))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.createInvoice('A', { empresaId: 'e1', periodoInicio: '2026-08-01', periodoFim: '2026-07-31' } as any, admA))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('updateInvoiceStatus rejeita transição ABERTA → PAGA (422)', async () => {
    dataSource.transaction = jest.fn(async (cb: any) => cb(dataSource.__mgrOf({
      createQueryBuilder: jest.fn(() => qbLock({ id: 'i1', tenantId: 'A', status: 'ABERTA', valor: 100 })),
    })));
    await expect(svc.updateInvoiceStatus('i1', 'PAGA', admA)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
