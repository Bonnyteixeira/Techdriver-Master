// Dados auxiliares do módulo Veículos sem suporte no backend ainda
// (documentos obrigatórios, fila de aprovação, categorias permitidas
// múltiplas por veículo, disciplina, histórico de atividades, configurações
// e campos complementares de cadastro). Mesmo padrão local/localStorage já
// usado em Motoristas, Passageiros e Cercas Geográficas.

export interface TipoDocumentoVeiculo {
  id: string;
  nome: string;
  descricao: string;
  obrigatorio: boolean;
  controlarValidade: boolean;
  permitirPdf: boolean;
  permitirImagem: boolean;
  exigirAprovacao: boolean;
  ativo: boolean;
}

export type StatusDocumentoVeiculo = "PENDENTE" | "APROVADO" | "REPROVADO";

export interface DocumentoVeiculoEnviado {
  id: string;
  veiculoId: string;
  veiculoPlaca: string;
  tipoDocumentoId: string;
  tipoDocumentoNome: string;
  arquivoUrl: string;
  dataEnvio: string;
  status: StatusDocumentoVeiculo;
  motivoReprovacao?: string;
}

export interface CategoriasPermitidasVeiculo {
  veiculoId: string;
  economico: boolean;
  executivo: boolean;
  suv: boolean;
  taxi: boolean;
  moto: boolean;
}

export type TipoAcaoDisciplinarVeiculo = "ADVERTENCIA" | "SUSPENSAO" | "BLOQUEIO_PERMANENTE";

export interface AcaoDisciplinarVeiculo {
  id: string;
  veiculoId: string;
  veiculoPlaca: string;
  tipo: TipoAcaoDisciplinarVeiculo;
  motivo: string;
  observacoes: string;
  dataInicial: string;
  dataFinal: string | null;
  criadoEm: string;
}

export type TipoAtividadeVeiculo =
  | "CADASTRO" | "ALTERACAO" | "TROCA_MOTORISTA" | "UPLOAD_DOCUMENTO"
  | "APROVACAO" | "REPROVACAO" | "BLOQUEIO" | "SUSPENSAO";

export interface AtividadeVeiculo {
  id: string;
  veiculoId: string;
  veiculoPlaca: string;
  tipo: TipoAtividadeVeiculo;
  descricao: string;
  data: string;
}

export interface ConfiguracoesModuloVeiculos {
  permitirCadastroAplicativo: boolean;
  permitirCadastroManual: boolean;
  exigirAprovacao: boolean;
  controlarVencimento: boolean;
  avisarDias: 30 | 60 | 90;
  bloquearDocumentoVencido: boolean;
  bloquearVeiculoReprovado: boolean;
}

export interface DetalhesExtrasVeiculo {
  veiculoId: string;
  versao: string;
  anoModelo: string;
  quantidadePortas: number;
  quantidadeLugares: number;
  arCondicionado: boolean;
  portaMalasGrande: boolean;
  acessibilidade: boolean;
  fotoTraseira: string;
  fotoLateralDireita: string;
  fotoLateralEsquerda: string;
  fotoInterna: string;
}

const KEYS = {
  tiposDocumento: "techdriver-veiculos-tipos-documento",
  documentos: "techdriver-veiculos-documentos-enviados",
  categorias: "techdriver-veiculos-categorias-permitidas",
  disciplina: "techdriver-veiculos-disciplina",
  atividades: "techdriver-veiculos-atividades",
  configuracoes: "techdriver-veiculos-configuracoes",
  extras: "techdriver-veiculos-detalhes-extras",
};

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function readList<T>(key: string): T[] {
  const raw = localStorage.getItem(key);
  if (!raw) return [];
  try { return JSON.parse(raw) as T[]; } catch { return []; }
}

function writeList<T>(key: string, list: T[]): void {
  localStorage.setItem(key, JSON.stringify(list));
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

/* ─── Tipos de Documento (Tela 04) ─────────────────────────────────────── */

const seedTiposDocumento = (): TipoDocumentoVeiculo[] => [
  { id: "doc-crlv", nome: "CRLV", descricao: "Certificado de Registro e Licenciamento do Veículo", obrigatorio: true, controlarValidade: true, permitirPdf: true, permitirImagem: true, exigirAprovacao: true, ativo: true },
  { id: "doc-vistoria", nome: "Vistoria Cautelar", descricao: "Laudo de vistoria veicular", obrigatorio: true, controlarValidade: true, permitirPdf: true, permitirImagem: false, exigirAprovacao: true, ativo: true },
  { id: "doc-seguro", nome: "Apólice de Seguro", descricao: "Comprovante de seguro do veículo", obrigatorio: false, controlarValidade: true, permitirPdf: true, permitirImagem: false, exigirAprovacao: false, ativo: true },
];

export const tiposDocumentoVeiculoService = {
  async list(): Promise<TipoDocumentoVeiculo[]> {
    await delay();
    const raw = localStorage.getItem(KEYS.tiposDocumento);
    if (!raw) { const s = seedTiposDocumento(); writeList(KEYS.tiposDocumento, s); return s; }
    try { return JSON.parse(raw) as TipoDocumentoVeiculo[]; } catch { return []; }
  },
  async create(payload: Omit<TipoDocumentoVeiculo, "id">): Promise<TipoDocumentoVeiculo> {
    await delay();
    const novo: TipoDocumentoVeiculo = { ...payload, id: genId("tipo-doc") };
    const all = await this.list();
    all.push(novo);
    writeList(KEYS.tiposDocumento, all);
    return novo;
  },
  async update(id: string, payload: Partial<TipoDocumentoVeiculo>): Promise<TipoDocumentoVeiculo | null> {
    await delay();
    const all = await this.list();
    const idx = all.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEYS.tiposDocumento, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEYS.tiposDocumento, (await this.list()).filter((t) => t.id !== id));
  },
};

/* ─── Aprovações (Tela 05) ─────────────────────────────────────────────── */

export const documentosVeiculoService = {
  async list(): Promise<DocumentoVeiculoEnviado[]> {
    await delay();
    return readList<DocumentoVeiculoEnviado>(KEYS.documentos);
  },
  async decidir(id: string, status: "APROVADO" | "REPROVADO", motivoReprovacao?: string): Promise<DocumentoVeiculoEnviado | null> {
    await delay();
    const all = readList<DocumentoVeiculoEnviado>(KEYS.documentos);
    const idx = all.findIndex((d) => d.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status, motivoReprovacao };
    writeList(KEYS.documentos, all);
    return all[idx];
  },
  async solicitarReenvio(id: string): Promise<DocumentoVeiculoEnviado | null> {
    return this.decidir(id, "REPROVADO", "Reenvio solicitado — verifique a legibilidade do arquivo.");
  },
  seedParaVeiculo(veiculoId: string, veiculoPlaca: string, tipos: TipoDocumentoVeiculo[]): void {
    const all = readList<DocumentoVeiculoEnviado>(KEYS.documentos);
    if (all.some((d) => d.veiculoId === veiculoId)) return;
    const novos: DocumentoVeiculoEnviado[] = tipos.slice(0, 2).map((tipo) => ({
      id: genId("doc-envio"), veiculoId, veiculoPlaca, tipoDocumentoId: tipo.id, tipoDocumentoNome: tipo.nome,
      arquivoUrl: `https://picsum.photos/seed/${veiculoId}-${tipo.id}/640/420`,
      dataEnvio: new Date().toISOString(), status: "PENDENTE",
    }));
    writeList(KEYS.documentos, [...all, ...novos]);
  },
};

/* ─── Categorias Permitidas (Tela 06) ──────────────────────────────────── */

export const categoriasPermitidasVeiculoService = {
  async list(): Promise<CategoriasPermitidasVeiculo[]> {
    await delay();
    return readList<CategoriasPermitidasVeiculo>(KEYS.categorias);
  },
  async get(veiculoId: string): Promise<CategoriasPermitidasVeiculo> {
    const all = await this.list();
    return all.find((c) => c.veiculoId === veiculoId) ?? { veiculoId, economico: true, executivo: false, suv: false, taxi: false, moto: false };
  },
  /** Só o que foi de fato registrado — null se nunca houve registro. */
  async buscar(veiculoId: string): Promise<CategoriasPermitidasVeiculo | null> {
    return readList<CategoriasPermitidasVeiculo>(KEYS.categorias).find((c) => c.veiculoId === veiculoId) ?? null;
  },
  async update(veiculoId: string, payload: Partial<Omit<CategoriasPermitidasVeiculo, "veiculoId">>): Promise<CategoriasPermitidasVeiculo> {
    await delay();
    const all = readList<CategoriasPermitidasVeiculo>(KEYS.categorias);
    const idx = all.findIndex((c) => c.veiculoId === veiculoId);
    const atual = idx >= 0 ? all[idx] : { veiculoId, economico: true, executivo: false, suv: false, taxi: false, moto: false };
    const atualizado = { ...atual, ...payload };
    if (idx >= 0) all[idx] = atualizado; else all.push(atualizado);
    writeList(KEYS.categorias, all);
    return atualizado;
  },
};

/* ─── Bloqueios e Suspensões (Tela 07) ─────────────────────────────────── */

export const disciplinaVeiculoService = {
  async list(): Promise<AcaoDisciplinarVeiculo[]> {
    await delay();
    return [...readList<AcaoDisciplinarVeiculo>(KEYS.disciplina)].sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async create(payload: Omit<AcaoDisciplinarVeiculo, "id" | "criadoEm">): Promise<AcaoDisciplinarVeiculo> {
    await delay();
    const nova: AcaoDisciplinarVeiculo = { ...payload, id: genId("disciplina"), criadoEm: new Date().toISOString() };
    const all = readList<AcaoDisciplinarVeiculo>(KEYS.disciplina);
    all.unshift(nova);
    writeList(KEYS.disciplina, all);
    return nova;
  },
};

/* ─── Histórico de Atividades (Tela 08) ────────────────────────────────── */

export const atividadesVeiculoService = {
  async list(): Promise<AtividadeVeiculo[]> {
    await delay();
    return [...readList<AtividadeVeiculo>(KEYS.atividades)].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
  async registrar(payload: Omit<AtividadeVeiculo, "id" | "data">): Promise<AtividadeVeiculo> {
    const nova: AtividadeVeiculo = { ...payload, id: genId("atividade"), data: new Date().toISOString() };
    const all = readList<AtividadeVeiculo>(KEYS.atividades);
    all.unshift(nova);
    writeList(KEYS.atividades, all);
    return nova;
  },
};

/* ─── Configurações (Tela 09) ──────────────────────────────────────────── */

const DEFAULT_CONFIG: ConfiguracoesModuloVeiculos = {
  permitirCadastroAplicativo: true,
  permitirCadastroManual: true,
  exigirAprovacao: true,
  controlarVencimento: true,
  avisarDias: 30,
  bloquearDocumentoVencido: true,
  bloquearVeiculoReprovado: true,
};

export const configuracoesVeiculosService = {
  async get(): Promise<ConfiguracoesModuloVeiculos> {
    await delay();
    const raw = localStorage.getItem(KEYS.configuracoes);
    if (!raw) { localStorage.setItem(KEYS.configuracoes, JSON.stringify(DEFAULT_CONFIG)); return DEFAULT_CONFIG; }
    try { return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesModuloVeiculos; } catch { return DEFAULT_CONFIG; }
  },
  async update(payload: Partial<ConfiguracoesModuloVeiculos>): Promise<ConfiguracoesModuloVeiculos> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEYS.configuracoes, JSON.stringify(atualizado));
    return atualizado;
  },
};

/* ─── Detalhes complementares (características, fotos extras, versão) ──── */

const DEFAULT_EXTRAS: Omit<DetalhesExtrasVeiculo, "veiculoId"> = {
  versao: "", anoModelo: "", quantidadePortas: 4, quantidadeLugares: 5,
  arCondicionado: true, portaMalasGrande: false, acessibilidade: false,
  fotoTraseira: "", fotoLateralDireita: "", fotoLateralEsquerda: "", fotoInterna: "",
};

export const detalhesExtrasVeiculoService = {
  async get(veiculoId: string): Promise<DetalhesExtrasVeiculo> {
    await delay();
    const all = readList<DetalhesExtrasVeiculo>(KEYS.extras);
    return all.find((e) => e.veiculoId === veiculoId) ?? { veiculoId, ...DEFAULT_EXTRAS };
  },
  /** Só o que foi de fato registrado — null se nunca houve registro (a página de detalhes não exibe padrões como se fossem dados). */
  async buscar(veiculoId: string): Promise<DetalhesExtrasVeiculo | null> {
    return readList<DetalhesExtrasVeiculo>(KEYS.extras).find((e) => e.veiculoId === veiculoId) ?? null;
  },
  async update(veiculoId: string, payload: Partial<Omit<DetalhesExtrasVeiculo, "veiculoId">>): Promise<DetalhesExtrasVeiculo> {
    await delay();
    const all = readList<DetalhesExtrasVeiculo>(KEYS.extras);
    const idx = all.findIndex((e) => e.veiculoId === veiculoId);
    const atual = idx >= 0 ? all[idx] : { veiculoId, ...DEFAULT_EXTRAS };
    const atualizado = { ...atual, ...payload };
    if (idx >= 0) all[idx] = atualizado; else all.push(atualizado);
    writeList(KEYS.extras, all);
    return atualizado;
  },
};
