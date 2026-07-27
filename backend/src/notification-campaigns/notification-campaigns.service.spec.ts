import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { NotificationCampaignsService } from './notification-campaigns.service';
import { NotificationTemplate } from './entities/notification-template.entity';
import { NotificationSegment } from './entities/notification-segment.entity';
import { NotificationCampaign, NotificationCampaignStatus } from './entities/notification-campaign.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { FcmService } from '../notifications/fcm.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// RN-QA-012: isolamento multi-tenant em campanhas de notificação (achado real de
// auditoria — controller inteiro sem @Roles antes desta correção).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockTemplateRepo = { findOne: jest.fn(), delete: jest.fn() };
const mockSegmentRepo = { findOne: jest.fn(), delete: jest.fn() };
const mockCampaignRepo = { findOne: jest.fn(), update: jest.fn() };
const mockMotoristaRepo = {};
const mockPassageiroRepo = {};
const mockFcmService = {};
const mockAuditLogsService = { log: jest.fn() };

describe('NotificationCampaignsService — isolamento multi-tenant (RN-QA-012)', () => {
  let service: NotificationCampaignsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationCampaignsService,
        { provide: getRepositoryToken(NotificationTemplate), useValue: mockTemplateRepo },
        { provide: getRepositoryToken(NotificationSegment), useValue: mockSegmentRepo },
        { provide: getRepositoryToken(NotificationCampaign), useValue: mockCampaignRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageiroRepo },
        { provide: FcmService, useValue: mockFcmService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
      ],
    }).compile();

    service = module.get<NotificationCampaignsService>(NotificationCampaignsService);
    jest.clearAllMocks();
    mockCampaignRepo.update.mockResolvedValue({ affected: 1 });
  });

  it('removeTemplate nega remoção de modelo de outro tenant', async () => {
    mockTemplateRepo.findOne.mockResolvedValue({ id: 'tpl1', tenantId: 'tenant-A' });
    await expect(service.removeTemplate('tpl1', franquiaB)).rejects.toThrow(ForbiddenException);
    expect(mockTemplateRepo.delete).not.toHaveBeenCalled();
  });

  it('removeTemplate permite quando o tenant bate', async () => {
    mockTemplateRepo.findOne.mockResolvedValue({ id: 'tpl1', tenantId: 'tenant-A' });
    await expect(service.removeTemplate('tpl1', franquiaA)).resolves.not.toThrow();
  });

  it('MASTER_ADMIN remove modelo de qualquer tenant', async () => {
    mockTemplateRepo.findOne.mockResolvedValue({ id: 'tpl1', tenantId: 'tenant-A' });
    await expect(service.removeTemplate('tpl1', matriz)).resolves.not.toThrow();
  });

  it('cancelarCampaign nega cancelamento de campanha de outro tenant', async () => {
    mockCampaignRepo.findOne.mockResolvedValue({ id: 'camp1', tenantId: 'tenant-A', status: NotificationCampaignStatus.AGENDADA });
    await expect(service.cancelarCampaign('camp1', franquiaB)).rejects.toThrow(ForbiddenException);
    expect(mockCampaignRepo.update).not.toHaveBeenCalled();
  });

  it('updateCampaign nega edição de campanha de outro tenant', async () => {
    mockCampaignRepo.findOne.mockResolvedValue({ id: 'camp1', tenantId: 'tenant-A', status: NotificationCampaignStatus.AGENDADA });
    await expect(service.updateCampaign('camp1', {} as any, franquiaB)).rejects.toThrow(ForbiddenException);
  });

  it('lança NotFoundException quando o template não existe', async () => {
    mockTemplateRepo.findOne.mockResolvedValue(null);
    await expect(service.removeTemplate('inexistente', franquiaA)).rejects.toThrow(NotFoundException);
  });
});
