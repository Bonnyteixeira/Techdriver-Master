import api from "./api";

/** Grupos de evento — espelho de backend/src/motoristas/atividades.catalogo.ts. */
export type GrupoAtividade = "CADASTRO" | "DOCUMENTOS" | "STATUS" | "DADOS" | "CATEGORIAS" | "FINANCEIRO" | "ACESSOS" | "OUTROS";

export interface AtividadeMotorista {
  id: string;
  data: string;
  motoristaId: string;
  motoristaNome: string | null;
  motoristaFoto: string | null;
  tenantId: string | null;
  cidade: string | null;
  tipo: string;
  rotulo: string;
  grupo: GrupoAtividade;
  descricao: string;
  motivo: string | null;
  ator: { tipo: "PAINEL" | "MOTORISTA" | "SISTEMA"; nome: string | null; papel: string | null };
}

export interface PaginaAtividades {
  data: AtividadeMotorista[];
  meta: { total: number; page: number; limit: number; totalPages: number; de: string; ate: string };
  resumo: { porGrupo: Record<GrupoAtividade, number>; totalPadrao: number };
}

export interface FiltroAtividades {
  tenantId?: string;
  grupo?: GrupoAtividade;
  busca?: string;
  /** ISO — ausente = 7 dias atrás (padrão do servidor). */
  de?: string;
  /** ISO — ausente = agora. */
  ate?: string;
  page: number;
  limit: number;
}

export const atividadesMotoristasService = {
  async listar(f: FiltroAtividades): Promise<PaginaAtividades> {
    const { data } = await api.get("/motoristas/atividades", {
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
  },
};
