import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MessagingService } from './messaging.service';
import { Conversation } from './entities/conversation.entity';
import { ConversationMember } from './entities/conversation-member.entity';
import { Message } from './entities/message.entity';

// Certificação de produção (Gestão Operacional): módulo nunca teve suíte
// própria — cobre aqui especificamente isMember(), extraído nesta passada
// pra fechar o achado real de MessagingGateway.handleTyping (broadcast de
// "digitando" sem checar participação).

const mockConvRepo = {};
const mockMemberRepo = { findOne: jest.fn() };
const mockMsgRepo = {};

describe('MessagingService.isMember (achado real — base do fix de chat.typing)', () => {
  let service: MessagingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagingService,
        { provide: getRepositoryToken(Conversation), useValue: mockConvRepo },
        { provide: getRepositoryToken(ConversationMember), useValue: mockMemberRepo },
        { provide: getRepositoryToken(Message), useValue: mockMsgRepo },
      ],
    }).compile();

    service = module.get(MessagingService);
    jest.clearAllMocks();
  });

  it('devolve true quando existe vínculo de membro pra (conversationId, userId)', async () => {
    mockMemberRepo.findOne.mockResolvedValue({ id: 'member-1', conversationId: 'conv-1', userId: 'user-1' });
    await expect(service.isMember('conv-1', 'user-1')).resolves.toBe(true);
  });

  it('devolve false quando não existe vínculo (usuário não é membro desta conversa)', async () => {
    mockMemberRepo.findOne.mockResolvedValue(null);
    await expect(service.isMember('conv-alheia', 'user-atacante')).resolves.toBe(false);
    expect(mockMemberRepo.findOne).toHaveBeenCalledWith({ where: { conversationId: 'conv-alheia', userId: 'user-atacante' } });
  });
});
