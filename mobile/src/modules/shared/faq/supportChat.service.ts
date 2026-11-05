import { api } from '@core/api/axios';
import { Endpoints, ActorBase } from '@core/api/endpoints';

// COMP-F8-01 — chat com o suporte na Central de Ajuda (passageiro e
// motorista). A conversa é um protocolo da Central de Suporte (backend
// SupportService.getChatSuporte/enviarMensagemChat): a equipe responde pelo
// painel e o usuário recebe notificação. Usuário e franquia vêm do login.

export interface ChatTicket {
  id: string;
  protocolo: string;
  status: 'ABERTO' | 'EM_ATENDIMENTO' | 'AGUARDANDO_CLIENTE' | 'RESOLVIDO' | 'FECHADO';
  createdAt: string;
}

export interface ChatMensagem {
  id: string;
  ticketId: string;
  authorId: string;
  authorName: string;
  content: string;
  attachmentUrl: string | null;
  createdAt: string;
}

/** Junta mensagens novas às da tela, sem duplicar e em ordem de envio. */
export function mesclarMensagens(atual: ChatMensagem[], novas: ChatMensagem[]): ChatMensagem[] {
  const porId = new Map<string, ChatMensagem>();
  for (const m of [...atual, ...novas]) porId.set(m.id, m);
  return [...porId.values()].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

/** Mensagem do próprio usuário (lado direito) × da equipe (lado esquerdo). */
export function ehMinha(m: Pick<ChatMensagem, 'authorId'>, userId: string | undefined): boolean {
  return !!userId && m.authorId === userId;
}

export const STATUS_CHAT_LABEL: Record<ChatTicket['status'], string> = {
  ABERTO: 'Aguardando atendimento',
  EM_ATENDIMENTO: 'Em atendimento',
  AGUARDANDO_CLIENTE: 'Aguardando sua resposta',
  RESOLVIDO: 'Resolvido',
  FECHADO: 'Encerrado',
};

export function createSupportChatService(base: ActorBase) {
  return {
    async obter(): Promise<{ ticket: ChatTicket | null; messages: ChatMensagem[] }> {
      const { data } = await api.get(Endpoints.SUPPORT_CHAT(base));
      return data.data ?? { ticket: null, messages: [] };
    },

    async enviar(content: string): Promise<{ ticket: ChatTicket; message: ChatMensagem }> {
      const { data } = await api.post(Endpoints.SUPPORT_CHAT_MESSAGES(base), { content });
      return data.data;
    },
  };
}
