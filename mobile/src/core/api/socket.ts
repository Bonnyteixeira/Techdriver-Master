import { io, Socket } from 'socket.io-client';
import { Env } from '@core/config/env';
import { secureStorage } from '@core/storage/secureStore';
import { SalasDaCorrida } from './salasDaCorrida';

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
let salas: SalasDaCorrida | null = null;
const ouvintesReconexao = new Set<() => void>();

// Conecta uma única vez (lazy) e reaproveita a mesma conexão entre todos os
// hooks que precisarem dela — mesmo padrão de instância única já usado pra
// `api` (axios) em core/api/axios.ts.
export function getSocket(): Socket {
  if (socket) return socket;

  const { url, path } = resolveSocketTarget();
  socket = io(url, {
    path,
    transports: ['websocket', 'polling'],
    // Sem isto o cliente NÃO cai para polling quando o WebSocket falha — e
    // em dev o app fala com o backend pelo proxy do Metro (/backend-proxy),
    // que só repassa HTTP comum (sem `upgrade`): nenhum evento em tempo real
    // chegava (chat, posição do motorista). Em produção o WebSocket conecta
    // de primeira e nada muda.
    tryAllTransports: true,
    autoConnect: false,
    auth: async (cb) => cb({ token: await secureStorage.getToken() }),
  });
  const s = socket;
  salas = new SalasDaCorrida((evento, payload) => { if (s.connected) s.emit(evento, payload); });
  // P0-19 — toda (re)conexão volta às salas em uso e avisa as telas para
  // ressincronizar o estado da corrida (eventos perdidos enquanto caído).
  let jaConectou = false;
  s.on('connect', () => {
    salas?.reentrarTodas();
    if (jaConectou) ouvintesReconexao.forEach((cb) => { try { cb(); } catch { /* tela já desmontada */ } });
    jaConectou = true;
  });
  return socket;
}

// P0-19 — entrar/sair da sala `ride:<id>` SEMPRE por aqui (nunca
// `socket.emit('ride.join')` direto): é o que garante a volta à sala depois
// de uma reconexão.
export function entrarNaSalaDaCorrida(rideId: string): () => void {
  getSocket();
  connectSocket();
  salas!.entrar(rideId);
  return () => salas?.sair(rideId);
}

/** Callback chamado a cada RECONEXÃO (não na primeira conexão). */
export function aoReconectar(cb: () => void): () => void {
  ouvintesReconexao.add(cb);
  return () => { ouvintesReconexao.delete(cb); };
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
