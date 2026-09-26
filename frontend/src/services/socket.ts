import { io, Socket } from "socket.io-client";

// Fallback vazio (mesma origem) — não "http://localhost:3001". Com string vazia,
// io(`${SOCKET_URL}/events`) resolve para o host atual via proxy (Vite em dev, nginx em produção).
const SOCKET_URL =
  import.meta.env.VITE_WS_URL ||
  (import.meta.env.VITE_API_BASE_URL?.replace("/api/v1", "") ?? "");

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    // Sem token no JS: o handshake vai com o cookie HttpOnly da mesma origem
    // (nginx faz proxy de /socket.io) e o gateway o lê de lá.
    socket = io(`${SOCKET_URL}/events`, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      autoConnect: false,
    });
  }
  return socket;
}

export function connectSocket(): Socket {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  if (socket?.connected) socket.disconnect();
}

/** Reconecta (chamar após login — o handshake leva o cookie novo) */
export function reconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  return connectSocket();
}
