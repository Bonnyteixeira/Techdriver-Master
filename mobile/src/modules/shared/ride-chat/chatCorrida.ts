import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// F5-05 / TELA-25 — chat da corrida nos dois sentidos (GET/POST
// /corridas/:id/chat, WS `ride.chat`). Antes só existia a Mensagem Rápida do
// motorista (textos fixos, sem resposta do passageiro).

export type PapelChat = 'PASSAGEIRO' | 'MOTORISTA';

export interface MensagemChat {
  id: string;
  corridaId: string;
  autorPapel: PapelChat;
  texto: string;
  createdAt: string;
}

export const CHAT_TEXTO_MAX = 500;

export const chatCorridaService = {
  async listar(corridaId: string): Promise<MensagemChat[]> {
    const { data } = await api.get(Endpoints.CORRIDA_CHAT(corridaId));
    return data.data ?? [];
  },
  async enviar(corridaId: string, texto: string): Promise<MensagemChat> {
    const { data } = await api.post(Endpoints.CORRIDA_CHAT(corridaId), { texto });
    return data.data;
  },
};

// A mesma mensagem pode chegar pela resposta do POST e pelo WS: sem duplicar,
// sempre em ordem cronológica.
export function mesclarMensagens(atuais: MensagemChat[], novas: MensagemChat[]): MensagemChat[] {
  const porId = new Map(atuais.map((m) => [m.id, m]));
  for (const m of novas) porId.set(m.id, m);
  return [...porId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export function podeEnviar(texto: string): boolean {
  const t = texto.trim();
  return t.length > 0 && t.length <= CHAT_TEXTO_MAX;
}
