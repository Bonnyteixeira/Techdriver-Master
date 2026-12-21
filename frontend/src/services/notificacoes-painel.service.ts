import api from "./api";

// Notificações do usuário logado no painel (sino do cabeçalho) — mesma tabela
// e rotas que o app usa (backend/src/notifications), sempre do próprio usuário.

export interface NotificacaoPainel {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
  referenceId: string | null;
  referenceType: string | null;
}

export interface PaginaNotificacoes {
  data: NotificacaoPainel[];
  naoLidas: number;
}

export const notificacoesPainelService = {
  async listar(limit = 20): Promise<PaginaNotificacoes> {
    const { data } = await api.get("/notifications", { params: { page: 1, limit } });
    return { data: (data?.data ?? []) as NotificacaoPainel[], naoLidas: Number(data?.meta?.unread ?? 0) };
  },
  async marcarLida(id: string): Promise<void> {
    await api.post(`/notifications/${id}/read`);
  },
  async marcarTodasLidas(): Promise<void> {
    await api.post("/notifications/read-all");
  },
  async excluir(id: string): Promise<void> {
    await api.delete(`/notifications/${id}`);
  },
  /** Exclui só as já lidas (o backend nunca apaga uma não lida por aqui). */
  async excluirLidas(): Promise<number> {
    const { data } = await api.delete("/notifications/read");
    return Number(data?.data?.count ?? 0);
  },
};

/** Para onde a notificação leva ao ser clicada (null = só marca como lida). */
export function rotaDaNotificacao(n: Pick<NotificacaoPainel, "referenceType" | "referenceId">): string | null {
  if (n.referenceType === "MOTORISTA_CADASTRO" && n.referenceId) return `/motoristas/aprovacoes/${n.referenceId}`;
  return null;
}
