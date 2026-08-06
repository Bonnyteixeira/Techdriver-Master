import { io, Socket } from 'socket.io-client';
import { Env } from '@core/config/env';
import { secureStorage } from '@core/storage/secureStore';

// Card 02 — Corrida Aceita. Primeiro consumidor real de WebSocket no app
// (EventsGateway já existia no backend, `/events`, mas nenhum serviço nem
// cliente usava). `Env.API_URL` é uma URL REST (termina em /api/v1, às
// vezes atrás do proxy do Metro em dev, ver env.ts) — origem e o prefixo do
// proxy precisam ser separados do sufixo /api/v1 pra montar a conexão de
// socket corretamente (namespace vai na origem, prefixo vira `path`).
function resolveSocketTarget(): { url: string; path: string } {
  const apiUrl = new URL(Env.API_URL);
  const prefix = apiUrl.pathname.replace(/\/api\/v1\/?$/, '');
  return {
    url: `${apiUrl.origin}/events`,
    path: `${prefix}/socket.io`,
  };
}

let socket: Socket | null = null;

// Conecta uma única vez (lazy) e reaproveita a mesma conexão entre todos os
// hooks que precisarem dela — mesmo padrão de instância única já usado pra
// `api` (axios) em core/api/axios.ts.
export function getSocket(): Socket {
  if (socket) return socket;

  const { url, path } = resolveSocketTarget();
  socket = io(url, {
    path,
    transports: ['websocket', 'polling'],
    autoConnect: false,
    auth: async (cb) => cb({ token: await secureStorage.getToken() }),
  });
  return socket;
}

export function connectSocket(): void {
  const s = getSocket();
  if (!s.connected) s.connect();
}

export function disconnectSocketIfIdle(): void {
  // Chamado só quando nenhum hook ativo mais precisa da conexão (ver
  // useRideSocket) — nunca desconecta à força enquanto algo depende dela.
  socket?.disconnect();
}
