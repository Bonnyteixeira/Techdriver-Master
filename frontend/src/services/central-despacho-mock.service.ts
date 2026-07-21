// Módulo Central de Despacho: todas as regras de distribuição de corridas
// (método, categoria, raio, exceções, modelos prontos) configuráveis 100% por
// formulário. Não existe motor de despacho configurável no backend hoje — mesmo
// padrão local/localStorage já usado em Controladoria/Jurídico/Central de
// Notificações, mas chaveado por tenantId: Matriz e cada franquia têm
// configurações independentes ("REDE" é o sentinela usado pela Matriz para o
// padrão global aplicado quando nenhuma franquia específica está selecionada).

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function readMap<T>(key: string): Record<string, T> {
  const raw = localStorage.getItem(key);
  if (!raw) return {};
  try { return JSON.parse(raw) as Record<string, T>; } catch { return {}; }
}

function writeMap<T>(key: string, map: Record<string, T>): void {
  localStorage.setItem(key, JSON.stringify(map));
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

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

const DEFAULT_METODOS: MetodosConfig = {
  metodoAtivo: "OFERTA_ABERTA",
  ofertaAberta: { ativo: true, categoriasAplicaveis: aplicabilidadeVazia(), maxMotoristas: 10, tempoAceiteSeg: 15, expandirAutomaticamente: true, intervaloExpansaoSeg: 10, raioMaximoKm: 10 },
  proximidade: { categoriasAplicaveis: aplicabilidadeVazia(), raioInicialKm: 2, tempoAceiteSeg: 15, expandirAutomaticamente: true, incrementoRaioKm: 1, raioMaximoKm: 8 },
  filaRotativa: { categoriasAplicaveis: aplicabilidadeVazia(), criterio: "MAIS_TEMPO_SEM_CORRIDA" },
  favorito: { ativo: false, categoriasAplicaveis: aplicabilidadeVazia(), tempoPrioridadeSeg: 30, aposTempoEsgotado: "OFERTA_ABERTA" },
  especifico: { categoriasAplicaveis: aplicabilidadeVazia(), permiteCentralAtendimento: true, permiteFranquia: true, permiteMatriz: true },
  inteligente: { categoriasAplicaveis: aplicabilidadeVazia() },
};

const KEY_METODOS = "techdriver-central-despacho-metodos";

/** Mescla com os defaults em todos os níveis — protege contra configs salvas
 *  antes da introdução de "Categorias Aplicáveis" (ou de qualquer campo novo). */
function mesclarComPadrao(salvo: Partial<MetodosConfig> | undefined): MetodosConfig {
  if (!salvo) return DEFAULT_METODOS;
  return {
    metodoAtivo: salvo.metodoAtivo ?? DEFAULT_METODOS.metodoAtivo,
    ofertaAberta: { ...DEFAULT_METODOS.ofertaAberta, ...salvo.ofertaAberta, categoriasAplicaveis: salvo.ofertaAberta?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    proximidade: { ...DEFAULT_METODOS.proximidade, ...salvo.proximidade, categoriasAplicaveis: salvo.proximidade?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    filaRotativa: { ...DEFAULT_METODOS.filaRotativa, ...salvo.filaRotativa, categoriasAplicaveis: salvo.filaRotativa?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    favorito: { ...DEFAULT_METODOS.favorito, ...salvo.favorito, categoriasAplicaveis: salvo.favorito?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    especifico: { ...DEFAULT_METODOS.especifico, ...salvo.especifico, categoriasAplicaveis: salvo.especifico?.categoriasAplicaveis ?? aplicabilidadeVazia() },
    inteligente: { ...DEFAULT_METODOS.inteligente, ...salvo.inteligente, categoriasAplicaveis: salvo.inteligente?.categoriasAplicaveis ?? aplicabilidadeVazia() },
  };
}

export const metodosService = {
  async get(tenantId?: string): Promise<MetodosConfig> {
    await delay();
    const mapa = readMap<MetodosConfig>(KEY_METODOS);
    return mesclarComPadrao(mapa[chaveTenant(tenantId)]);
  },
  async update(tenantId: string | undefined, payload: Partial<MetodosConfig>): Promise<MetodosConfig> {
    await delay();
    const mapa = readMap<MetodosConfig>(KEY_METODOS);
    const atual = mesclarComPadrao(mapa[chaveTenant(tenantId)]);
    const novo = { ...atual, ...payload };
    mapa[chaveTenant(tenantId)] = novo;
    writeMap(KEY_METODOS, mapa);
    return novo;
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

const KEY_REGRAS_CATEGORIA = "techdriver-central-despacho-regras-categoria";

export const regrasCategoriaService = {
  async list(tenantId: string | undefined, categorias: { id: string; name: string }[]): Promise<RegraCategoria[]> {
    await delay();
    const mapa = readMap<RegraCategoria[]>(KEY_REGRAS_CATEGORIA);
    const salvas = mapa[chaveTenant(tenantId)] ?? [];
    return categorias.map((c) => salvas.find((r) => r.categoriaId === c.id) ?? {
      categoriaId: c.id, categoriaNome: c.name, metodo: "OFERTA_ABERTA", tempoAceiteSeg: 15, raioInicialKm: 3, raioMaximoKm: 10, expansaoAutomatica: true, ativo: true,
    });
  },
  async upsert(tenantId: string | undefined, regra: RegraCategoria): Promise<RegraCategoria> {
    await delay();
    const mapa = readMap<RegraCategoria[]>(KEY_REGRAS_CATEGORIA);
    const chave = chaveTenant(tenantId);
    const lista = mapa[chave] ?? [];
    const idx = lista.findIndex((r) => r.categoriaId === regra.categoriaId);
    if (idx === -1) lista.push(regra); else lista[idx] = regra;
    mapa[chave] = lista;
    writeMap(KEY_REGRAS_CATEGORIA, mapa);
    return regra;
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

const DEFAULT_RAIO: ConfigRaio = {
  raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1, tempoEntreExpansoesSeg: 10,
  expandirAteEncontrar: true, pararAoAtingirMaximo: true, ignorarIndisponiveis: true,
};

const KEY_RAIO = "techdriver-central-despacho-raio";

export const configRaioService = {
  async get(tenantId?: string): Promise<ConfigRaio> {
    await delay();
    const mapa = readMap<ConfigRaio>(KEY_RAIO);
    return mapa[chaveTenant(tenantId)] ?? DEFAULT_RAIO;
  },
  async update(tenantId: string | undefined, payload: Partial<ConfigRaio>): Promise<ConfigRaio> {
    await delay();
    const mapa = readMap<ConfigRaio>(KEY_RAIO);
    const novo = { ...(mapa[chaveTenant(tenantId)] ?? DEFAULT_RAIO), ...payload };
    mapa[chaveTenant(tenantId)] = novo;
    writeMap(KEY_RAIO, mapa);
    return novo;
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

const DEFAULT_EXCECOES: ConfigExcecoes = {
  exigeOnline: true, exigeAprovado: true, exigeVeiculoAprovado: true, exigeDocumentacaoValida: true, exigeCnhValida: true,
  semBloqueiosAdministrativos: true, semSuspensaoOperacional: true,
  permiteMultiplasCorridasSimultaneas: false, permiteCorridaDurantePausa: false, permiteCorridaSemFotoAprovada: false,
};

const KEY_EXCECOES = "techdriver-central-despacho-excecoes";

export const configExcecoesService = {
  async get(tenantId?: string): Promise<ConfigExcecoes> {
    await delay();
    const mapa = readMap<ConfigExcecoes>(KEY_EXCECOES);
    return mapa[chaveTenant(tenantId)] ?? DEFAULT_EXCECOES;
  },
  async update(tenantId: string | undefined, payload: Partial<ConfigExcecoes>): Promise<ConfigExcecoes> {
    await delay();
    const mapa = readMap<ConfigExcecoes>(KEY_EXCECOES);
    const novo = { ...(mapa[chaveTenant(tenantId)] ?? DEFAULT_EXCECOES), ...payload };
    mapa[chaveTenant(tenantId)] = novo;
    writeMap(KEY_EXCECOES, mapa);
    return novo;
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

const DEFAULT_GERAIS: ConfiguracoesGerais = {
  tempoPadraoAceiteSeg: 15, raioInicialPadraoKm: 3, raioMaximoPadraoKm: 10, expansaoAutomatica: true, tempoEntreExpansoesSeg: 10,
  cancelarAutomaticamenteExpiradas: true, reencaminharRecusadas: true, expandirBuscaAutomaticamente: true, registrarHistoricoDistribuicao: true,
};

const KEY_GERAIS = "techdriver-central-despacho-gerais";

export const configuracoesGeraisService = {
  async get(tenantId?: string): Promise<ConfiguracoesGerais> {
    await delay();
    const mapa = readMap<ConfiguracoesGerais>(KEY_GERAIS);
    return mapa[chaveTenant(tenantId)] ?? DEFAULT_GERAIS;
  },
  async update(tenantId: string | undefined, payload: Partial<ConfiguracoesGerais>): Promise<ConfiguracoesGerais> {
    await delay();
    const mapa = readMap<ConfiguracoesGerais>(KEY_GERAIS);
    const novo = { ...(mapa[chaveTenant(tenantId)] ?? DEFAULT_GERAIS), ...payload };
    mapa[chaveTenant(tenantId)] = novo;
    writeMap(KEY_GERAIS, mapa);
    return novo;
  },
};

/* ─── Modelos Operacionais ────────────────────────────────────────────────── */

export interface ModeloOperacional {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string;
  metodoPrincipal: MetodoDistribuicao;
  configuracoes: MetodosConfig;
  criadoEm: string;
  padrao?: boolean;
}

const KEY_MODELOS = "techdriver-central-despacho-modelos";

function modelosPadrao(tenantId: string): ModeloOperacional[] {
  const agora = new Date().toISOString();
  const base = (nome: string, descricao: string, metodoPrincipal: MetodoDistribuicao, overrides: Partial<MetodosConfig> = {}): ModeloOperacional => ({
    id: genId("modop"), tenantId, nome, descricao, metodoPrincipal, criadoEm: agora, padrao: true,
    configuracoes: { ...DEFAULT_METODOS, metodoAtivo: metodoPrincipal, ...overrides },
  });
  return [
    base("Modelo Uber", "Oferta aberta rápida com expansão automática de raio.", "OFERTA_ABERTA", { ofertaAberta: { ...DEFAULT_METODOS.ofertaAberta, tempoAceiteSeg: 12, maxMotoristas: 15 } }),
    base("Modelo Oferta Aberta", "Configuração padrão de oferta aberta da plataforma.", "OFERTA_ABERTA"),
    base("Modelo Cooperativa", "Fila rotativa por ordem de entrada, distribuição igualitária.", "FILA_ROTATIVA", { filaRotativa: { ...DEFAULT_METODOS.filaRotativa, criterio: "ORDEM_ENTRADA" } }),
    base("Modelo Premium", "Proximidade com raio inicial reduzido para resposta mais ágil.", "PROXIMIDADE", { proximidade: { ...DEFAULT_METODOS.proximidade, raioInicialKm: 1, tempoAceiteSeg: 10 } }),
    base("Modelo Executivo", "Motorista favorito com fallback para proximidade.", "FAVORITO", { favorito: { ...DEFAULT_METODOS.favorito, ativo: true, tempoPrioridadeSeg: 45, aposTempoEsgotado: "PROXIMIDADE" } }),
  ];
}

export const modelosOperacionaisService = {
  async list(tenantId?: string): Promise<ModeloOperacional[]> {
    await delay();
    const chave = chaveTenant(tenantId);
    const mapa = readMap<ModeloOperacional[]>(KEY_MODELOS);
    if (!mapa[chave]) {
      mapa[chave] = modelosPadrao(chave);
      writeMap(KEY_MODELOS, mapa);
    }
    return mapa[chave];
  },
  async create(tenantId: string | undefined, payload: Omit<ModeloOperacional, "id" | "tenantId" | "criadoEm">): Promise<ModeloOperacional> {
    await delay();
    const chave = chaveTenant(tenantId);
    const mapa = readMap<ModeloOperacional[]>(KEY_MODELOS);
    const lista = mapa[chave] ?? modelosPadrao(chave);
    const novo: ModeloOperacional = { ...payload, id: genId("modop"), tenantId: chave, criadoEm: new Date().toISOString() };
    lista.push(novo);
    mapa[chave] = lista;
    writeMap(KEY_MODELOS, mapa);
    return novo;
  },
  async remove(tenantId: string | undefined, id: string): Promise<void> {
    await delay();
    const chave = chaveTenant(tenantId);
    const mapa = readMap<ModeloOperacional[]>(KEY_MODELOS);
    mapa[chave] = (mapa[chave] ?? []).filter((m) => m.id !== id);
    writeMap(KEY_MODELOS, mapa);
  },
  async aplicar(tenantId: string | undefined, id: string): Promise<MetodosConfig | null> {
    await delay();
    const chave = chaveTenant(tenantId);
    const mapa = readMap<ModeloOperacional[]>(KEY_MODELOS);
    const modelo = (mapa[chave] ?? []).find((m) => m.id === id);
    if (!modelo) return null;
    return metodosService.update(tenantId, modelo.configuracoes);
  },
};
