// Módulo Jurídico & Contratos: central de governança jurídica e compliance da
// rede — contratos, licenças, autorizações, procurações, termos e políticas.
// "Contratos" tem entidade própria (backend/src/contracts). As outras 6
// sub-telas (licenças, autorizações, assinaturas, documentos, procurações,
// termos) usam uma entidade genérica só delas (backend/src/juridico-documentos
// — GET/POST/PATCH/DELETE /juridico-documentos, campos específicos de cada
// tipo dentro de `metadata` jsonb). Toda ação de escrita das 7 sub-telas já é
// gravada pela trilha oficial (audit_logs, via AuditLogsService nos
// controllers) — a tela "Auditoria" do módulo lê essa trilha real (componente
// compartilhado AuditoriaConsolidada), não um log local.
//
// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// este arquivo tinha um SEGUNDO log de auditoria, paralelo, em localStorage
// (`auditoriaJuridicaService`/`registrarAuditoria`) que `contratosService`
// ainda chamava a cada criação/edição/exclusão. Nenhuma tela nunca leu esse
// log — a tela "Auditoria" sempre usou a trilha real. Código morto removido:
// escrevia em `localStorage` (não sincroniza entre dispositivos/usuários, não
// é imutável, não aparece em lugar nenhum) só pra nunca ser lido.
import api from "./api";

interface JuridicoDocumentoRow {
  id: string;
  tenantId: string;
  tipo: string;
  titulo: string;
  status: string | null;
  ativo: boolean;
  arquivoBase64: string | null;
  arquivoNome: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

async function listarJuridicoDocumentos(tipo: string, tenantId?: string): Promise<JuridicoDocumentoRow[]> {
  const { data } = await api.get("/juridico-documentos", { params: { tipo, tenantId } });
  return data.data ?? [];
}

async function criarJuridicoDocumento(payload: {
  tenantId: string; tipo: string; titulo: string; status?: string; ativo?: boolean;
  arquivoBase64?: string | null; arquivoNome?: string | null; metadata?: Record<string, unknown>;
}): Promise<JuridicoDocumentoRow> {
  const { data } = await api.post("/juridico-documentos", payload);
  return data.data;
}

async function atualizarJuridicoDocumento(id: string, payload: Partial<{
  titulo: string; status: string; ativo: boolean; arquivoBase64: string | null; arquivoNome: string | null; metadata: Record<string, unknown>;
}>): Promise<JuridicoDocumentoRow> {
  const { data } = await api.patch(`/juridico-documentos/${id}`, payload);
  return data.data;
}

async function removerJuridicoDocumento(id: string): Promise<void> {
  await api.delete(`/juridico-documentos/${id}`);
}

/* ─── Status automático por vencimento (compartilhado) ──────────────────── */

export type StatusVencimento = "ATIVO" | "VENCENDO" | "VENCIDO";

/** Janela padrão de alerta "vencendo" — a mais ampla das configuradas (90 dias),
 *  refinável nas telas via `configuracoesJuridicoService`. */
export function calcularStatusVencimento(dataFinal: string | null | undefined, janelaDias = 90): StatusVencimento {
  if (!dataFinal) return "ATIVO";
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const fim = new Date(dataFinal); fim.setHours(0, 0, 0, 0);
  const diffDias = Math.floor((fim.getTime() - hoje.getTime()) / (24 * 3600 * 1000));
  if (diffDias < 0) return "VENCIDO";
  if (diffDias <= janelaDias) return "VENCENDO";
  return "ATIVO";
}

/* ─── Contratos ───────────────────────────────────────────────────────────── */

export const TIPOS_CONTRATO = [
  "Contrato de Franquia", "Aditivo Contratual", "Renovação", "Distrato", "Contrato de Funcionário",
  "Contrato de Prestador", "Contrato de Fornecedor", "Contrato de Parceria", "Contrato Personalizado",
] as const;
export type TipoContrato = typeof TIPOS_CONTRATO[number];
export const VINCULACOES = ["Matriz", "Franquia", "Motorista", "Funcionário", "Fornecedor", "Parceiro"] as const;
export type Vinculacao = typeof VINCULACOES[number];

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// o ciclo de vida real do contrato (backend/src/contracts, ContractStatus) só
// existia no banco — a tela mostrava só o status DERIVADO da data de vencimento
// (Ativo/Vencendo/Vencido), nunca o status de verdade (Rascunho/Pendente de
// Assinatura/Ativo/Vencido/Cancelado/Renovado), e os endpoints reais de
// assinar/renovar/mudar status (que já existiam, com RBAC e auditoria)
// nunca eram chamados por nenhuma tela.
export type StatusContrato = "RASCUNHO" | "PENDENTE_ASSINATURA" | "ATIVO" | "VENCIDO" | "CANCELADO" | "RENOVADO";
export const STATUS_CONTRATO_LABEL: Record<StatusContrato, string> = {
  RASCUNHO: "Rascunho", PENDENTE_ASSINATURA: "Pendente de Assinatura", ATIVO: "Ativo",
  VENCIDO: "Vencido", CANCELADO: "Cancelado", RENOVADO: "Renovado (substituído)",
};

export interface Contrato {
  id: string;
  tenantId: string;
  status: StatusContrato;
  titulo: string;
  tipoContrato: TipoContrato;
  numeroContrato?: string;
  categoria?: string;
  responsavel?: string;
  contratanteNome: string;
  contratadoNome: string;
  cpfCnpj?: string;
  telefone?: string;
  email?: string;
  dataInicial: string;
  dataFinal: string;
  renovacaoAutomatica: boolean;
  valorContratual?: number;
  periodicidade?: string;
  observacoes?: string;
  vinculacao: Vinculacao;
  vinculoNome?: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  criadoEm: string;
}

function contratoFromApi(row: any): Contrato {
  return {
    id: row.id, tenantId: row.tenantId ?? "", status: row.status ?? "RASCUNHO", titulo: row.title, tipoContrato: row.contractType,
    numeroContrato: row.numeroContrato ?? undefined, categoria: row.categoria ?? undefined, responsavel: row.responsavel ?? undefined,
    contratanteNome: row.contratanteNome ?? "", contratadoNome: row.contratadoNome,
    cpfCnpj: row.cpfCnpj ?? undefined, telefone: row.telefone ?? undefined, email: row.email ?? undefined,
    dataInicial: row.startsAt ? String(row.startsAt).slice(0, 10) : "", dataFinal: row.expiresAt ? String(row.expiresAt).slice(0, 10) : "",
    renovacaoAutomatica: !!row.renovacaoAutomatica,
    valorContratual: row.contractValue != null ? Number(row.contractValue) : undefined, periodicidade: row.periodicidade ?? undefined,
    observacoes: row.notes ?? undefined,
    vinculacao: row.vinculacao ?? "Matriz", vinculoNome: row.vinculoNome ?? undefined,
    arquivo: row.arquivoBase64 ?? null, arquivoNome: row.arquivoNome ?? null,
    criadoEm: row.createdAt,
  };
}

function contratoToApi(payload: Partial<Contrato>): Record<string, unknown> {
  return {
    title: payload.titulo, contractType: payload.tipoContrato,
    numeroContrato: payload.numeroContrato, categoria: payload.categoria, responsavel: payload.responsavel,
    contratanteNome: payload.contratanteNome, contratadoNome: payload.contratadoNome,
    cpfCnpj: payload.cpfCnpj, telefone: payload.telefone, email: payload.email,
    startsAt: payload.dataInicial, expiresAt: payload.dataFinal, renovacaoAutomatica: payload.renovacaoAutomatica,
    contractValue: payload.valorContratual, periodicidade: payload.periodicidade,
    notes: payload.observacoes, vinculacao: payload.vinculacao, vinculoNome: payload.vinculoNome,
    arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
  };
}

export const contratosService = {
  async list(tenantId?: string): Promise<Contrato[]> {
    const { data } = await api.get("/contracts", { params: { tenantId } });
    return (data.data ?? []).map(contratoFromApi);
  },
  async create(payload: Omit<Contrato, "id" | "criadoEm" | "status">): Promise<Contrato> {
    const { data } = await api.post("/contracts", { ...contratoToApi(payload), tenantId: payload.tenantId, status: "ATIVO" });
    return contratoFromApi(data.data);
  },
  async update(id: string, payload: Partial<Contrato>): Promise<Contrato | null> {
    const { data } = await api.patch(`/contracts/${id}`, contratoToApi(payload));
    return contratoFromApi(data.data);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/contracts/${id}`);
  },
  // Ciclo de vida real do contrato — endpoints já existiam no backend
  // (RBAC + auditoria reais), nunca eram consumidos por nenhuma tela.
  async sign(id: string): Promise<Contrato> {
    const { data } = await api.patch(`/contracts/${id}/sign`);
    return contratoFromApi(data.data);
  },
  async renew(id: string, novaDataFinal: string): Promise<Contrato> {
    const { data } = await api.post(`/contracts/${id}/renew`, { expiresAt: novaDataFinal });
    return contratoFromApi(data.data);
  },
  async updateStatus(id: string, status: StatusContrato): Promise<Contrato> {
    const { data } = await api.patch(`/contracts/${id}/status`, { status });
    return contratoFromApi(data.data);
  },
  // Rede toda (MASTER_ADMIN/SUPER_ADMIN/FINANCIAL_ADMIN) — endpoint real que
  // nunca tinha consumo nenhum na UI.
  async expiring(days = 30): Promise<Contrato[]> {
    const { data } = await api.get("/contracts/expiring", { params: { days } });
    return (data.data ?? []).map(contratoFromApi);
  },
};

/* ─── Licenças ────────────────────────────────────────────────────────────── */

export interface Licenca {
  id: string;
  tenantId: string;
  nome: string;
  tipo: string;
  orgaoEmissor: string;
  numeroDocumento?: string;
  cidade: string;
  estado: string;
  vinculacao: "Matriz" | "Franquia";
  dataEmissao: string;
  dataValidade: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  criadoEm: string;
}

function licencaFromApi(row: JuridicoDocumentoRow): Licenca {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, nome: row.titulo, tipo: (m.tipo as string) ?? "",
    orgaoEmissor: (m.orgaoEmissor as string) ?? "", numeroDocumento: m.numeroDocumento as string | undefined,
    cidade: (m.cidade as string) ?? "", estado: (m.estado as string) ?? "",
    vinculacao: (m.vinculacao as "Matriz" | "Franquia") ?? "Matriz",
    dataEmissao: (m.dataEmissao as string) ?? "", dataValidade: (m.dataValidade as string) ?? "",
    arquivo: row.arquivoBase64, arquivoNome: row.arquivoNome, criadoEm: row.createdAt,
  };
}

export const licencasService = {
  async list(tenantId?: string): Promise<Licenca[]> {
    const rows = await listarJuridicoDocumentos("LICENCA", tenantId);
    return rows.map(licencaFromApi);
  },
  async create(payload: Omit<Licenca, "id" | "criadoEm">): Promise<Licenca> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "LICENCA", titulo: payload.nome,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: {
        tipo: payload.tipo, orgaoEmissor: payload.orgaoEmissor, numeroDocumento: payload.numeroDocumento,
        cidade: payload.cidade, estado: payload.estado, vinculacao: payload.vinculacao,
        dataEmissao: payload.dataEmissao, dataValidade: payload.dataValidade,
      },
    });
    return licencaFromApi(row);
  },
  async update(id: string, payload: Partial<Licenca>): Promise<Licenca | null> {
    const row = await atualizarJuridicoDocumento(id, {
      titulo: payload.nome, arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: {
        tipo: payload.tipo, orgaoEmissor: payload.orgaoEmissor, numeroDocumento: payload.numeroDocumento,
        cidade: payload.cidade, estado: payload.estado, vinculacao: payload.vinculacao,
        dataEmissao: payload.dataEmissao, dataValidade: payload.dataValidade,
      },
    });
    return licencaFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
  },
};

/* ─── Autorizações ────────────────────────────────────────────────────────── */

export interface Autorizacao {
  id: string;
  tenantId: string;
  nome: string;
  numero?: string;
  orgaoEmissor: string;
  validade: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  criadoEm: string;
}

function autorizacaoFromApi(row: JuridicoDocumentoRow): Autorizacao {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, nome: row.titulo,
    numero: m.numero as string | undefined, orgaoEmissor: (m.orgaoEmissor as string) ?? "",
    validade: (m.validade as string) ?? "", arquivo: row.arquivoBase64, arquivoNome: row.arquivoNome, criadoEm: row.createdAt,
  };
}

export const autorizacoesService = {
  async list(tenantId?: string): Promise<Autorizacao[]> {
    const rows = await listarJuridicoDocumentos("AUTORIZACAO", tenantId);
    return rows.map(autorizacaoFromApi);
  },
  async create(payload: Omit<Autorizacao, "id" | "criadoEm">): Promise<Autorizacao> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "AUTORIZACAO", titulo: payload.nome,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: { numero: payload.numero, orgaoEmissor: payload.orgaoEmissor, validade: payload.validade },
    });
    return autorizacaoFromApi(row);
  },
  async update(id: string, payload: Partial<Autorizacao>): Promise<Autorizacao | null> {
    const row = await atualizarJuridicoDocumento(id, {
      titulo: payload.nome, arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: { numero: payload.numero, orgaoEmissor: payload.orgaoEmissor, validade: payload.validade },
    });
    return autorizacaoFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
  },
};

/* ─── Assinaturas ─────────────────────────────────────────────────────────
   Checklist de status de assinatura — NÃO é um motor de assinatura eletrônica
   embutido (sem integração com Clicksign/D4Sign/DocuSign; nada é "enviado"
   pela plataforma). Decisão registrada na auditoria Enterprise Platinum
   (2026-09): nenhum doc/ do produto especifica assinatura eletrônica como
   requisito, e a integração real exigiria criar conta em provedor pago de
   terceiro — fora da alçada de execução autônoma. Escopo atual (rastreio
   manual de status) é considerado completo e íntegro para o que está
   contratado hoje; reavaliar apenas mediante decisão comercial explícita. */

export type StatusAssinatura = "AGUARDANDO" | "ASSINADO" | "RECUSADO" | "CANCELADO";

export interface Assinatura {
  id: string;
  tenantId: string;
  documentoNome: string;
  assinanteNome: string;
  assinanteEmail: string;
  dataEnvio: string;
  validade?: string;
  status: StatusAssinatura;
  criadoEm: string;
}

function assinaturaFromApi(row: JuridicoDocumentoRow): Assinatura {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, documentoNome: row.titulo,
    assinanteNome: (m.assinanteNome as string) ?? "", assinanteEmail: (m.assinanteEmail as string) ?? "",
    dataEnvio: (m.dataEnvio as string) ?? "", validade: m.validade as string | undefined,
    status: (row.status as StatusAssinatura) ?? "AGUARDANDO", criadoEm: row.createdAt,
  };
}

export const assinaturasService = {
  async list(tenantId?: string): Promise<Assinatura[]> {
    const rows = await listarJuridicoDocumentos("ASSINATURA", tenantId);
    return rows.map(assinaturaFromApi);
  },
  async create(payload: Omit<Assinatura, "id" | "criadoEm">): Promise<Assinatura> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "ASSINATURA", titulo: payload.documentoNome, status: payload.status,
      metadata: { assinanteNome: payload.assinanteNome, assinanteEmail: payload.assinanteEmail, dataEnvio: payload.dataEnvio, validade: payload.validade },
    });
    return assinaturaFromApi(row);
  },
  async updateStatus(id: string, status: StatusAssinatura): Promise<Assinatura | null> {
    const row = await atualizarJuridicoDocumento(id, { status });
    return assinaturaFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
  },
};

/* ─── Documentos Jurídicos ────────────────────────────────────────────────── */

export const CATEGORIAS_DOCUMENTO_JURIDICO = ["Contratos", "Licenças", "Autorizações", "Atas", "Certidões", "Regulamentos", "Processos", "Outros"] as const;
export type CategoriaDocumentoJuridico = string;

export interface DocumentoJuridico {
  id: string;
  tenantId: string;
  titulo: string;
  categoria: CategoriaDocumentoJuridico;
  arquivo: string;
  arquivoNome: string;
  data: string;
  responsavel?: string;
  observacoes?: string;
  criadoEm: string;
}

function documentoJuridicoFromApi(row: JuridicoDocumentoRow): DocumentoJuridico {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, titulo: row.titulo, categoria: (m.categoria as string) ?? "Outros",
    arquivo: row.arquivoBase64 ?? "", arquivoNome: row.arquivoNome ?? "", data: (m.data as string) ?? "",
    responsavel: m.responsavel as string | undefined, observacoes: m.observacoes as string | undefined, criadoEm: row.createdAt,
  };
}

export const documentosJuridicosService = {
  async list(tenantId?: string): Promise<DocumentoJuridico[]> {
    const rows = await listarJuridicoDocumentos("DOCUMENTO", tenantId);
    return rows.map(documentoJuridicoFromApi).sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async create(payload: Omit<DocumentoJuridico, "id" | "criadoEm">): Promise<DocumentoJuridico> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "DOCUMENTO", titulo: payload.titulo,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: { categoria: payload.categoria, data: payload.data, responsavel: payload.responsavel, observacoes: payload.observacoes },
    });
    return documentoJuridicoFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
  },
};

/* ─── Procurações ─────────────────────────────────────────────────────────── */

export interface Procuracao {
  id: string;
  tenantId: string;
  titulo: string;
  outorgante: string;
  outorgado: string;
  dataInicial: string;
  dataFinal: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  criadoEm: string;
}

function procuracaoFromApi(row: JuridicoDocumentoRow): Procuracao {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, titulo: row.titulo,
    outorgante: (m.outorgante as string) ?? "", outorgado: (m.outorgado as string) ?? "",
    dataInicial: (m.dataInicial as string) ?? "", dataFinal: (m.dataFinal as string) ?? "",
    arquivo: row.arquivoBase64, arquivoNome: row.arquivoNome, criadoEm: row.createdAt,
  };
}

export const procuracoesService = {
  async list(tenantId?: string): Promise<Procuracao[]> {
    const rows = await listarJuridicoDocumentos("PROCURACAO", tenantId);
    return rows.map(procuracaoFromApi);
  },
  async create(payload: Omit<Procuracao, "id" | "criadoEm">): Promise<Procuracao> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "PROCURACAO", titulo: payload.titulo,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: { outorgante: payload.outorgante, outorgado: payload.outorgado, dataInicial: payload.dataInicial, dataFinal: payload.dataFinal },
    });
    return procuracaoFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
  },
};

/* ─── Termos e Políticas (com histórico de versões) ──────────────────────── */

// "Política de Segurança" entrou junto com a tela "Sobre o TechDriver" do app
// do motorista, que lista exatamente Termos de Uso / Privacidade / Segurança /
// LGPD — os quatro precisam existir aqui para serem publicáveis.
export const TIPOS_TERMO = [
  "Termos de Uso", "Política de Privacidade", "Política de Segurança", "LGPD",
  "Política de Motoristas", "Política de Passageiros", "Política de Cancelamento",
  "Outros Regulamentos",
] as const;
export type TipoTermo = typeof TIPOS_TERMO[number];

export interface TermoPolitica {
  id: string;
  tenantId: string;
  tipo: TipoTermo;
  versao: string;
  data: string;
  responsavel: string;
  arquivo?: string | null;
  arquivoNome?: string | null;
  /** Texto integral. É o que o app do motorista consegue renderizar na tela de
   *  leitura — um PDF em base64 (`arquivo`) serve para o acervo jurídico, mas
   *  não é exibível dentro do aplicativo. */
  conteudo?: string | null;
  ativo: boolean;
  criadoEm: string;
}

function termoFromApi(row: JuridicoDocumentoRow): TermoPolitica {
  const m = row.metadata ?? {};
  return {
    id: row.id, tenantId: row.tenantId, tipo: (m.tipoTermo as TipoTermo) ?? "Outros Regulamentos",
    versao: (m.versao as string) ?? "", data: (m.data as string) ?? "", responsavel: (m.responsavel as string) ?? "",
    arquivo: row.arquivoBase64, arquivoNome: row.arquivoNome, conteudo: (m.conteudo as string) ?? null,
    ativo: row.ativo, criadoEm: row.createdAt,
  };
}

export const termosPoliticasService = {
  async list(tenantId?: string): Promise<TermoPolitica[]> {
    const rows = await listarJuridicoDocumentos("TERMO", tenantId);
    return rows.map(termoFromApi).sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
  /** Cada nova versão é um registro novo — nunca sobrescreve o histórico. Se marcada
   *  como ativa, o backend desativa automaticamente as versões anteriores do mesmo tipo. */
  async create(payload: Omit<TermoPolitica, "id" | "criadoEm">): Promise<TermoPolitica> {
    const row = await criarJuridicoDocumento({
      tenantId: payload.tenantId, tipo: "TERMO", titulo: payload.tipo, ativo: payload.ativo,
      arquivoBase64: payload.arquivo, arquivoNome: payload.arquivoNome,
      metadata: {
        tipoTermo: payload.tipo, versao: payload.versao, data: payload.data,
        responsavel: payload.responsavel, conteudo: payload.conteudo ?? null,
      },
    });
    return termoFromApi(row);
  },
  async remove(id: string): Promise<void> {
    await removerJuridicoDocumento(id);
  },
};

/* ─── Configurações do módulo ────────────────────────────────────────────── */
// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// esta tela era 100% localStorage, sem RBAC, sem multi-tenant, sem efeito
// nenhum em calcularStatusVencimento(). Agora real: backend/src/juridico-documentos
// (GET/PATCH /juridico-configuracoes, por tenant) — e a janela de alerta
// configurada aqui passa a valer de verdade (ver useJanelaVencimentoDias).

export interface ConfiguracoesJuridico {
  alerta90Dias: boolean;
  alerta60Dias: boolean;
  alerta30Dias: boolean;
  alerta15Dias: boolean;
  alerta7Dias: boolean;
  uploadTamanhoMaximoMb: number;
  uploadTiposPermitidos: string;
  retencaoArquivosDias: number;
}

function configFromApi(row: any): ConfiguracoesJuridico {
  return {
    alerta90Dias: row.alerta90Dias, alerta60Dias: row.alerta60Dias, alerta30Dias: row.alerta30Dias,
    alerta15Dias: row.alerta15Dias, alerta7Dias: row.alerta7Dias,
    uploadTamanhoMaximoMb: row.uploadTamanhoMaximoMb, uploadTiposPermitidos: row.uploadTiposPermitidos,
    retencaoArquivosDias: row.retencaoArquivosDias,
  };
}

export const configuracoesJuridicoService = {
  async get(tenantId: string): Promise<ConfiguracoesJuridico> {
    const { data } = await api.get("/juridico-configuracoes", { params: { tenantId } });
    return configFromApi(data.data);
  },
  async update(tenantId: string, payload: Partial<ConfiguracoesJuridico>): Promise<ConfiguracoesJuridico> {
    const { data } = await api.patch("/juridico-configuracoes", payload, { params: { tenantId } });
    return configFromApi(data.data);
  },
  // Janela real usada por calcularStatusVencimento — a mais ampla das
  // habilitadas (mesmo cálculo do backend, exposto aqui pra telas que já têm
  // a config carregada e não precisam de outra chamada de API).
  janelaVencimentoDias(cfg: ConfiguracoesJuridico): number {
    if (cfg.alerta90Dias) return 90;
    if (cfg.alerta60Dias) return 60;
    if (cfg.alerta30Dias) return 30;
    if (cfg.alerta15Dias) return 15;
    if (cfg.alerta7Dias) return 7;
    return 0;
  },
};
