import api from "./api";

// Histórico de Atividades (Motoristas / Passageiros) — contrato único do motor
// backend/src/common/historico-atividades. Filtros e paginação no servidor.

export interface ItemHistorico<G extends string = string> {
  id: string;
  data: string;
  alvoId: string;
  alvoNome: string | null;
  alvoFoto: string | null;
  /** Cadastro excluído — a tela não cria link para a ficha. */
  alvoExcluido: boolean;
  tenantId: string | null;
  cidade: string | null;
  tipo: string;
  rotulo: string;
  grupo: G;
  descricao: string;
  motivo: string | null;
  ator: { tipo: "PAINEL" | "PROPRIO" | "SISTEMA"; nome: string | null; papel: string | null };
}

export interface PaginaHistorico<G extends string = string> {
  data: ItemHistorico<G>[];
  meta: { total: number; page: number; limit: number; totalPages: number; de: string; ate: string };
  resumo: { porGrupo: Record<G, number>; totalPadrao: number };
}

export interface FiltroHistorico<G extends string = string> {
  tenantId?: string;
  grupo?: G;
  busca?: string;
  /** ISO — ausente = 7 dias atrás (padrão do servidor). */
  de?: string;
  /** ISO — ausente = agora. */
  ate?: string;
  page: number;
  limit: number;
}

export async function listarHistorico<G extends string>(endpoint: string, f: FiltroHistorico<G>): Promise<PaginaHistorico<G>> {
  const { data } = await api.get(endpoint, {
    params: {
      tenantId: f.tenantId || undefined,
      grupo: f.grupo || undefined,
      busca: f.busca?.trim() || undefined,
      de: f.de,
      ate: f.ate,
      page: f.page,
      limit: f.limit,
    },
  });
  const corpo = data?.data && Array.isArray(data.data) ? data : data?.data ?? data;
  return { data: corpo.data ?? [], meta: corpo.meta, resumo: corpo.resumo };
}
