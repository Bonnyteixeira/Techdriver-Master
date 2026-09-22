import { Test, TestingModule } from '@nestjs/testing';
import { NotificationCampaignsController } from './notification-campaigns.controller';
import { NotificationCampaignsService } from './notification-campaigns.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';
import { ROLES_KEY } from '../common/decorators/roles.decorator';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  listTemplates: jest.fn(),
  createTemplate: jest.fn(),
  removeTemplate: jest.fn(),
  listSegments: jest.fn(),
  createSegment: jest.fn(),
  removeSegment: jest.fn(),
  previewAudiencia: jest.fn(),
  listCampaigns: jest.fn(),
  createCampaign: jest.fn(),
  updateCampaign: jest.fn(),
  cancelarCampaign: jest.fn(),
  reenviarCampaign: jest.fn(),
};

describe('NotificationCampaignsController', () => {
  let controller: NotificationCampaignsController;
  const franquia = { role: Role.TENANT_ADMIN, tenantId: 't-propria', sub: 'u1' };
  const matriz = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u2' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationCampaignsController],
      providers: [{ provide: NotificationCampaignsService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<NotificationCampaignsController>(NotificationCampaignsController);
    jest.clearAllMocks();
  });

  describe('resolução de escopo (Matriz vs Franquia)', () => {
    it('franquia sempre usa o próprio tenantId', async () => {
      mockSvc.listTemplates.mockResolvedValue([]);
      await controller.listTemplates(franquia, 'outro-tenant');
      expect(mockSvc.listTemplates).toHaveBeenCalledWith('t-propria');
    });

    it('Matriz usa o tenantId da query quando informado', async () => {
      mockSvc.listTemplates.mockResolvedValue([]);
      await controller.listTemplates(matriz, 't-alvo');
      expect(mockSvc.listTemplates).toHaveBeenCalledWith('t-alvo');
    });

    it('Matriz sem query cai no escopo global (undefined)', async () => {
      mockSvc.listTemplates.mockResolvedValue([]);
      await controller.listTemplates(matriz, undefined);
      expect(mockSvc.listTemplates).toHaveBeenCalledWith(undefined);
    });
  });

  it('createTemplate cria vinculado ao escopo resolvido e ao usuário', async () => {
    mockSvc.createTemplate.mockResolvedValue({ id: 'tpl1' });
    const result = await controller.createTemplate({ nome: 'Boas-vindas' } as any, franquia, undefined);
    expect(mockSvc.createTemplate).toHaveBeenCalledWith('t-propria', { nome: 'Boas-vindas' }, 'u1');
    expect(result).toEqual({ success: true, message: 'Modelo criado com sucesso', data: { id: 'tpl1' } });
  });

  it('removeTemplate remove o modelo, repassando o requester', async () => {
    mockSvc.removeTemplate.mockResolvedValue(undefined);
    await expect(controller.removeTemplate('tpl1', franquia)).resolves.toEqual({ success: true, message: 'Modelo removido' });
    expect(mockSvc.removeTemplate).toHaveBeenCalledWith('tpl1', franquia);
  });

  it('listSegments/createSegment/removeSegment delegam com o escopo resolvido', async () => {
    mockSvc.listSegments.mockResolvedValue([]);
    await controller.listSegments(franquia, undefined);
    expect(mockSvc.listSegments).toHaveBeenCalledWith('t-propria');

    mockSvc.createSegment.mockResolvedValue({ id: 'seg1' });
    await controller.createSegment({ nome: 'Ativos' } as any, franquia, undefined);
    expect(mockSvc.createSegment).toHaveBeenCalledWith('t-propria', { nome: 'Ativos' }, 'u1');

    mockSvc.removeSegment.mockResolvedValue(undefined);
    await expect(controller.removeSegment('seg1', franquia)).resolves.toEqual({ success: true, message: 'Segmentação removida' });
  });

  it('previewAudiencia repassa o escopo resolvido e o dto', async () => {
    mockSvc.previewAudiencia.mockResolvedValue({ total: 500 });
    const result = await controller.previewAudiencia({ segmentoId: 'seg1' } as any, franquia, undefined);
    expect(mockSvc.previewAudiencia).toHaveBeenCalledWith('t-propria', { segmentoId: 'seg1' });
    expect(result).toEqual({ success: true, data: { total: 500 } });
  });

  it('listCampaigns delega com o escopo resolvido', async () => {
    mockSvc.listCampaigns.mockResolvedValue([]);
    await controller.listCampaigns(matriz, undefined);
    expect(mockSvc.listCampaigns).toHaveBeenCalledWith(undefined);
  });

  describe('createCampaign — mensagem varia por tipoEnvio', () => {
    it('mensagem de envio imediato quando tipoEnvio=AGORA', async () => {
      mockSvc.createCampaign.mockResolvedValue({ id: 'camp1' });
      const result = await controller.createCampaign({ tipoEnvio: 'AGORA' } as any, franquia, undefined);
      expect(mockSvc.createCampaign).toHaveBeenCalledWith('t-propria', { tipoEnvio: 'AGORA' }, 'u1');
      expect(result.message).toBe('Notificação enviada');
    });

    it('mensagem de agendamento quando tipoEnvio != AGORA', async () => {
      mockSvc.createCampaign.mockResolvedValue({ id: 'camp1' });
      const result = await controller.createCampaign({ tipoEnvio: 'AGENDADO' } as any, franquia, undefined);
      expect(result.message).toBe('Notificação agendada');
    });
  });

  it('updateCampaign atualiza o agendamento', async () => {
    mockSvc.updateCampaign.mockResolvedValue({ id: 'camp1' });
    const result = await controller.updateCampaign('camp1', { titulo: 'x' } as any, franquia);
    expect(mockSvc.updateCampaign).toHaveBeenCalledWith('camp1', { titulo: 'x' }, franquia);
    expect(result).toEqual({ success: true, message: 'Agendamento atualizado', data: { id: 'camp1' } });
  });

  it('cancelarCampaign cancela o agendamento', async () => {
    mockSvc.cancelarCampaign.mockResolvedValue({ id: 'camp1', status: 'CANCELADA' });
    const result = await controller.cancelarCampaign('camp1', franquia);
    expect(mockSvc.cancelarCampaign).toHaveBeenCalledWith('camp1', franquia);
    expect(result).toEqual({ success: true, message: 'Agendamento cancelado', data: { id: 'camp1', status: 'CANCELADA' } });
  });

  it('reenviarCampaign reenvia a campanha', async () => {
    mockSvc.reenviarCampaign.mockResolvedValue({ id: 'camp1' });
    const result = await controller.reenviarCampaign('camp1', franquia);
    expect(mockSvc.reenviarCampaign).toHaveBeenCalledWith('camp1', franquia);
    expect(result).toEqual({ success: true, message: 'Notificação reenviada', data: { id: 'camp1' } });
  });

  // Fechamento pra produção (2026-09-22) — achado real: SUPPORT_ADMIN tinha
  // permissão de escrita pra disparar/agendar campanha de notificação/push
  // pra base de usuários. Seu escopo é exportação/anonimização de dados
  // pessoais (LGPD), não campanha de marketing/notificação — removido.
  it('não concede acesso a SUPPORT_ADMIN (escopo é LGPD, não disparo de campanha)', () => {
    const roles: Role[] = Reflect.getMetadata(ROLES_KEY, NotificationCampaignsController);
    expect(roles).not.toContain(Role.SUPPORT_ADMIN);
    expect(roles).toEqual([Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER]);
  });
});
