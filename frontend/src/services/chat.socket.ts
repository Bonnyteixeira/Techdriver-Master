import { io, Socket } from 'socket.io-client';
import { TOKEN_KEY } from './api';

// Fallback vazio (mesma origem) — não "http://localhost:3001". Com string vazia,
// io(`${SOCKET_URL}/chat`) resolve para o host atual via proxy (Vite em dev, nginx em produção).
const SOCKET_URL =
  import.meta.env.VITE_WS_URL ||
  (import.meta.env.VITE_API_BASE_URL?.replace('/api/v1', '') ?? '');

let chatSocket: Socket | null = null;

export function getChatSocket(): Socket {
  if (!chatSocket) {
    // Auditoria Central de Comunicação (2026-09) — achado MÉDIO: `auth` era um
    // objeto estático, lido do localStorage só nesta primeira criação do
    // socket. O access token expira em 15min (ver CLAUDE.md); se a conexão
    // cair depois disso (queda de rede, restart do servidor) e o Socket.IO
    // tentar reconectar sozinho, ele reenvia o MESMO token — já expirado —
    // pra sempre, e `MessagingGateway.verifyToken()` desconecta em todo
    // handshake. `reconnectChatSocket()` existia pra isso mas nunca era
    // chamado de lugar nenhum. `auth` como função é reavaliada a cada
    // tentativa de conexão — sempre pega o token mais recente do
    // localStorage (já atualizado pelo interceptor de refresh de api.ts).
    chatSocket = io(`${SOCKET_URL}/chat`, {
      auth: (cb) => cb({ token: localStorage.getItem(TOKEN_KEY) }),
      transports: ['websocket', 'polling'],
      autoConnect: false,
    });
  }
  return chatSocket;
}

export function connectChatSocket(): Socket {
  const s = getChatSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectChatSocket(): void {
  if (chatSocket?.connected) chatSocket.disconnect();
}

export function reconnectChatSocket(): Socket {
  if (chatSocket) {
    chatSocket.disconnect();
    chatSocket = null;
  }
  return connectChatSocket();
}
