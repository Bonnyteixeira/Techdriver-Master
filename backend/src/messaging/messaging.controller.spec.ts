import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { MessagingController } from './messaging.controller';
import { MessagingService } from './messaging.service';
import { MessagingGateway } from './messaging.gateway';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { ALLOW_ANY_AUTHENTICATED_KEY } from '../common/decorators/allow-any-authenticated.decorator';
import { REQUIRE_MODULE_KEY } from '../common/decorators/require-module.decorator';
import { CENTRAL_COMUNICACAO_ROLES, Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  getMyConversations: jest.fn(),
  getTotalUnread: jest.fn(),
  getOrCreateDirect: jest.fn(),
  createGroup: jest.fn(),
  createSupportConversation: jest.fn(),
  getConversationDetails: jest.fn(),
  updateGroup: jest.fn(),
  addMember: jest.fn(),
  removeMember: jest.fn(),
  getMessages: jest.fn(),
  sendMessage: jest.fn(),
  editMessage: jest.fn(),
  deleteMessage: jest.fn(),
  markRead: jest.fn(),
  getContacts: jest.fn(),
  dashboard: jest.fn(),
  buscarMensagens: jest.fn(),
  getConfiguracao: jest.fn(),
  atualizarConfiguracao: jest.fn(),
};

const mockGateway = {
  broadcastMessage: jest.fn(),
};

describe('MessagingController', () => {
  let controller: MessagingController;
  const franquia = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 't1' };
  const master = { sub: 'm1', role: Role.MASTER_ADMIN, tenantId: null };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MessagingController],
      providers: [
        { provide: MessagingService, useValue: mockSvc },
        { provide: MessagingGateway, useValue: mockGateway },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<MessagingController>(MessagingController);
    jest.clearAllMocks();
  });

  // Achado real desta remediação (auto-descoberto): `@Roles()` em nível de
  // CLASSE seria herdado por TODO handler via Reflector.getAllAndOverride —
  // inclusive `createSupport`, que precisa ficar aberto a qualquer
  // autenticado. Este teste prova que o controller usa `@Roles()` por MÉTODO
  // (nunca na classe) e que só `createSupport` está marcado
  // `@AllowAnyAuthenticated()` sem `@Roles()` — do jeito que faz o escape
  // hatch funcionar de verdade no RolesGuard real (não só no mock daqui).
  describe('RBAC — @Roles() por método (nunca na classe) + RequireModule', () => {
    const reflector = new Reflector();

    it('a classe não declara @Roles() (evitaria o escape hatch de createSupport)', () => {
      expect(reflector.get(ROLES_KEY, MessagingController)).toBeUndefined();
    });

    it('createSupport é o único handler com @AllowAnyAuthenticated() e sem @Roles() próprio', () => {
      expect(reflector.get(ALLOW_ANY_AUTHENTICATED_KEY, MessagingController.prototype.createSupport)).toBe(true);
      expect(reflector.get(ROLES_KEY, MessagingController.prototype.createSupport)).toBeUndefined();
    });

    // Achado ALTO (Fase 6) — nem messaging.controller.ts nem comunicados.controller.ts
    // tinham @RequireModule('central-comunicacao'): o toggle do wizard de
    // franquia não bloqueava nada no backend, só escondia o link na Sidebar.
    it('a classe inteira exige @RequireModule("central-comunicacao") — inclusive createSupport, via ModuleAccessGuard que já isenta DRIVER/PASSENGER', () => {
      expect(reflector.get<string[]>(REQUIRE_MODULE_KEY, MessagingController)).toEqual(['central-comunicacao']);
    });

    it.each([
      'myConversations', 'totalUnread', 'createDirect', 'createGroup', 'getConversation', 'updateGroup',
      'addMember', 'removeMember', 'getMessages', 'sendMessage', 'editMessage', 'deleteMessage', 'markRead',
      'contacts', 'dashboard', 'searchMessages', 'getConfiguracao', 'atualizarConfiguracao',
    ])('%s exige CENTRAL_COMUNICACAO_ROLES (nunca DRIVER/PASSENGER)', (metodo) => {
      const roles = reflector.get<Role[]>(ROLES_KEY, (MessagingController.prototype as any)[metodo]);
      expect(roles).toEqual(CENTRAL_COMUNICACAO_ROLES);
      expect(roles).not.toContain(Role.DRIVER);
      expect(roles).not.toContain(Role.PASSENGER);
      expect(roles).not.toContain(Role.CONTADOR);
    });
  });

  it('contacts devolve a lista de contatos elegíveis', async () => {
    mockSvc.getContacts.mockResolvedValue([{ id: 'c1' }]);
    const result = await controller.contacts();
    expect(result).toEqual({ success: true, data: [{ id: 'c1' }] });
  });

  it('dashboard repassa o Requester (sub/role/tenantId/ip) e o período', async () => {
    mockSvc.dashboard.mockResolvedValue({ periodo: '7 Dias' });
    const result = await controller.dashboard(franquia as any, '7 Dias' as any, '10.0.0.1');
    expect(mockSvc.dashboard).toHaveBeenCalledWith(
      { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 't1', ip: '10.0.0.1' },
      '7 Dias',
    );
    expect(result).toEqual({ success: true, data: { periodo: '7 Dias' } });
  });

  it('searchMessages repassa o Requester e a query, devolve data+meta', async () => {
    mockSvc.buscarMensagens.mockResolvedValue({ data: [{ id: 'm1' }], meta: { total: 1 } });
    const result = await controller.searchMessages(franquia as any, { page: 1 } as any, '10.0.0.1');
    expect(mockSvc.buscarMensagens).toHaveBeenCalledWith(
      { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 't1', ip: '10.0.0.1' },
      { page: 1 },
    );
    expect(result).toEqual({ success: true, data: [{ id: 'm1' }], meta: { total: 1 } });
  });

  describe('configuração', () => {
    it('franquia sempre lê/escreve o PRÓPRIO tenant (ignora ?tenantId= no corpo)', async () => {
      mockSvc.getConfiguracao.mockResolvedValue({ permitirImagens: true });
      await controller.getConfiguracao(franquia as any, 'tenant-outro');
      expect(mockSvc.getConfiguracao).toHaveBeenCalledWith('t1');
    });

    it('Matriz escolhe o tenant via query, com UUID validado', async () => {
      await expect(controller.getConfiguracao(master as any, 'nao-uuid')).rejects.toThrow(/tenant/i);
      expect(mockSvc.getConfiguracao).not.toHaveBeenCalled();
    });

    it('Matriz sem tenantId (escopo de rede) devolve data:null em vez de aplicar uma config global', async () => {
      const r = await controller.getConfiguracao(master as any, undefined);
      expect(mockSvc.getConfiguracao).not.toHaveBeenCalled();
      expect(r).toEqual({ success: true, data: null });
    });

    it('Matriz com tenantId válido consulta a config daquela franquia', async () => {
      mockSvc.getConfiguracao.mockResolvedValue({ permitirImagens: true });
      await controller.getConfiguracao(master as any, '11111111-1111-4111-8111-111111111111');
      expect(mockSvc.getConfiguracao).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111');
    });

    it('atualizarConfiguracao (franquia) grava no próprio tenant e audita via service', async () => {
      mockSvc.atualizarConfiguracao.mockResolvedValue({ permitirImagens: false });
      const r = await controller.atualizarConfiguracao(franquia as any, { permitirImagens: false } as any);
      expect(mockSvc.atualizarConfiguracao).toHaveBeenCalledWith('t1', { permitirImagens: false }, expect.objectContaining({ sub: 'u1' }));
      expect(r).toEqual({ success: true, message: 'Configurações salvas', data: { permitirImagens: false } });
    });

    it('Matriz sem tenantId no PATCH → erro (nunca aplica de rede)', async () => {
      await expect(controller.atualizarConfiguracao(master as any, {} as any)).rejects.toThrow();
      expect(mockSvc.atualizarConfiguracao).not.toHaveBeenCalled();
    });
  });

  it('myConversations retorna as conversas do usuário atual', async () => {
    mockSvc.getMyConversations.mockResolvedValue([{ id: 'conv1' }]);
    const result = await controller.myConversations('u1');
    expect(mockSvc.getMyConversations).toHaveBeenCalledWith('u1');
    expect(result).toEqual({ success: true, data: [{ id: 'conv1' }] });
  });

  it('totalUnread retorna a contagem envelopada em {count}', async () => {
    mockSvc.getTotalUnread.mockResolvedValue(7);
    const result = await controller.totalUnread('u1');
    expect(result).toEqual({ success: true, data: { count: 7 } });
  });

  it('createDirect propaga requester (role/tenant/ip) pro service', async () => {
    mockSvc.getOrCreateDirect.mockResolvedValue({ id: 'conv1' });
    const result = await controller.createDirect(franquia as any, { targetUserId: 'u2' } as any, '1.2.3.4');
    expect(mockSvc.getOrCreateDirect).toHaveBeenCalledWith('u1', 'u2', expect.objectContaining({ role: Role.TENANT_ADMIN, tenantId: 't1', ip: '1.2.3.4' }));
    expect(result).toEqual({ success: true, data: { id: 'conv1' } });
  });

  it('createGroup cria o grupo vinculado ao userId e tenantId', async () => {
    const dto = { name: 'Equipe SP', memberIds: [] } as any;
    mockSvc.createGroup.mockResolvedValue({ id: 'grp1' });
    const result = await controller.createGroup(franquia as any, dto, '1.2.3.4');
    expect(mockSvc.createGroup).toHaveBeenCalledWith('u1', 't1', dto, expect.objectContaining({ sub: 'u1' }));
    expect(result).toEqual({ success: true, data: { id: 'grp1' } });
  });

  it('createGroup (Matriz sem tenantId) normaliza pra null — grupo de rede', async () => {
    mockSvc.createGroup.mockResolvedValue({ id: 'grp1' });
    await controller.createGroup(master as any, { name: 'Rede', memberIds: [] } as any);
    expect(mockSvc.createGroup).toHaveBeenCalledWith('m1', null, expect.anything(), expect.anything());
  });

  it('createSupport abre conversa de suporte repassando apenas o subject', async () => {
    mockSvc.createSupportConversation.mockResolvedValue({ id: 'sup1' });
    const result = await controller.createSupport('u1', 't1', { subject: 'Dúvida financeira' } as any);
    expect(mockSvc.createSupportConversation).toHaveBeenCalledWith('u1', 't1', 'Dúvida financeira');
    expect(result).toEqual({ success: true, data: { id: 'sup1' } });
  });

  it('getConversation retorna os detalhes escopados ao usuário atual', async () => {
    mockSvc.getConversationDetails.mockResolvedValue({ id: 'conv1', members: [] });
    const result = await controller.getConversation('conv1', 'u1');
    expect(result).toEqual({ success: true, data: { id: 'conv1', members: [] } });
  });

  it('updateGroup atualiza nome/descrição/permissão do grupo', async () => {
    const dto = { name: 'Renomeado' } as any;
    mockSvc.updateGroup.mockResolvedValue({ id: 'grp1', ...dto });
    const result = await controller.updateGroup('grp1', 'u1', dto);
    expect(mockSvc.updateGroup).toHaveBeenCalledWith('grp1', 'u1', dto);
    expect(result).toEqual({ success: true, data: { id: 'grp1', ...dto } });
  });

  it('addMember adiciona o membro informado no dto', async () => {
    mockSvc.addMember.mockResolvedValue(undefined);
    const result = await controller.addMember('grp1', 'u1', { userId: 'u2' } as any);
    expect(mockSvc.addMember).toHaveBeenCalledWith('grp1', 'u1', 'u2');
    expect(result).toEqual({ success: true, message: 'Membro adicionado' });
  });

  it('removeMember remove o membro informado no path', async () => {
    mockSvc.removeMember.mockResolvedValue(undefined);
    const result = await controller.removeMember('grp1', 'u2', 'u1');
    expect(mockSvc.removeMember).toHaveBeenCalledWith('grp1', 'u1', 'u2');
    expect(result).toEqual({ success: true, message: 'Membro removido' });
  });

  it('getMessages repassa paginação numérica', async () => {
    mockSvc.getMessages.mockResolvedValue({ data: [{ id: 'msg1' }], meta: {} });
    const result = await controller.getMessages('conv1', 'u1', 2 as any, 30 as any);
    expect(mockSvc.getMessages).toHaveBeenCalledWith('conv1', 'u1', 2, 30);
    expect(result).toEqual({ success: true, data: [{ id: 'msg1' }], meta: {} });
  });

  it('getMessages usa os defaults de paginação do controller (page=1, limit=50) quando omitidos', async () => {
    mockSvc.getMessages.mockResolvedValue({ data: [], meta: {} });
    await controller.getMessages('conv1', 'u1');
    expect(mockSvc.getMessages).toHaveBeenCalledWith('conv1', 'u1', 1, 50);
  });

  it('sendMessage envia via service, propaga requester e também faz broadcast (fallback REST)', async () => {
    const dto = { content: 'oi' } as any;
    mockSvc.sendMessage.mockResolvedValue({ id: 'msg1', content: 'oi' });

    const result = await controller.sendMessage('conv1', franquia as any, dto, '1.2.3.4');

    expect(mockSvc.sendMessage).toHaveBeenCalledWith('conv1', 'u1', dto, expect.objectContaining({ ip: '1.2.3.4' }));
    expect(mockGateway.broadcastMessage).toHaveBeenCalledWith('conv1', { id: 'msg1', content: 'oi' });
    expect(result).toEqual({ success: true, data: { id: 'msg1', content: 'oi' } });
  });

  it('editMessage edita apenas o content da mensagem', async () => {
    mockSvc.editMessage.mockResolvedValue({ id: 'msg1', content: 'editado' });
    const result = await controller.editMessage('msg1', franquia as any, 'editado');
    expect(mockSvc.editMessage).toHaveBeenCalledWith('msg1', 'u1', 'editado', expect.objectContaining({ sub: 'u1' }));
    expect(result).toEqual({ success: true, data: { id: 'msg1', content: 'editado' } });
  });

  it('deleteMessage apaga a mensagem do autor atual', async () => {
    mockSvc.deleteMessage.mockResolvedValue(undefined);
    const result = await controller.deleteMessage('msg1', franquia as any);
    expect(mockSvc.deleteMessage).toHaveBeenCalledWith('msg1', 'u1', expect.objectContaining({ sub: 'u1' }));
    expect(result).toEqual({ success: true });
  });

  it('markRead marca a conversa como lida para o usuário atual', async () => {
    mockSvc.markRead.mockResolvedValue(undefined);
    const result = await controller.markRead('conv1', 'u1');
    expect(result).toEqual({ success: true });
  });
});
