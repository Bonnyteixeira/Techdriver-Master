import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PassageirosService } from './passageiros.service';
import { Passageiro } from './entities/passageiro.entity';
import { LgpdService } from '../lgpd/lgpd.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { TrackingService } from '../tracking/tracking.service';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Rating } from '../ratings/entities/rating.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { Role } from '../roles/roles.enum';

// RN-QA-010: isolamento multi-tenant em passageiros (achado real de auditoria).

const tenantA = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const tenantB = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const master = { role: Role.MASTER_ADMIN, tenantId: undefined };

const mockRepo = { findOne: jest.fn(), update: jest.fn() };
const mockCorridasRepo = { find: jest.fn(), createQueryBuilder: jest.fn() };
const mockRatingsRepo = { count: jest.fn() };
const mockTenantsRepo = { findOne: jest.fn() };
const mockLgpdService = { recordConsent: jest.fn(), createRequest: jest.fn() };
const mockAuditLogsService = { log: jest.fn(), findAll: jest.fn() };
const mockTrackingService = { getDriverPositions: jest.fn() };
const mockUsersService = { update: jest.fn(), findByEmail: jest.fn() };
const mockEmailService = { otpVerificacao: jest.fn() };

describe('PassageirosService — isolamento multi-tenant (RN-QA-010)', () => {
  let service: PassageirosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PassageirosService,
        { provide: getRepositoryToken(Passageiro), useValue: mockRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: getRepositoryToken(Rating), useValue: mockRatingsRepo },
        { provide: getRepositoryToken(Tenant), useValue: mockTenantsRepo },
        { provide: LgpdService, useValue: mockLgpdService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: TrackingService, useValue: mockTrackingService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    service = module.get<PassageirosService>(PassageirosService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
  });

  it('findOne sem requester não checa tenant (uso interno)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.findOne('p1')).resolves.toBeDefined();
  });

  it('findOne com requester de outro tenant lança ForbiddenException', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.findOne('p1', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('findOne com requester do mesmo tenant funciona', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.findOne('p1', tenantA)).resolves.toBeDefined();
  });

  it('MASTER_ADMIN acessa qualquer tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.findOne('p1', master)).resolves.toBeDefined();
  });

  it('update nega edição de passageiro de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.update('p1', {} as any, tenantB)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('block nega bloqueio de passageiro de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.block('p1', 'motivo', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('lança NotFoundException quando o passageiro não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('inexistente', tenantA)).rejects.toThrow(NotFoundException);
  });

  it('suspend nega suspensão de passageiro de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
    await expect(service.suspend('p1', 'motivo', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('suspend aplica status INATIVO com o motivo em blockReason', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria' });
    await service.suspend('p1', 'reincidência', tenantA);
    expect(mockRepo.update).toHaveBeenCalledWith('p1', { status: 'INATIVO', blockReason: 'reincidência' });
  });

  it('listActivities mapeia audit logs pro shape de atividade', async () => {
    mockAuditLogsService.findAll.mockResolvedValue({
      data: [{ id: 'log-1', resourceId: 'p1', action: 'BLOQUEIO', metadata: { descricao: 'Maria bloqueada' }, createdAt: new Date('2026-01-01') }],
      meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
    });
    mockRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A', name: 'Maria' });

    const result = await service.listActivities('tenant-A');

    expect(mockAuditLogsService.findAll).toHaveBeenCalledWith({ tenantId: 'tenant-A', resource: 'passageiro', resourceId: undefined, page: 1, limit: 50 });
    expect(result.data[0]).toEqual(expect.objectContaining({ passageiroNome: 'Maria', tipo: 'BLOQUEIO', descricao: 'Maria bloqueada' }));
  });
});
