// Classifica a recusa do servidor ao "ficar online" (POST /motoristas/:id/status).
//  • DIA-02 — 403 com code DIARIA_PENDENTE: modalidade por diária sem a
//    diária de hoje paga → CTA "Pagar diária via Pix" (a conta segue ativa,
//    não é caso da tela de situação da conta);
//  • P0-16 — qualquer outro 403: a conta deixou de ser ATIVA → situação da conta;
//  • o resto: falha comum (rede/servidor) → volta o toggle e avisa.
export type ErroFicarOnline =
  | { tipo: 'DIARIA_PENDENTE'; mensagem: string }
  | { tipo: 'CONTA_INATIVA' }
  | { tipo: 'FALHA'; mensagem: string };

export function classificarErroFicarOnline(err: unknown): ErroFicarOnline {
  const resp = (err as { response?: { status?: number; data?: { code?: string; message?: string } } })?.response;
  if (resp?.status === 403 && resp.data?.code === 'DIARIA_PENDENTE') {
    return { tipo: 'DIARIA_PENDENTE', mensagem: resp.data.message ?? 'Pague a diária de hoje para ficar online.' };
  }
  if (resp?.status === 403) return { tipo: 'CONTA_INATIVA' };
  return { tipo: 'FALHA', mensagem: resp?.data?.message ?? 'Verifique sua conexão e tente novamente.' };
}
