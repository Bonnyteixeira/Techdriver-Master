import { io, Socket } from "socket.io-client";
import { TOKEN_KEY } from "./api";

const SOCKET_URL =
  import.meta.env.VITE_WS_URL ||
  (import.meta.env.VITE_API_BASE_URL?.replace("/api/v1", "") ?? "http://localhost:3001");

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    const token = localStorage.getItem(TOKEN_KEY);
    socket = io(`${SOCKET_URL}/events`, {
      auth: { token },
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

/** Reconecta com novo token (chamar após login) */
export function reconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  return connectSocket();
}
