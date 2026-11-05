jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import { createSupportChatService, ehMinha, mesclarMensagens, ChatMensagem } from './supportChat.service';

const msg = (id: string, createdAt: string, authorId = 'u1'): ChatMensagem => ({
  id, ticketId: 't', authorId, authorName: 'x', content: id, attachmentUrl: null, createdAt,
});

describe('COMP-F8-01 — chat com o suporte', () => {
  it('mescla mensagens sem duplicar e em ordem de envio', () => {
    const r = mesclarMensagens(
      [msg('a', '2026-11-04T10:00:00Z'), msg('b', '2026-11-04T10:01:00Z')],
      [msg('b', '2026-11-04T10:01:00Z'), msg('c', '2026-11-04T10:00:30Z')],
    );
    expect(r.map((m) => m.id)).toEqual(['a', 'c', 'b']);
  });

  it('identifica a mensagem do próprio usuário', () => {
    expect(ehMinha({ authorId: 'u1' }, 'u1')).toBe(true);
    expect(ehMinha({ authorId: 'agente' }, 'u1')).toBe(false);
    expect(ehMinha({ authorId: 'u1' }, undefined)).toBe(false);
  });

  it('usa a rota do papel (passageiro × motorista)', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: { ticket: null, messages: [] } } });
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { ticket: { id: 't' }, message: { id: 'm' } } } });
    await createSupportChatService('passengers').obter();
    await createSupportChatService('motoristas').enviar('oi');
    expect(api.get).toHaveBeenCalledWith('/passengers/me/support-chat');
    expect(api.post).toHaveBeenCalledWith('/motoristas/me/support-chat/messages', { content: 'oi' });
  });
});
