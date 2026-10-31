import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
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
const mockCampaignRepo = { findOne: jest.fn(), find: jest.fn(), update: jest.fn(), create: jest.fn(), save: jest.fn() };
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
    mockCampaignRepo.find.mockResolvedValue([]);
    mockFcmService.sendToMultiple.mockResolvedValue({ successCount: 0, failureCount: 0 });
    mockNotificationsService.create.mockResolvedValue(undefined);
  });

  // AUDITORIA ENTERPRISE GOLD (achado real, reproduzido ao vivo: subi uma
  // linha em EM_PROCESSAMENTO manualmente, reiniciei o contêiner do backend,
  // a linha ficou presa pra sempre — sem esta correção, nenhum crash no meio
  // do dispatch() de um envio imediato jamais se recupera sozinho).
  describe('onModuleInit — reconciliação de campanhas travadas em EM_PROCESSAMENTO', () => {
    beforeEach(() => {
      jest.spyOn(service, 'resolverAudiencia').mockResolvedValue({ motoristas: [], passageiros: [] });
    });

    it('reprocessa campanhas encontradas travadas no boot', async () => {
      const travada = { id: 'travada1', tenantId: 'tenant-A', titulo: 'Travada', destinatarioTipo: NotificationDestinatarioTipo.TODOS_USUARIOS, criterios: null, status: NotificationCampaignStatus.EM_PROCESSAMENTO };
      mockCampaignRepo.find.mockResolvedValue([travada]);
      await service.onModuleInit();
      expect(mockCampaignRepo.find).toHaveBeenCalledWith({ where: { status: NotificationCampaignStatus.EM_PROCESSAMENTO } });
      expect(mockFcmService.sendToMultiple).toHaveBeenCalled();
      expect(mockCampaignRepo.update).toHaveBeenCalledWith('travada1', expect.objectContaining({ status: NotificationCampaignStatus.CONCLUIDA }));
    });

    it('não faz nada quando não há campanhas travadas', async () => {
      mockCampaignRepo.find.mockResolvedValue([]);
      await service.onModuleInit();
      expect(mockFcmService.sendToMultiple).not.toHaveBeenCalled();
    });

    it('uma falha ao reprocessar uma campanha não impede o reprocessamento das demais', async () => {
      // findOne não é chamado neste caminho (dispatchAgendada->dispatch usa
      // só o objeto já carregado por find()) — não mockar aqui de propósito,
      // pra não deixar valores "once" não consumidos vazarem pro próximo teste.
      const a = { id: 'a', tenantId: 't1', titulo: 'A', destinatarioTipo: NotificationDestinatarioTipo.TODOS_USUARIOS, criterios: null, status: NotificationCampaignStatus.EM_PROCESSAMENTO };
      const b = { id: 'b', tenantId: 't2', titulo: 'B', destinatarioTipo: NotificationDestinatarioTipo.TODOS_USUARIOS, criterios: null, status: NotificationCampaignStatus.EM_PROCESSAMENTO };
      mockCampaignRepo.find.mockResolvedValue([a, b]);
      mockFcmService.sendToMultiple.mockRejectedValueOnce(new Error('falha simulada')).mockResolvedValueOnce({ successCount: 0, failureCount: 0 });
      await expect(service.onModuleInit()).resolves.not.toThrow();
      expect(mockFcmService.sendToMultiple).toHaveBeenCalledTimes(2);
    });
  });

  it('dispatch registra a mensagem in-app para motorista E passageiro com conta (tela de Notificações do app)', async () => {
    mockTenantRepo.findOne.mockResolvedValue({ id: 'tenant-A', name: 'Catanduva' });
    jest.spyOn(service, 'resolverAudiencia').mockResolvedValue({
      motoristas: [{ id: 'm1', userId: 'um1', tenantId: 'tenant-A', fcmToken: 'tk-m' } as any],
      passageiros: [
        { id: 'p1', userId: 'up1', tenantId: 'tenant-A', fcmToken: 'tk-p' } as any,
        { id: 'p2', userId: null, tenantId: 'tenant-A', fcmToken: null } as any,
      ],
    });
    const campanha = { id: 'c1', tenantId: 'tenant-A', titulo: 'Oi', mensagem: 'Msg', destinatarioTipo: NotificationDestinatarioTipo.TODOS_USUARIOS, criterios: null } as any;

    await service.dispatchAgendada(campanha);

    expect(mockFcmService.sendToMultiple).toHaveBeenCalledWith('tenant-A', ['tk-m', 'tk-p'], 'Oi', 'Msg', expect.any(Object), undefined);
    expect(mockNotificationsService.create).toHaveBeenCalledTimes(2);
    expect(mockNotificationsService.create).toHaveBeenCalledWith('um1', 'tenant-A', 'Oi', 'Msg', undefined, 'c1', 'notification_campaign', 'TechDriver Catanduva');
    expect(mockNotificationsService.create).toHaveBeenCalledWith('up1', 'tenant-A', 'Oi', 'Msg', undefined, 'c1', 'notification_campaign', 'TechDriver Catanduva');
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

  // AUDITORIA ENTERPRISE (achado real, execução ao vivo contra a API):
  // cancelarCampaign não checava o status atual — uma campanha CONCLUIDA
  // (já entregue de verdade aos destinatários) podia ser "cancelada" só
  // trocando o status no banco, sem nenhum efeito no envio já ocorrido.
  // Confirmado: POST .../cancelar numa CONCLUIDA respondia 201 e virava
  // CANCELADA. Corrigido: só AGENDADA pode ser cancelada.
  it.each([NotificationCampaignStatus.CONCLUIDA, NotificationCampaignStatus.CANCELADA, NotificationCampaignStatus.EM_PROCESSAMENTO])(
    'cancelarCampaign rejeita campanha com status %s (só AGENDADA pode ser cancelada)',
    async (status) => {
      mockCampaignRepo.findOne.mockResolvedValue({ id: 'camp1', tenantId: 'tenant-A', status });
      await expect(service.cancelarCampaign('camp1', franquiaA)).rejects.toThrow(BadRequestException);
      expect(mockCampaignRepo.update).not.toHaveBeenCalled();
    },
  );

  it('cancelarCampaign permite quando o status é AGENDADA', async () => {
    mockCampaignRepo.findOne.mockResolvedValue({ id: 'camp1', tenantId: 'tenant-A', status: NotificationCampaignStatus.AGENDADA });
    await expect(service.cancelarCampaign('camp1', franquiaA)).resolves.not.toThrow();
    expect(mockCampaignRepo.update).toHaveBeenCalledWith('camp1', { status: NotificationCampaignStatus.CANCELADA });
  });

  // AUDITORIA ENTERPRISE (achado real): reenviarCampaign não checava o
  // status original — era possível reenviar uma campanha AGENDADA (nunca
  // chegou a sair) ou CANCELADA (cancelada de propósito), disparando um
  // envio real que nunca deveria ter acontecido. O frontend só mostra o
  // botão "Reenviar" para CONCLUIDA — a API aceitava as três igualmente.
  it.each([NotificationCampaignStatus.AGENDADA, NotificationCampaignStatus.CANCELADA, NotificationCampaignStatus.EM_PROCESSAMENTO])(
    'reenviarCampaign rejeita campanha com status %s (só CONCLUIDA pode ser reenviada)',
    async (status) => {
      mockCampaignRepo.findOne.mockResolvedValue({ id: 'camp1', tenantId: 'tenant-A', status, destinatarioTipo: NotificationDestinatarioTipo.TODOS_USUARIOS, criterios: null });
      await expect(service.reenviarCampaign('camp1', franquiaA)).rejects.toThrow(BadRequestException);
      expect(mockFcmService.sendToMultiple).not.toHaveBeenCalled();
      expect(mockCampaignRepo.save).not.toHaveBeenCalled();
    },
  );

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
