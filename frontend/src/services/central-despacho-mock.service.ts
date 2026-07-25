// Módulo Central de Despacho: métodos/raio/exceções/regras por categoria/modelos
// operacionais de distribuição de corridas — real (backend/src/dispatch), tudo
// configurável 100% por formulário. Chaveado por tenantId no backend: Matriz
// (tenantId undefined → escopo global) e cada franquia têm configurações
// independentes ("REDE" era o sentinela local usado pelo protótipo antigo; hoje é
// só um marcador de exibição, a independência real é garantida pelo backend).
import api from "./api";

export const chaveTenant = (tenantId?: string) => tenantId || "REDE";

/* ─── Métodos de Distribuição ─────────────────────────────────────────────── */

export type MetodoDistribuicao = "OFERTA_ABERTA" | "PROXIMIDADE" | "FILA_ROTATIVA" | "FAVORITO" | "ESPECIFICO" | "INTELIGENTE";

export const METODOS: { value: MetodoDistribuicao; label: string; descricao: string; futuro?: boolean }[] = [
  { value: "OFERTA_ABERTA", label: "Oferta Aberta (Quem Aceita Primeiro)", descricao: "Envia a corrida para múltiplos motoristas; o primeiro que aceitar recebe a corrida e os demais recebem cancelamento automático." },
  { value: "PROXIMIDADE", label: "Proximidade", descricao: "Envia para o motorista mais próximo; caso não aceite, envia para o próximo." },
  { value: "FILA_ROTATIVA", label: "Fila Rotativa", descricao: "Distribuição equilibrada entre motoristas conforme um critério de rodízio." },
  { value: "FAVORITO", label: "Motorista Favorito", descricao: "O passageiro possui motorista preferencial e a corrida é oferecida a ele primeiro." },
  { value: "ESPECIFICO", label: "Motorista Específico", descricao: "A corrida é enviada manualmente para um motorista escolhido." },
  { value: "INTELIGENTE", label: "Distribuição Inteligente", descricao: "Combinação de sinais operacionais para escolher automaticamente o melhor motorista.", futuro: true },
];

export type CriterioFilaRotativa = "MAIS_TEMPO_SEM_CORRIDA" | "MENOS_CORRIDAS_DIA" | "ORDEM_ENTRADA" | "ALEATORIO";
export const CRITERIOS_FILA_ROTATIVA: { value: CriterioFilaRotativa; label: string }[] = [
  { value: "MAIS_TEMPO_SEM_CORRIDA", label: "Mais Tempo Sem Corrida" },
  { value: "MENOS_CORRIDAS_DIA", label: "Menos Corridas no Dia" },
  { value: "ORDEM_ENTRADA", label: "Ordem de Entrada" },
  { value: "ALEATORIO", label: "Aleatório" },
];

/** Escopo de aplicação de uma regra de despacho — todas as categorias da
 *  cidade/franquia (inclusive futuras) ou apenas uma seleção específica. */
export type TipoAplicacaoCategorias = "TODAS" | "ESPECIFICAS";

export interface AplicabilidadeCategorias {
  tipo: TipoAplicacaoCategorias;
  categoriaIds: string[];
}

export const aplicabilidadeVazia = (): AplicabilidadeCategorias => ({ tipo: "TODAS", categoriaIds: [] });

export interface ConfigOfertaAberta {
  ativo: boolean;
  categoriasAplicaveis: AplicabilidadeCategorias;
  maxMotoristas: number;
  tempoAceiteSeg: number;
  expandirAutomaticamente: boolean;
  intervaloExpansaoSeg: number;
  raioMaximoKm: number;
}

export interface ConfigProximidade {
  categoriasAplicaveis: AplicabilidadeCategorias;
  raioInicialKm: number;
  tempoAceiteSeg: number;
  expandirAutomaticamente: boolean;
  incrementoRaioKm: number;
  raioMaximoKm: number;
}

export interface ConfigFilaRotativa {
  categoriasAplicaveis: AplicabilidadeCategorias;
  criterio: CriterioFilaRotativa;
}

export interface ConfigFavorito {
  ativo: boolean;
  categoriasAplicaveis: AplicabilidadeCategorias;
  tempoPrioridadeSeg: number;
  aposTempoEsgotado: Extract<MetodoDistribuicao, "OFERTA_ABERTA" | "PROXIMIDADE" | "FILA_ROTATIVA">;
}

export interface ConfigEspecifico {
  categoriasAplicaveis: AplicabilidadeCategorias;
  permiteCentralAtendimento: boolean;
  permiteFranquia: boolean;
  permiteMatriz: boolean;
}

export interface ConfigInteligente {
  categoriasAplicaveis: AplicabilidadeCategorias;
}

export interface MetodosConfig {
  metodoAtivo: MetodoDistribuicao;
  ofertaAberta: ConfigOfertaAberta;
  proximidade: ConfigProximidade;
  filaRotativa: ConfigFilaRotativa;
  favorito: ConfigFavorito;
  especifico: ConfigEspecifico;
  inteligente: ConfigInteligente;
}

const tenantParams = (tenantId?: string) => (tenantId ? { params: { tenantId } } : {});

export const metodosService = {
  async get(tenantId?: string): Promise<MetodosConfig> {
    const { data } = await api.get("/dispatch/metodos", tenantParams(tenantId));
    return data.data;
  },
  async update(tenantId: string | undefined, payload: Partial<MetodosConfig>): Promise<MetodosConfig> {
    const { data } = await api.patch("/dispatch/metodos", payload, tenantParams(tenantId));
    return data.data;
  },
};

/* ─── Regras por Categoria ────────────────────────────────────────────────── */

export interface RegraCategoria {
  categoriaId: string;
  categoriaNome: string;
  metodo: MetodoDistribuicao;
  tempoAceiteSeg: number;
  raioInicialKm: number;
  raioMaximoKm: number;
  expansaoAutomatica: boolean;
  ativo: boolean;
}

export const regrasCategoriaService = {
  // O backend resolve as categorias do escopo sozinho (mesma listagem real do
  // módulo Categorias de Serviço) — não precisa mais receber a lista via parâmetro.
  async list(tenantId?: string): Promise<RegraCategoria[]> {
    const { data } = await api.get("/dispatch/categorias/regras", tenantParams(tenantId));
    return data.data;
  },
  async upsert(tenantId: string | undefined, regra: RegraCategoria): Promise<RegraCategoria> {
    const { data } = await api.patch("/dispatch/categorias/regras", regra, tenantParams(tenantId));
    return data.data;
  },
};

/* ─── Raio de Atendimento ─────────────────────────────────────────────────── */

export interface ConfigRaio {
  raioInicialKm: number;
  raioMaximoKm: number;
  incrementoKm: number;
  tempoEntreExpansoesSeg: number;
  expandirAteEncontrar: boolean;
  pararAoAtingirMaximo: boolean;
  ignorarIndisponiveis: boolean;
}

export const configRaioService = {
  async get(tenantId?: string): Promise<ConfigRaio> {
    const { data } = await api.get("/dispatch/raio", tenantParams(tenantId));
    return data.data;
  },
  async update(tenantId: string | undefined, payload: Partial<ConfigRaio>): Promise<ConfigRaio> {
    const { data } = await api.patch("/dispatch/raio", payload, tenantParams(tenantId));
    return data.data;
  },
};

/* ─── Exceções Operacionais ───────────────────────────────────────────────── */

export interface ConfigExcecoes {
  exigeOnline: boolean;
  exigeAprovado: boolean;
  exigeVeiculoAprovado: boolean;
  exigeDocumentacaoValida: boolean;
  exigeCnhValida: boolean;
  semBloqueiosAdministrativos: boolean;
  semSuspensaoOperacional: boolean;
  permiteMultiplasCorridasSimultaneas: boolean;
  permiteCorridaDurantePausa: boolean;
  permiteCorridaSemFotoAprovada: boolean;
}

export const configExcecoesService = {
  async get(tenantId?: string): Promise<ConfigExcecoes> {
    const { data } = await api.get("/dispatch/excecoes", tenantParams(tenantId));
    return data.data;
  },
  async update(tenantId: string | undefined, payload: Partial<ConfigExcecoes>): Promise<ConfigExcecoes> {
    const { data } = await api.patch("/dispatch/excecoes", payload, tenantParams(tenantId));
    return data.data;
  },
};

/* ─── Configurações Gerais ────────────────────────────────────────────────── */

export interface ConfiguracoesGerais {
  tempoPadraoAceiteSeg: number;
  raioInicialPadraoKm: number;
  raioMaximoPadraoKm: number;
  expansaoAutomatica: boolean;
  tempoEntreExpansoesSeg: number;
  cancelarAutomaticamenteExpiradas: boolean;
  reencaminharRecusadas: boolean;
  expandirBuscaAutomaticamente: boolean;
  registrarHistoricoDistribuicao: boolean;
}

export const configuracoesGeraisService = {
  async get(tenantId?: string): Promise<ConfiguracoesGerais> {
    const { data } = await api.get("/dispatch/gerais", tenantParams(tenantId));
    return data.data;
  },
  async update(tenantId: string | undefined, payload: Partial<ConfiguracoesGerais>): Promise<ConfiguracoesGerais> {
    const { data } = await api.patch("/dispatch/gerais", payload, tenantParams(tenantId));
    return data.data;
  },
};

/* ─── Modelos Operacionais ────────────────────────────────────────────────── */

export interface ModeloOperacional {
  id: string;
  tenantId: string | null;
  nome: string;
  descricao: string;
  metodoPrincipal: MetodoDistribuicao;
  configuracoes: MetodosConfig;
  criadoEm: string;
  padrao?: boolean;
}

export const modelosOperacionaisService = {
  async list(tenantId?: string): Promise<ModeloOperacional[]> {
    const { data } = await api.get("/dispatch/modelos", tenantParams(tenantId));
    return data.data;
  },
  async create(tenantId: string | undefined, payload: Omit<ModeloOperacional, "id" | "tenantId" | "criadoEm">): Promise<ModeloOperacional> {
    const { data } = await api.post("/dispatch/modelos", payload, tenantParams(tenantId));
    return data.data;
  },
  async remove(tenantId: string | undefined, id: string): Promise<void> {
    await api.delete(`/dispatch/modelos/${id}`);
  },
  async aplicar(tenantId: string | undefined, id: string): Promise<MetodosConfig | null> {
    const { data } = await api.post(`/dispatch/modelos/${id}/aplicar`, {}, tenantParams(tenantId));
    return data.data;
  },
};
