// COMP-F4-03 — antes a oferta só era descoberta por polling a cada 5 s. O
// servidor agora avisa cada motorista convocado por WS (`ride.offer` na sala
// pessoal `user:<id>`, com o id da corrida); o app busca a oferta no endpoint
// de sempre (fonte de verdade da janela/posse). O polling fica como rede de
// segurança, mais espaçado.

export const POLL_FALLBACK_MS = 15_000;

interface SocketLike {
  on(evento: string, cb: (payload: unknown) => void): unknown;
  off(evento: string, cb: (payload: unknown) => void): unknown;
}

export function assinarOfertasEmTempoReal(socket: SocketLike, aoReceber: (corridaId: string) => void): () => void {
  const handler = (payload: unknown) => {
    const id = (payload as { corridaId?: unknown })?.corridaId;
    if (typeof id === 'string' && id) aoReceber(id);
  };
  socket.on('ride.offer', handler);
  return () => { socket.off('ride.offer', handler); };
}
