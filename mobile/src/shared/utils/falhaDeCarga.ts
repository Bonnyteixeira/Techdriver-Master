// T-02 — erro de carga ≠ lista vazia. Antes várias telas engoliam a falha da
// API e mostravam "Nenhum item" (o motorista via extrato vazio com a rede
// fora). Lógica pura: a mensagem certa para cada falha, e a mensagem que o
// servidor mandou quando ele recusou a ação (400/409).

export function mensagemDeFalhaDeCarga(err: unknown, oQue: string): string {
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status == null) return `Sem conexão. Não foi possível carregar ${oQue} — puxe para atualizar ou tente de novo.`;
  if (status === 401 || status === 403) return `Sua sessão não tem acesso a ${oQue}. Entre de novo.`;
  return `Não foi possível carregar ${oQue} agora. Tente de novo em instantes.`;
}

export function mensagemDoServidor(err: unknown, padrao: string): string {
  const msg = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (typeof msg === 'string' && msg.trim()) return msg;
  if (Array.isArray(msg) && typeof msg[0] === 'string') return msg[0];
  return padrao;
}
