// Módulo Motoristas — dados auxiliares (tipos de documento, aprovações,
// categorias habilitadas, disciplina, histórico de atividades e configurações)
// agora reais via backend/src/motoristas (DriverDocumentType/DriverDocument/
// DriverDisciplinaryAction + coluna enabledCategories em Motorista + histórico
// de atividades reaproveitando AuditLogsService com resource='motorista').
// Nome do arquivo mantido (mesma convenção já usada em outros módulos reescritos
// — ex.: dashboard-corporativo-mock.service.ts) pra não precisar tocar nas 11
// telas que importam daqui. Configurações do módulo usa `settings` (key/value
// por tenant), mesmo mecanismo já real de Plataforma & Integrações.
import api from "./api";
import { settingsService } from "./settings.service";
import { listarAvaliacoes } from "./ratings.service";
import { listarMotoristas } from "./motoristas.service";
import { listarPassageiros } from "./passageiros.service";

export interface TipoDocumento {
  id: string;
  /** Unidade dona do documento (vem do backend; usado na visão "Toda a Rede"). */
  tenantId?: string;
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

export type TipoAtividade = string;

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

/* ─── Tipos de Documento (Tela 04) ─────────────────────────────────────── */

export const tiposDocumentoService = {
  async list(tenantId?: string): Promise<TipoDocumento[]> {
    const { data } = await api.get("/motoristas/tipos-documento", { params: { tenantId } });
    return data.data as TipoDocumento[];
  },
  async create(payload: Omit<TipoDocumento, "id">, tenantId?: string): Promise<TipoDocumento> {
    const { data } = await api.post("/motoristas/tipos-documento", payload, { params: { tenantId } });
    return data.data as TipoDocumento;
  },
  async update(id: string, payload: Partial<TipoDocumento>): Promise<TipoDocumento | null> {
    const { data } = await api.patch(`/motoristas/tipos-documento/${id}`, payload);
    return data.data as TipoDocumento;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/motoristas/tipos-documento/${id}`);
  },
};

/* ─── Aprovações / Documentos Enviados (Tela 05) ───────────────────────── */

function mapDocumento(raw: any): DocumentoEnviado {
  return {
    id: raw.id,
    motoristaId: raw.motoristaId,
    motoristaNome: raw.motoristaNome,
    tipoDocumentoId: raw.tipoDocumentoId,
    tipoDocumentoNome: raw.tipoDocumentoNome,
    arquivoUrl: raw.arquivoBase64 ?? "",
    dataEnvio: raw.createdAt,
    status: raw.status,
    motivoReprovacao: raw.motivoReprovacao ?? undefined,
  };
}

export const documentosEnviadosService = {
  async list(status?: StatusDocumento, tenantId?: string, motoristaId?: string): Promise<DocumentoEnviado[]> {
    const { data } = await api.get("/motoristas/documentos", { params: { status, tenantId, motoristaId } });
    return (data.data as any[]).map(mapDocumento);
  },
  // Upload em nome do motorista (feito pelo painel administrativo — o app
  // mobile do motorista, quando existir, poderá chamar a mesma rota).
  async enviar(motoristaId: string, tipoDocumentoId: string, arquivoBase64: string, arquivoNome: string): Promise<DocumentoEnviado> {
    const { data } = await api.post("/motoristas/documentos", { motoristaId, tipoDocumentoId, arquivoBase64, arquivoNome });
    return mapDocumento(data.data);
  },
  async decidir(id: string, status: "APROVADO" | "REPROVADO", motivoReprovacao?: string): Promise<DocumentoEnviado | null> {
    const { data } = await api.patch(`/motoristas/documentos/${id}/decidir`, { status, motivoReprovacao });
    return mapDocumento(data.data);
  },
  async solicitarReenvio(id: string): Promise<DocumentoEnviado | null> {
    const { data } = await api.patch(`/motoristas/documentos/${id}/solicitar-reenvio`);
    return mapDocumento(data.data);
  },
  /** Situação documental de um motorista: um item por tipo exigido pela operação (sem o conteúdo dos arquivos). */
  async situacao(motoristaId: string): Promise<SituacaoDocumentoMotorista[]> {
    const { data } = await api.get(`/motoristas/documentos/motorista/${motoristaId}`);
    return data.data as SituacaoDocumentoMotorista[];
  },
  /**
   * Arquivo de um documento, buscado só ao abrir (rota autenticada — <img>/<iframe>
   * não mandam o token). Devolve um object URL; quem chama libera com URL.revokeObjectURL.
   */
  async arquivo(documentoId: string): Promise<ArquivoDocumentoMotorista> {
    const resp = await api.get(`/motoristas/documentos/${documentoId}/arquivo`, { responseType: "blob" });
    const blob = resp.data as Blob;
    const disp = String(resp.headers?.["content-disposition"] ?? "");
    const nome = decodeURIComponent(/filename\*=UTF-8''([^;]+)/i.exec(disp)?.[1] ?? "documento");
    return { url: URL.createObjectURL(blob), mime: blob.type || "application/octet-stream", nome, tamanho: blob.size };
  },
};

export interface EnvioDocumentoResumo {
  documentoId: string;
  status: StatusDocumento;
  arquivoNome: string | null;
  temArquivo: boolean;
  enviadoEm: string;
  decididoEm: string | null;
  validade: string | null;
  motivoReprovacao: string | null;
}

export interface SituacaoDocumentoMotorista {
  tipoDocumentoId: string;
  nome: string;
  descricao: string | null;
  obrigatorio: boolean;
  exigirFrenteVerso: boolean;
  controlarVencimento: boolean;
  ativo: boolean;
  atual: EnvioDocumentoResumo | null;
  anteriores: EnvioDocumentoResumo[];
}

export interface ArquivoDocumentoMotorista {
  url: string;
  mime: string;
  nome: string;
  tamanho: number;
}

/* ─── Categorias Habilitadas (Tela 06) ─────────────────────────────────── */

const DEFAULT_CATEGORIAS = { moto: false, economico: true, executivo: false, suv: false, taxi: false };

export const categoriasHabilitadasService = {
  // Deriva do próprio `Motorista.enabledCategories` (já vem em GET /motoristas)
  // em vez de um endpoint em lote separado — mesma fonte de verdade da tela
  // Visualizar (que usa `get`).
  async list(tenantId?: string): Promise<CategoriasHabilitadas[]> {
    const { data } = await listarMotoristas({ tenantId, limit: 1000 });
    return data.map((m: any) => ({ motoristaId: m.id, ...DEFAULT_CATEGORIAS, ...(m.enabledCategories ?? {}) }));
  },
  async get(motoristaId: string): Promise<CategoriasHabilitadas> {
    const { data } = await api.get(`/motoristas/${motoristaId}/categorias`);
    return { motoristaId, ...DEFAULT_CATEGORIAS, ...data.data };
  },
  async update(motoristaId: string, payload: Partial<Omit<CategoriasHabilitadas, "motoristaId">>): Promise<CategoriasHabilitadas> {
    const { data } = await api.patch(`/motoristas/${motoristaId}/categorias`, payload);
    return { motoristaId, ...DEFAULT_CATEGORIAS, ...data.data };
  },
};

/* ─── Bloqueios e Suspensões (Tela 07) ─────────────────────────────────── */

export const disciplinaService = {
  async list(tenantId?: string): Promise<AcaoDisciplinar[]> {
    const { data } = await api.get("/motoristas/disciplina", { params: { tenantId } });
    return (data.data as any[]).map((a) => ({
      id: a.id,
      motoristaId: a.motoristaId,
      motoristaNome: a.motoristaNome,
      tipo: a.tipo,
      motivo: a.motivo,
      observacoes: a.observacoes ?? "",
      dataInicial: a.dataInicial,
      dataFinal: a.dataFinal,
      criadoEm: a.createdAt,
    }));
  },
  // Ação disciplinar registrada — SUSPENSAO/BLOQUEIO_PERMANENTE já aplicam o
  // status real do motorista e já registram atividade no backend (sem
  // necessidade de chamar atividadesService.registrar em seguida).
  async create(payload: Omit<AcaoDisciplinar, "id" | "criadoEm" | "motoristaNome">): Promise<AcaoDisciplinar> {
    const { data } = await api.post("/motoristas/disciplina", payload);
    const a = data.data;
    return { id: a.id, motoristaId: a.motoristaId, motoristaNome: "", tipo: a.tipo, motivo: a.motivo, observacoes: a.observacoes ?? "", dataInicial: a.dataInicial, dataFinal: a.dataFinal, criadoEm: a.createdAt };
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

export const atividadesService = {
  async list(tenantId?: string): Promise<AtividadeMotorista[]> {
    const { data } = await api.get("/motoristas/atividades", { params: { tenantId, limit: 200 } });
    return data.data as AtividadeMotorista[];
  },
};

/* ─── Configurações (Tela 10) ──────────────────────────────────────────── */

const KEY_CONFIG = "MOTORISTAS_CONFIG";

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
    const all = await settingsService.getAll();
    const raw = all[KEY_CONFIG];
    if (!raw) return DEFAULT_CONFIG;
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesModulo;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesModulo>): Promise<ConfiguracoesModulo> {
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    await settingsService.update({ [KEY_CONFIG]: JSON.stringify(atualizado) });
    return atualizado;
  },
};
