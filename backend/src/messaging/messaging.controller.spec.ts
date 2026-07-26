import { Test, TestingModule } from '@nestjs/testing';
import { MessagingController } from './messaging.controller';
import { MessagingService } from './messaging.service';
import { MessagingGateway } from './messaging.gateway';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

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
};

const mockGateway = {
  broadcastMessage: jest.fn(),
};

describe('MessagingController', () => {
  let controller: MessagingController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MessagingController],
      providers: [
        { provide: MessagingService, useValue: mockSvc },
        { provide: MessagingGateway, useValue: mockGateway },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .compile();

    controller = module.get<MessagingController>(MessagingController);
    jest.clearAllMocks();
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
    expect(mockSvc.getTotalUnread).toHaveBeenCalledWith('u1');
    expect(result).toEqual({ success: true, data: { count: 7 } });
  });

  it('createDirect inicia/retorna a conversa direta com o alvo', async () => {
    mockSvc.getOrCreateDirect.mockResolvedValue({ id: 'conv1' });
    const result = await controller.createDirect('u1', { targetUserId: 'u2' });
    expect(mockSvc.getOrCreateDirect).toHaveBeenCalledWith('u1', 'u2');
    expect(result).toEqual({ success: true, data: { id: 'conv1' } });
  });

  it('createGroup cria o grupo vinculado ao userId e tenantId', async () => {
    const dto = { nome: 'Equipe SP' } as any;
    mockSvc.createGroup.mockResolvedValue({ id: 'grp1' });
    const result = await controller.createGroup('u1', 't1', dto);
    expect(mockSvc.createGroup).toHaveBeenCalledWith('u1', 't1', dto);
    expect(result).toEqual({ success: true, data: { id: 'grp1' } });
  });

  it('createSupport abre conversa de suporte repassando apenas o subject', async () => {
    mockSvc.createSupportConversation.mockResolvedValue({ id: 'sup1' });
    const result = await controller.createSupport('u1', 't1', { subject: 'Dúvida financeira' });
    expect(mockSvc.createSupportConversation).toHaveBeenCalledWith('u1', 't1', 'Dúvida financeira');
    expect(result).toEqual({ success: true, data: { id: 'sup1' } });
  });

  it('getConversation retorna os detalhes escopados ao usuário atual', async () => {
    mockSvc.getConversationDetails.mockResolvedValue({ id: 'conv1', members: [] });
    const result = await controller.getConversation('conv1', 'u1');
    expect(mockSvc.getConversationDetails).toHaveBeenCalledWith('conv1', 'u1');
    expect(result).toEqual({ success: true, data: { id: 'conv1', members: [] } });
  });

  it('updateGroup atualiza nome/descrição do grupo', async () => {
    const dto = { nome: 'Renomeado' } as any;
    mockSvc.updateGroup.mockResolvedValue({ id: 'grp1', ...dto });
    const result = await controller.updateGroup('grp1', 'u1', dto);
    expect(mockSvc.updateGroup).toHaveBeenCalledWith('grp1', 'u1', dto);
    expect(result).toEqual({ success: true, data: { id: 'grp1', ...dto } });
  });

  it('addMember adiciona o membro informado no dto', async () => {
    mockSvc.addMember.mockResolvedValue(undefined);
    const result = await controller.addMember('grp1', 'u1', { userId: 'u2' });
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
    mockSvc.getMessages.mockResolvedValue({ data: [{ id: 'msg1' }], total: 1 });
    const result = await controller.getMessages('conv1', 'u1', 2 as any, 30 as any);
    expect(mockSvc.getMessages).toHaveBeenCalledWith('conv1', 'u1', 2, 30);
    expect(result).toEqual({ success: true, data: [{ id: 'msg1' }], total: 1 });
  });

  it('sendMessage envia via service e também via broadcast do gateway (fallback REST)', async () => {
    const dto = { content: 'oi' } as any;
    mockSvc.sendMessage.mockResolvedValue({ id: 'msg1', content: 'oi' });

    const result = await controller.sendMessage('conv1', 'u1', dto);

    expect(mockSvc.sendMessage).toHaveBeenCalledWith('conv1', 'u1', dto);
    expect(mockGateway.broadcastMessage).toHaveBeenCalledWith('conv1', { id: 'msg1', content: 'oi' });
    expect(result).toEqual({ success: true, data: { id: 'msg1', content: 'oi' } });
  });

  it('editMessage edita apenas o content da mensagem', async () => {
    mockSvc.editMessage.mockResolvedValue({ id: 'msg1', content: 'editado' });
    const result = await controller.editMessage('msg1', 'u1', 'editado');
    expect(mockSvc.editMessage).toHaveBeenCalledWith('msg1', 'u1', 'editado');
    expect(result).toEqual({ success: true, data: { id: 'msg1', content: 'editado' } });
  });

  it('deleteMessage apaga a mensagem do autor atual', async () => {
    mockSvc.deleteMessage.mockResolvedValue(undefined);
    const result = await controller.deleteMessage('msg1', 'u1');
    expect(mockSvc.deleteMessage).toHaveBeenCalledWith('msg1', 'u1');
    expect(result).toEqual({ success: true });
  });

  it('markRead marca a conversa como lida para o usuário atual', async () => {
    mockSvc.markRead.mockResolvedValue(undefined);
    const result = await controller.markRead('conv1', 'u1');
    expect(mockSvc.markRead).toHaveBeenCalledWith('conv1', 'u1');
    expect(result).toEqual({ success: true });
  });
});
