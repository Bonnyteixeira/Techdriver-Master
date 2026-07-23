// Dados auxiliares do módulo Motoristas que ainda não têm suporte no backend
// (tipos de documento, fila de aprovação, categorias habilitadas por motorista,
// disciplina e histórico de atividades). Mesmo padrão local/localStorage já
// usado em Cercas Geográficas — sem endpoint de geofencing/documentos em lote
// no backend ainda. Avaliações (mais abaixo) já é real — backend/src/ratings.
import { listarAvaliacoes } from "./ratings.service";
import { listarMotoristas } from "./motoristas.service";
import { listarPassageiros } from "./passageiros.service";

export interface TipoDocumento {
  id: string;
  nome: string;
  descricao: string;
  tipoArquivo: string;
  quantidadeArquivos: number;
  tamanhoMaximoMb: number;
  ordem: number;
  obrigatorio: boolean;
  exigirFrenteVerso: boolean;
  permitirReenvio: boolean;
  exigirAprovacaoManual: boolean;
  controlarVencimento: boolean;
  ativo: boolean;
}

export type StatusDocumento = "PENDENTE" | "APROVADO" | "REPROVADO";

export interface DocumentoEnviado {
  id: string;
  motoristaId: string;
  motoristaNome: string;
  tipoDocumentoId: string;
  tipoDocumentoNome: string;
  arquivoUrl: string;
  dataEnvio: string;
  status: StatusDocumento;
  motivoReprovacao?: string;
}

export interface CategoriasHabilitadas {
  motoristaId: string;
  moto: boolean;
  economico: boolean;
  executivo: boolean;
  suv: boolean;
  taxi: boolean;
}

export type TipoAcaoDisciplinar = "ADVERTENCIA" | "SUSPENSAO" | "BLOQUEIO_PERMANENTE";

export interface AcaoDisciplinar {
  id: string;
  motoristaId: string;
  motoristaNome: string;
  tipo: TipoAcaoDisciplinar;
  motivo: string;
  observacoes: string;
  dataInicial: string;
  dataFinal: string | null;
  criadoEm: string;
}

export interface Avaliacao {
  id: string;
  motoristaId: string;
  motoristaNome: string;
  passageiroNome: string;
  nota: 1 | 2 | 3 | 4 | 5;
  comentario: string;
  data: string;
}

export type TipoAtividade =
  | "CADASTRO" | "ALTERACAO_CADASTRAL" | "UPLOAD_DOCUMENTO"
  | "APROVACAO" | "REPROVACAO" | "BLOQUEIO" | "SUSPENSAO" | "TROCA_CATEGORIA";

export interface AtividadeMotorista {
  id: string;
  motoristaId: string;
  motoristaNome: string;
  tipo: TipoAtividade;
  descricao: string;
  data: string;
}

export interface ConfiguracoesModulo {
  permitirAutoCadastro: boolean;
  permitirCadastroManual: boolean;
  exigirAprovacaoManual: boolean;
  diasAvisoVencimento: 30 | 60 | 90;
  bloquearDocumentoVencido: boolean;
  enviarNotificacaoAutomatica: boolean;
  notaMinimaPermitida: number;
  quantidadeMinimaAvaliacoes: number;
  bloqueioAutomaticoNotaBaixa: boolean;
  exigirMfa: boolean;
  exigirTrocaSenha: boolean;
  bloquearTentativasExcessivas: boolean;
}

const KEYS = {
  tiposDocumento: "techdriver-motoristas-tipos-documento",
  documentos: "techdriver-motoristas-documentos-enviados",
  categorias: "techdriver-motoristas-categorias-habilitadas",
  disciplina: "techdriver-motoristas-disciplina",
  avaliacoes: "techdriver-motoristas-avaliacoes",
  atividades: "techdriver-motoristas-atividades",
  configuracoes: "techdriver-motoristas-configuracoes",
};

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function readList<T>(key: string, seed: () => T[]): T[] {
  const raw = localStorage.getItem(key);
  if (!raw) {
    const initial = seed();
    localStorage.setItem(key, JSON.stringify(initial));
    return initial;
  }
  try {
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, list: T[]): void {
  localStorage.setItem(key, JSON.stringify(list));
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

/* ─── Tipos de Documento (Tela 04) ─────────────────────────────────────── */

const seedTiposDocumento = (): TipoDocumento[] => [
  { id: "doc-cnh", nome: "CNH", descricao: "Carteira Nacional de Habilitação válida", tipoArquivo: "PDF, JPG, PNG", quantidadeArquivos: 2, tamanhoMaximoMb: 5, ordem: 1, obrigatorio: true, exigirFrenteVerso: true, permitirReenvio: true, exigirAprovacaoManual: true, controlarVencimento: true, ativo: true },
  { id: "doc-crlv", nome: "CRLV", descricao: "Certificado de Registro e Licenciamento do Veículo", tipoArquivo: "PDF, JPG, PNG", quantidadeArquivos: 1, tamanhoMaximoMb: 5, ordem: 2, obrigatorio: true, exigirFrenteVerso: false, permitirReenvio: true, exigirAprovacaoManual: true, controlarVencimento: true, ativo: true },
  { id: "doc-rg", nome: "RG", descricao: "Documento de identidade", tipoArquivo: "PDF, JPG, PNG", quantidadeArquivos: 2, tamanhoMaximoMb: 5, ordem: 3, obrigatorio: true, exigirFrenteVerso: true, permitirReenvio: true, exigirAprovacaoManual: false, controlarVencimento: false, ativo: true },
  { id: "doc-comprovante", nome: "Comprovante de Residência", descricao: "Emitido nos últimos 90 dias", tipoArquivo: "PDF, JPG, PNG", quantidadeArquivos: 1, tamanhoMaximoMb: 5, ordem: 4, obrigatorio: false, exigirFrenteVerso: false, permitirReenvio: true, exigirAprovacaoManual: false, controlarVencimento: false, ativo: true },
];

export const tiposDocumentoService = {
  async list(): Promise<TipoDocumento[]> {
    await delay();
    return [...readList(KEYS.tiposDocumento, seedTiposDocumento)].sort((a, b) => a.ordem - b.ordem);
  },
  async create(payload: Omit<TipoDocumento, "id">): Promise<TipoDocumento> {
    await delay();
    const novo: TipoDocumento = { ...payload, id: genId("tipo-doc") };
    const all = readList(KEYS.tiposDocumento, seedTiposDocumento);
    all.push(novo);
    writeList(KEYS.tiposDocumento, all);
    return novo;
  },
  async update(id: string, payload: Partial<TipoDocumento>): Promise<TipoDocumento | null> {
    await delay();
    const all = readList(KEYS.tiposDocumento, seedTiposDocumento);
    const idx = all.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEYS.tiposDocumento, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEYS.tiposDocumento, readList(KEYS.tiposDocumento, seedTiposDocumento).filter((t) => t.id !== id));
  },
};

/* ─── Aprovações / Documentos Enviados (Tela 05) ───────────────────────── */

const seedDocumentos = (): DocumentoEnviado[] => [];

export const documentosEnviadosService = {
  async list(status?: StatusDocumento): Promise<DocumentoEnviado[]> {
    await delay();
    const all = readList(KEYS.documentos, seedDocumentos);
    return status ? all.filter((d) => d.status === status) : all;
  },
  async decidir(id: string, status: "APROVADO" | "REPROVADO", motivoReprovacao?: string): Promise<DocumentoEnviado | null> {
    await delay();
    const all = readList(KEYS.documentos, seedDocumentos);
    const idx = all.findIndex((d) => d.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status, motivoReprovacao };
    writeList(KEYS.documentos, all);
    return all[idx];
  },
  async solicitarReenvio(id: string): Promise<DocumentoEnviado | null> {
    return this.decidir(id, "REPROVADO", "Reenvio solicitado — verifique a legibilidade do arquivo.");
  },
  seedParaMotorista(motoristaId: string, motoristaNome: string, tipos: TipoDocumento[]): void {
    const all = readList(KEYS.documentos, seedDocumentos);
    if (all.some((d) => d.motoristaId === motoristaId)) return;
    const novos: DocumentoEnviado[] = tipos.slice(0, 2).map((tipo) => ({
      id: genId("doc-envio"),
      motoristaId,
      motoristaNome,
      tipoDocumentoId: tipo.id,
      tipoDocumentoNome: tipo.nome,
      arquivoUrl: `https://picsum.photos/seed/${motoristaId}-${tipo.id}/640/420`,
      dataEnvio: new Date().toISOString(),
      status: "PENDENTE",
    }));
    writeList(KEYS.documentos, [...all, ...novos]);
  },
};

/* ─── Categorias Habilitadas (Tela 06) ─────────────────────────────────── */

export const categoriasHabilitadasService = {
  async list(): Promise<CategoriasHabilitadas[]> {
    await delay();
    return readList<CategoriasHabilitadas>(KEYS.categorias, () => []);
  },
  async get(motoristaId: string): Promise<CategoriasHabilitadas> {
    const all = await this.list();
    return all.find((c) => c.motoristaId === motoristaId) ?? { motoristaId, moto: false, economico: true, executivo: false, suv: false, taxi: false };
  },
  async update(motoristaId: string, payload: Partial<Omit<CategoriasHabilitadas, "motoristaId">>): Promise<CategoriasHabilitadas> {
    await delay();
    const all = readList<CategoriasHabilitadas>(KEYS.categorias, () => []);
    const idx = all.findIndex((c) => c.motoristaId === motoristaId);
    const atual = idx >= 0 ? all[idx] : { motoristaId, moto: false, economico: true, executivo: false, suv: false, taxi: false };
    const atualizado = { ...atual, ...payload };
    if (idx >= 0) all[idx] = atualizado; else all.push(atualizado);
    writeList(KEYS.categorias, all);
    return atualizado;
  },
};

/* ─── Bloqueios e Suspensões (Tela 07) ─────────────────────────────────── */

const seedDisciplina = (): AcaoDisciplinar[] => [];

export const disciplinaService = {
  async list(): Promise<AcaoDisciplinar[]> {
    await delay();
    return [...readList(KEYS.disciplina, seedDisciplina)].sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async create(payload: Omit<AcaoDisciplinar, "id" | "criadoEm">): Promise<AcaoDisciplinar> {
    await delay();
    const nova: AcaoDisciplinar = { ...payload, id: genId("disciplina"), criadoEm: new Date().toISOString() };
    const all = readList(KEYS.disciplina, seedDisciplina);
    all.unshift(nova);
    writeList(KEYS.disciplina, all);
    return nova;
  },
};

/* ─── Avaliações (Tela 08) ─────────────────────────────────────────────── */

// Avaliações reais (backend/src/ratings, target=DRIVER — nota que o passageiro
// dá ao motorista). O Rating não denormaliza nomes (só fromUserId/toUserId,
// que aqui são o id do Passageiro e do Motorista); resolvidos via lookup em
// memória (mesmo padrão do Corporate — Map id→nome), não via join no backend.
export const avaliacoesService = {
  async list(tenantId?: string): Promise<Avaliacao[]> {
    const [{ data: ratings }, motoristas, passageiros] = await Promise.all([
      listarAvaliacoes({ tenantId, target: "DRIVER", limit: 500 }),
      listarMotoristas({ tenantId, limit: 1000 }),
      listarPassageiros({ tenantId, limit: 1000 }),
    ]);
    const nomeMotorista = new Map(motoristas.data.map((m) => [m.id, m.name]));
    const nomePassageiro = new Map(passageiros.data.map((p) => [p.id, p.name]));
    return ratings
      .map((r): Avaliacao => ({
        id: r.id,
        motoristaId: r.toUserId,
        motoristaNome: nomeMotorista.get(r.toUserId) ?? "—",
        passageiroNome: nomePassageiro.get(r.fromUserId) ?? "—",
        nota: r.score as 1 | 2 | 3 | 4 | 5,
        comentario: r.comment ?? "",
        data: r.createdAt,
      }))
      .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
};

/* ─── Histórico de Atividades (Tela 09) ────────────────────────────────── */

const seedAtividades = (): AtividadeMotorista[] => [];

export const atividadesService = {
  async list(): Promise<AtividadeMotorista[]> {
    await delay();
    return [...readList(KEYS.atividades, seedAtividades)].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
  async registrar(payload: Omit<AtividadeMotorista, "id" | "data">): Promise<AtividadeMotorista> {
    const nova: AtividadeMotorista = { ...payload, id: genId("atividade"), data: new Date().toISOString() };
    const all = readList(KEYS.atividades, seedAtividades);
    all.unshift(nova);
    writeList(KEYS.atividades, all);
    return nova;
  },
};

/* ─── Configurações (Tela 10) ──────────────────────────────────────────── */

const DEFAULT_CONFIG: ConfiguracoesModulo = {
  permitirAutoCadastro: true,
  permitirCadastroManual: true,
  exigirAprovacaoManual: true,
  diasAvisoVencimento: 30,
  bloquearDocumentoVencido: true,
  enviarNotificacaoAutomatica: true,
  notaMinimaPermitida: 3,
  quantidadeMinimaAvaliacoes: 5,
  bloqueioAutomaticoNotaBaixa: false,
  exigirMfa: false,
  exigirTrocaSenha: false,
  bloquearTentativasExcessivas: true,
};

export const configuracoesMotoristasService = {
  async get(): Promise<ConfiguracoesModulo> {
    await delay();
    const raw = localStorage.getItem(KEYS.configuracoes);
    if (!raw) {
      localStorage.setItem(KEYS.configuracoes, JSON.stringify(DEFAULT_CONFIG));
      return DEFAULT_CONFIG;
    }
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesModulo;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesModulo>): Promise<ConfiguracoesModulo> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEYS.configuracoes, JSON.stringify(atualizado));
    return atualizado;
  },
};

/* ─── Status online/offline (overlay local — não persistido no backend) ─── */

export function statusOnlineMock(motoristaId: string): "ONLINE" | "OFFLINE" | "EM_CORRIDA" {
  let h = 0;
  for (let i = 0; i < motoristaId.length; i++) h = (h * 31 + motoristaId.charCodeAt(i)) >>> 0;
  const opcoes: ("ONLINE" | "OFFLINE" | "EM_CORRIDA")[] = ["ONLINE", "OFFLINE", "EM_CORRIDA"];
  return opcoes[h % opcoes.length];
}
