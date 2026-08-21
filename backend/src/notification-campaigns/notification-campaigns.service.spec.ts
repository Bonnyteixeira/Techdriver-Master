import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { NotificationCampaignsService } from './notification-campaigns.service';
import { NotificationTemplate } from './entities/notification-template.entity';
import { NotificationSegment } from './entities/notification-segment.entity';
import { NotificationCampaign, NotificationCampaignStatus, NotificationDestinatarioTipo, NotificationTipoEnvio } from './entities/notification-campaign.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { FcmService } from '../notifications/fcm.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ConfigService } from '@nestjs/config';
import { Role } from '../roles/roles.enum';

// RN-QA-012: isolamento multi-tenant em campanhas de notificação (achado real de
// auditoria — controller inteiro sem @Roles antes desta correção).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockTemplateRepo = { findOne: jest.fn(), delete: jest.fn() };
const mockSegmentRepo = { findOne: jest.fn(), delete: jest.fn() };
const mockCampaignRepo = { findOne: jest.fn(), update: jest.fn(), create: jest.fn(), save: jest.fn() };
const mockMotoristaRepo = {};
const mockPassageiroRepo = {};
const mockTenantRepo = { findOne: jest.fn() };
const mockFcmService = { sendToMultiple: jest.fn() };
const mockNotificationsService = { create: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockConfigService = { get: jest.fn((_key: string, defaultValue?: string) => defaultValue) };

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
        { provide: getRepositoryToken(Tenant), useValue: mockTenantRepo },
        { provide: FcmService, useValue: mockFcmService },
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<NotificationCampaignsService>(NotificationCampaignsService);
    jest.clearAllMocks();
    mockCampaignRepo.update.mockResolvedValue({ affected: 1 });
    mockFcmService.sendToMultiple.mockResolvedValue({ successCount: 0, failureCount: 0 });
    mockNotificationsService.create.mockResolvedValue(undefined);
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

  describe('createCampaign — envio imediato registra notificação in-app (não só push FCM)', () => {
    const dto = {
      titulo: 'Manutenção programada', mensagem: 'O app ficará indisponível às 23h.',
      tipoEnvio: NotificationTipoEnvio.AGORA, destinatarioTipo: NotificationDestinatarioTipo.MOTORISTAS,
    } as any;

    beforeEach(() => {
      jest.spyOn(service, 'resolverAudiencia').mockResolvedValue({
        motoristas: [
          { id: 'mot-1', tenantId: 'tenant-A', userId: 'user-1', fcmToken: 'token-1' },
          { id: 'mot-2', tenantId: 'tenant-A', userId: null, fcmToken: null }, // sem conta de app
        ] as any,
        passageiros: [],
      });
      mockCampaignRepo.create.mockImplementation((v: any) => v);
      mockCampaignRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'camp-1', ...v }));
      mockCampaignRepo.findOne.mockResolvedValue({ id: 'camp-1', ...dto });
      mockTenantRepo.findOne.mockResolvedValue({ id: 'tenant-A', name: 'Catanduva' });
    });

    it('cria a notificação in-app pro motorista com conta de app, usando o tenantId REAL dele (não o da campanha) e o remetente resolvido do tenant da campanha', async () => {
      await service.createCampaign('tenant-A', dto, 'admin-1');

      expect(mockNotificationsService.create).toHaveBeenCalledTimes(1);
      expect(mockNotificationsService.create).toHaveBeenCalledWith(
        'user-1', 'tenant-A', 'Manutenção programada', 'O app ficará indisponível às 23h.',
        undefined, 'camp-1', 'notification_campaign', 'TechDriver Catanduva',
      );
    });

    it('não tenta criar notificação in-app pro motorista sem conta de app (userId null)', async () => {
      await service.createCampaign('tenant-A', dto, 'admin-1');
      expect(mockNotificationsService.create).not.toHaveBeenCalledWith(
        expect.anything(), expect.anything(), expect.anything(), expect.anything(),
        expect.anything(), expect.anything(), 'notification_campaign', expect.anything(),
      ); // só a 1 chamada acima, nunca uma segunda pro mot-2
      expect(mockNotificationsService.create).toHaveBeenCalledTimes(1);
    });

    it('campanha global da Matriz (tenantId null) usa o tenantId de cada motorista, nunca null, e remetente "TechDriver Matriz" sem consultar Tenant', async () => {
      jest.spyOn(service, 'resolverAudiencia').mockResolvedValue({
        motoristas: [
          { id: 'mot-1', tenantId: 'tenant-A', userId: 'user-1', fcmToken: 'token-1' },
          { id: 'mot-2', tenantId: 'tenant-B', userId: 'user-2', fcmToken: 'token-2' },
        ] as any,
        passageiros: [],
      });

      await service.createCampaign(null, dto, 'admin-3');

      expect(mockNotificationsService.create).toHaveBeenCalledWith('user-1', 'tenant-A', expect.any(String), expect.any(String), undefined, 'camp-1', 'notification_campaign', 'TechDriver Matriz');
      expect(mockNotificationsService.create).toHaveBeenCalledWith('user-2', 'tenant-B', expect.any(String), expect.any(String), undefined, 'camp-1', 'notification_campaign', 'TechDriver Matriz');
      expect(mockTenantRepo.findOne).not.toHaveBeenCalled();
    });
  });
});
