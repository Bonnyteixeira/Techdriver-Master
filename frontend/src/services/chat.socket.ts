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
    const token = localStorage.getItem(TOKEN_KEY);
    chatSocket = io(`${SOCKET_URL}/chat`, {
      auth: { token },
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
