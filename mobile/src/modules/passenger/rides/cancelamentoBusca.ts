// F4-01 — cancelar durante a busca: confirmação com motivo e tratamento de
// erro. Antes um toque em "Cancelar" cancelava na hora, sem perguntar, e
// qualquer falha da API era engolida (o passageiro ia para a Home com a
// corrida ainda viva no servidor). Lógica pura, testável no jest-expo.

// Motivos mostrados ao passageiro. O servidor recebe sempre
// PASSAGEIRO_CANCELOU (motivo validado por papel) e o texto escolhido vai
// em `descricao` (trilha de auditoria / relatórios de cancelamento).
export const MOTIVOS_CANCELAMENTO_BUSCA = [
  'Está demorando muito',
  'Mudei de planos',
  'Vou usar outro transporte',
  'Errei o endereço',
  'Outro motivo',
] as const;

export type ErroCancelamento =
  // O estado da corrida mudou no servidor (motorista aceitou ou ela já foi
  // encerrada): a tela segue o polling em vez de mandar o passageiro à Home.
  | { tipo: 'ESTADO_MUDOU'; mensagem: string }
  | { tipo: 'FALHA'; mensagem: string };

export function interpretarErroCancelamento(err: unknown): ErroCancelamento {
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status === 409 || status === 400) {
    return {
      tipo: 'ESTADO_MUDOU',
      mensagem: 'A corrida mudou de situação enquanto você cancelava (um motorista pode ter aceitado). Confira o status atualizado.',
    };
  }
  if (status == null) {
    return { tipo: 'FALHA', mensagem: 'Sem conexão com o servidor. A corrida NÃO foi cancelada — tente de novo.' };
  }
  return { tipo: 'FALHA', mensagem: 'Não foi possível cancelar agora. A corrida NÃO foi cancelada — tente de novo.' };
}
