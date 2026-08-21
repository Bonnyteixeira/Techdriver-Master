// Módulo Segurança/Risco — real (backend/src/security). Central de
// Ocorrências, Gestão de Incidentes, Monitoramento de Risco (overlay sobre
// motoristas/passageiros/veículos reais), Central de Fraudes, Bloqueios,
// Botões de Pânico, Áreas de Risco e Regras de Segurança por tenant.
// Auditoria usa AuditLogsService real (resource: 'security').
import api from "./api";

function num(v: unknown): number {
  return v == null ? 0 : Number(v);
}
function numOrNull(v: unknown): number | null {
  return v == null ? null : Number(v);
}

/* ─── Auditoria (real, /audit-logs) ─────────────────────────────────────── */

export interface LogAuditoriaSeguranca {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

/** Registra uma advertência informal (sem mudança de status no cadastro real). */
export function advertirAlvo(tenantId: string, _autor: string, modulo: string, registroAfetado: string): void {
  void api.post(`/security/${tenantId}/warnings`, { modulo, registroAfetado }).catch(() => {});
}

const ACAO_LABEL_FIXA: Record<string, string> = {
  SECURITY_OCORRENCIA_CRIACAO: "Criação de Ocorrência",
  SECURITY_INCIDENTE_CRIACAO: "Criação de Incidente",
  SECURITY_FRAUDE_CRIACAO: "Registro de Fraude",
  SECURITY_DESBLOQUEIO: "Desbloqueio",
  SECURITY_PANICO_ACIONADO: "Botão de Pânico Acionado",
  SECURITY_PANICO_RECONHECIDO: "Pânico Reconhecido",
  SECURITY_PANICO_ENCERRADO: "Pânico Encerrado",
  SECURITY_AREA_RISCO_CRIACAO: "Cadastro de Área de Risco",
  SECURITY_AREA_RISCO_EDICAO: "Alteração de Área de Risco",
  SECURITY_AREA_RISCO_EXCLUSAO: "Exclusão de Área de Risco",
  SECURITY_REGRAS_EDICAO: "Atualização de Regras de Segurança",
};

function labelDaAcao(action: string): string {
  if (ACAO_LABEL_FIXA[action]) return ACAO_LABEL_FIXA[action];
  if (action.startsWith("SECURITY_ADVERTENCIA_")) return "Advertência registrada";
  if (action.startsWith("SECURITY_OCORRENCIA_STATUS_")) return `Status alterado para ${action.replace("SECURITY_OCORRENCIA_STATUS_", "")}`;
  if (action.startsWith("SECURITY_INCIDENTE_ETAPA_")) return `Incidente avançou para ${action.replace("SECURITY_INCIDENTE_ETAPA_", "")}`;
  if (action.startsWith("SECURITY_FRAUDE_STATUS_")) return `Fraude marcada como ${action.replace("SECURITY_FRAUDE_STATUS_", "")}`;
  if (action.startsWith("SECURITY_BLOQUEIO_")) return `Bloqueio (${action.replace("SECURITY_BLOQUEIO_", "")})`;
  if (action.startsWith("SECURITY_MONITORAMENTO_INICIO_")) return `Iniciou monitoramento — ${action.replace("SECURITY_MONITORAMENTO_INICIO_", "")}`;
  if (action.startsWith("SECURITY_MONITORAMENTO_FIM_")) return `Encerrou monitoramento — ${action.replace("SECURITY_MONITORAMENTO_FIM_", "")}`;
  return action;
}

const MODULO_POR_PREFIXO: [string, string][] = [
  ["SECURITY_OCORRENCIA", "Central de Ocorrências"],
  ["SECURITY_INCIDENTE", "Gestão de Incidentes"],
  ["SECURITY_MONITORAMENTO", "Monitoramento de Risco"],
  ["SECURITY_FRAUDE", "Central de Fraudes"],
  ["SECURITY_BLOQUEIO", "Bloqueios"],
  ["SECURITY_DESBLOQUEIO", "Bloqueios"],
  ["SECURITY_PANICO", "Botões de Pânico"],
  ["SECURITY_AREA_RISCO", "Áreas de Risco"],
  ["SECURITY_REGRAS", "Regras de Segurança"],
  ["SECURITY_ADVERTENCIA", "Advertências"],
];

export const auditoriaSegurancaService = {
  async list(tenantId?: string): Promise<LogAuditoriaSeguranca[]> {
    const { data } = await api.get("/audit-logs", { params: { tenantId, limit: 200 } });
    return (data.data ?? [])
      .filter((l: any) => l.resource === "security")
      .map((l: any) => ({
        id: l.id, tenantId: l.tenantId ?? "", autor: l.userId ?? "—",
        acao: labelDaAcao(l.action),
        modulo: MODULO_POR_PREFIXO.find(([p]) => l.action.startsWith(p))?.[1] ?? "Segurança",
        registroAfetado: l.resourceId ?? "—",
        dataHora: l.createdAt,
      }));
  },
};

/* ─── Central de Ocorrências ────────────────────────────────────────────── */

export type TipoOcorrencia =
  | "ASSALTO" | "TENTATIVA_ASSALTO" | "AMEACA" | "AGRESSAO" | "ACIDENTE" | "FURTO"
  | "ROUBO" | "DANO_VEICULO" | "PROBLEMA_PASSAGEIRO" | "PROBLEMA_MOTORISTA" | "FRAUDE" | "OUTROS";

export const TIPOS_OCORRENCIA: { value: TipoOcorrencia; label: string }[] = [
  { value: "ASSALTO", label: "Assalto" },
  { value: "TENTATIVA_ASSALTO", label: "Tentativa de Assalto" },
  { value: "AMEACA", label: "Ameaça" },
  { value: "AGRESSAO", label: "Agressão" },
  { value: "ACIDENTE", label: "Acidente" },
  { value: "FURTO", label: "Furto" },
  { value: "ROUBO", label: "Roubo" },
  { value: "DANO_VEICULO", label: "Dano ao Veículo" },
  { value: "PROBLEMA_PASSAGEIRO", label: "Problema com Passageiro" },
  { value: "PROBLEMA_MOTORISTA", label: "Problema com Motorista" },
  { value: "FRAUDE", label: "Fraude" },
  { value: "OUTROS", label: "Outros" },
];

export type StatusOcorrencia = "ABERTA" | "EM_ANALISE" | "EM_TRATATIVA" | "RESOLVIDA" | "ARQUIVADA";

export interface OcorrenciaAnexos {
  fotos: string[];
  audios: string[];
  documentos: string[];
  boletimOcorrencia: string | null;
  videos: string[];
}

export interface Ocorrencia {
  id: string;
  numero: string;
  tenantId: string;
  tipo: TipoOcorrencia;
  data: string;
  hora: string;
  cidade: string;
  bairro: string;
  endereco: string;
  corridaId: string | null;
  motoristaId: string | null;
  passageiroId: string | null;
  categoriaCorrida: string;
  lat: number | null;
  lng: number | null;
  resumo: string;
  descricao: string;
  providencias: string;
  observacoes: string;
  anexos: OcorrenciaAnexos;
  status: StatusOcorrencia;
  createdAt: string;
  updatedAt: string;
}

function ocorrenciaFromApi(row: any): Ocorrencia {
  return { ...row, lat: numOrNull(row.lat), lng: numOrNull(row.lng) };
}

export const ocorrenciasService = {
  async list(tenantId?: string): Promise<Ocorrencia[]> {
    const { data } = await api.get("/security/occurrences", { params: { tenantId } });
    return (data.data ?? []).map(ocorrenciaFromApi);
  },
  async create(payload: Omit<Ocorrencia, "id" | "numero" | "createdAt" | "updatedAt">, _autor: string): Promise<Ocorrencia> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/security/${tenantId}/occurrences`, body);
    return ocorrenciaFromApi(data.data);
  },
  async updateStatus(id: string, status: StatusOcorrencia, _autor: string): Promise<Ocorrencia | null> {
    const { data } = await api.patch(`/security/occurrences/${id}/status`, { status });
    return ocorrenciaFromApi(data.data);
  },
};

/* ─── Gestão de Incidentes ──────────────────────────────────────────────── */

export type NivelRisco = "BAIXO" | "MEDIO" | "ALTO" | "CRITICO";

export const NIVEIS_RISCO: { value: NivelRisco; label: string }[] = [
  { value: "BAIXO", label: "Baixo" },
  { value: "MEDIO", label: "Médio" },
  { value: "ALTO", label: "Alto" },
  { value: "CRITICO", label: "Crítico" },
];

export type EtapaIncidente = "REGISTRO" | "ANALISE" | "INVESTIGACAO" | "CONCLUSAO" | "ARQUIVAMENTO";

export const ETAPAS_INCIDENTE: { value: EtapaIncidente; label: string }[] = [
  { value: "REGISTRO", label: "Registro" },
  { value: "ANALISE", label: "Análise" },
  { value: "INVESTIGACAO", label: "Investigação" },
  { value: "CONCLUSAO", label: "Conclusão" },
  { value: "ARQUIVAMENTO", label: "Arquivamento" },
];

export interface Incidente {
  id: string;
  tenantId: string;
  titulo: string;
  ocorrenciaId: string | null;
  classificacao: NivelRisco;
  etapa: EtapaIncidente;
  descricao: string;
  responsavel: string;
  createdAt: string;
  updatedAt: string;
}

export const incidentesService = {
  async list(tenantId?: string): Promise<Incidente[]> {
    const { data } = await api.get("/security/incidents", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<Incidente, "id" | "createdAt" | "updatedAt">, _autor: string): Promise<Incidente> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/security/${tenantId}/incidents`, body);
    return data.data;
  },
  async avancarEtapa(id: string, etapa: EtapaIncidente, _autor: string): Promise<Incidente | null> {
    const { data } = await api.patch(`/security/incidents/${id}/etapa`, { etapa });
    return data.data;
  },
};

/* ─── Monitoramento de risco (Motoristas / Passageiros / Veículos) ──────── */
// Overlay leve: guarda apenas o que não existe nos cadastros reais
// (monitoramento manual + observações). Contadores de reclamações,
// cancelamentos, ocorrências, fraudes e bloqueios são derivados cruzando
// com ocorrenciasService/fraudesService/bloqueiosService pelo alvoId.

export type AlvoRisco = "MOTORISTA" | "PASSAGEIRO" | "VEICULO";

export interface RiscoOverlay {
  id: string;
  tenantId: string;
  alvoTipo: AlvoRisco;
  alvoId: string;
  monitorando: boolean;
  observacoes: string;
  atualizadoEm: string;
}

export const riscoOverlayService = {
  async list(alvoTipo: AlvoRisco, tenantId?: string): Promise<RiscoOverlay[]> {
    const { data } = await api.get("/security/risk-overlay", { params: { alvoTipo, tenantId } });
    return data.data ?? [];
  },
  async setMonitorando(alvoTipo: AlvoRisco, alvoId: string, tenantId: string, monitorando: boolean, _autor: string): Promise<RiscoOverlay> {
    const { data } = await api.patch(`/security/risk-overlay/${alvoTipo}/${alvoId}`, { tenantId, monitorando });
    return data.data;
  },
};

/* ─── Central de Fraudes ────────────────────────────────────────────────── */

export type TipoFraude =
  | "DOCUMENTOS_DUPLICADOS" | "CNH_DUPLICADA" | "CONTAS_DUPLICADAS" | "PIX_SUSPEITO"
  | "CORRIDA_SUSPEITA" | "PAGAMENTO_SUSPEITO" | "CUPOM_INDEVIDO" | "FRAUDE_OPERACIONAL";

export const TIPOS_FRAUDE: { value: TipoFraude; label: string }[] = [
  { value: "DOCUMENTOS_DUPLICADOS", label: "Documentos Duplicados" },
  { value: "CNH_DUPLICADA", label: "CNHs Duplicadas" },
  { value: "CONTAS_DUPLICADAS", label: "Contas Duplicadas" },
  { value: "PIX_SUSPEITO", label: "PIX Suspeito" },
  { value: "CORRIDA_SUSPEITA", label: "Corrida Suspeita" },
  { value: "PAGAMENTO_SUSPEITO", label: "Pagamento Suspeito" },
  { value: "CUPOM_INDEVIDO", label: "Cupom Indevido" },
  { value: "FRAUDE_OPERACIONAL", label: "Fraude Operacional" },
];

export type StatusFraude = "ABERTA" | "EM_ANALISE" | "CONFIRMADA" | "DESCARTADA";

export interface Fraude {
  id: string;
  tenantId: string;
  tipo: TipoFraude;
  nivelRisco: NivelRisco;
  status: StatusFraude;
  alvoTipo: AlvoRisco | "OPERACIONAL";
  alvoId: string | null;
  alvoNome: string;
  descricao: string;
  detectadoEm: string;
  createdAt: string;
}

export const fraudesService = {
  async list(tenantId?: string): Promise<Fraude[]> {
    const { data } = await api.get("/security/frauds", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<Fraude, "id" | "createdAt">, _autor: string): Promise<Fraude> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/security/${tenantId}/frauds`, body);
    return data.data;
  },
  async updateStatus(id: string, status: StatusFraude, _autor: string): Promise<Fraude | null> {
    const { data } = await api.patch(`/security/frauds/${id}/status`, { status });
    return data.data;
  },
};

/* ─── Bloqueios (central única) ─────────────────────────────────────────── */

export type AlvoBloqueio = "MOTORISTA" | "PASSAGEIRO" | "VEICULO" | "CATEGORIA" | "USUARIO_INTERNO";

export const ALVOS_BLOQUEIO: { value: AlvoBloqueio; label: string }[] = [
  { value: "MOTORISTA", label: "Motorista" },
  { value: "PASSAGEIRO", label: "Passageiro" },
  { value: "VEICULO", label: "Veículo" },
  { value: "CATEGORIA", label: "Categoria" },
  { value: "USUARIO_INTERNO", label: "Usuário Interno" },
];

export type MotivoBloqueio = "FRAUDE" | "SEGURANCA" | "DOCUMENTACAO" | "INADIMPLENCIA" | "OCORRENCIA_GRAVE" | "DECISAO_ADMINISTRATIVA";

export const MOTIVOS_BLOQUEIO: { value: MotivoBloqueio; label: string }[] = [
  { value: "FRAUDE", label: "Fraude" },
  { value: "SEGURANCA", label: "Segurança" },
  { value: "DOCUMENTACAO", label: "Documentação" },
  { value: "INADIMPLENCIA", label: "Inadimplência" },
  { value: "OCORRENCIA_GRAVE", label: "Ocorrência Grave" },
  { value: "DECISAO_ADMINISTRATIVA", label: "Decisão Administrativa" },
];

export interface Bloqueio {
  id: string;
  tenantId: string;
  alvoTipo: AlvoBloqueio;
  alvoId: string;
  alvoNome: string;
  motivo: MotivoBloqueio;
  observacoes: string;
  ativo: boolean;
  criadoPor: string;
  criadoEm: string;
  encerradoEm: string | null;
}

export const bloqueiosService = {
  async list(tenantId?: string): Promise<Bloqueio[]> {
    const { data } = await api.get("/security/blocks", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<Bloqueio, "id" | "ativo" | "criadoEm" | "encerradoEm">): Promise<Bloqueio> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/security/${tenantId}/blocks`, body);
    return data.data;
  },
  async desbloquear(id: string, _autor: string): Promise<Bloqueio | null> {
    const { data } = await api.patch(`/security/blocks/${id}/desbloquear`);
    return data.data;
  },
};

/* ─── Botões de Pânico ──────────────────────────────────────────────────── */

export type StatusPanico = "ATIVO" | "RECONHECIDO" | "ENCERRADO";

export interface PanicoEvento {
  id: string;
  tenantId: string;
  motoristaId: string;
  motoristaNome: string;
  corridaId: string | null;
  lat: number;
  lng: number;
  dataHora: string;
  status: StatusPanico;
  observacoes: string;
  reconhecidoPor: string | null;
  reconhecidoEm: string | null;
}

function panicoFromApi(row: any): PanicoEvento {
  return { ...row, lat: num(row.lat), lng: num(row.lng) };
}

export const panicoService = {
  async list(tenantId?: string): Promise<PanicoEvento[]> {
    const { data } = await api.get("/security/panic", { params: { tenantId } });
    return (data.data ?? []).map(panicoFromApi);
  },
  async acionar(payload: Omit<PanicoEvento, "id" | "status" | "reconhecidoPor" | "reconhecidoEm">): Promise<PanicoEvento> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/security/${tenantId}/panic`, body);
    return panicoFromApi(data.data);
  },
  async reconhecer(id: string, _autor: string): Promise<PanicoEvento | null> {
    const { data } = await api.patch(`/security/panic/${id}/reconhecer`);
    return panicoFromApi(data.data);
  },
  async encerrar(id: string, _autor: string): Promise<PanicoEvento | null> {
    const { data } = await api.patch(`/security/panic/${id}/encerrar`);
    return panicoFromApi(data.data);
  },
};

/* ─── Áreas de Risco ─────────────────────────────────────────────────────── */

export interface AcoesAreaRisco {
  avisarMotorista: boolean;
  avisarPassageiro: boolean;
  exigirPin: boolean;
  exigirCodigoEmbarque: boolean;
  exigirConfirmacaoExtra: boolean;
  bloquearCorridas: boolean;
  monitorarAutomaticamente: boolean;
}

export const ACOES_AREA_RISCO_PADRAO: AcoesAreaRisco = {
  avisarMotorista: true, avisarPassageiro: true, exigirPin: false, exigirCodigoEmbarque: false,
  exigirConfirmacaoExtra: false, bloquearCorridas: false, monitorarAutomaticamente: true,
};

export interface AreaRisco {
  id: string;
  tenantId: string;
  nome: string;
  cidade: string;
  estado: string;
  bairro: string;
  descricao: string;
  nivel: NivelRisco;
  centroLat: number;
  centroLng: number;
  raioMetros: number;
  acoes: AcoesAreaRisco;
  ativo: boolean;
  createdAt: string;
}

function areaRiscoFromApi(row: any): AreaRisco {
  return { ...row, centroLat: num(row.centroLat), centroLng: num(row.centroLng) };
}

export const areasRiscoService = {
  async list(tenantId?: string): Promise<AreaRisco[]> {
    const { data } = await api.get("/security/risk-areas", { params: { tenantId } });
    return (data.data ?? []).map(areaRiscoFromApi);
  },
  async create(payload: Omit<AreaRisco, "id" | "ativo" | "createdAt">, _autor: string): Promise<AreaRisco> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/security/${tenantId}/risk-areas`, body);
    return areaRiscoFromApi(data.data);
  },
  async update(id: string, payload: Partial<AreaRisco>, _autor: string): Promise<AreaRisco | null> {
    const { tenantId, ...body } = payload as any;
    const { data } = await api.patch(`/security/risk-areas/${id}`, body);
    return areaRiscoFromApi(data.data);
  },
  async remove(id: string, _autor: string): Promise<void> {
    await api.delete(`/security/risk-areas/${id}`);
  },
};

/* ─── Regras de Segurança (por tenant) ──────────────────────────────────── */

export interface RegraSeguranca {
  tenantId: string;
  exigirSelfieMotorista: boolean;
  exigirSelfiePassageiro: boolean;
  pinEmbarque: boolean;
  pinDesembarque: boolean;
  codigoSeguranca: boolean;
  limiteCorridasNoturnas: boolean;
  monitoramentoAutomatico: boolean;
  alertaAreaRisco: boolean;
  bloqueioAutomaticoFraude: boolean;
  sosTelefoneCentral: string | null;
  sosWhatsappCentral: string | null;
  sosMaxContatosEmergencia: number;
}

export type SecurityTipCategoria = "DICA" | "BOA_PRATICA" | "PROCEDIMENTO";

export interface SecurityTip {
  id: string;
  tenantId: string | null;
  titulo: string;
  conteudo: string;
  categoria: SecurityTipCategoria;
  ordem: number;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
}

export const securityTipsService = {
  async list(tenantId?: string | null): Promise<SecurityTip[]> {
    const { data } = await api.get("/security/tips", tenantId ? { params: { tenantId } } : undefined);
    return data.data ?? [];
  },
  async create(payload: { titulo: string; conteudo: string; categoria: SecurityTipCategoria; ordem?: number }, tenantId?: string | null): Promise<SecurityTip> {
    const { data } = await api.post("/security/tips", payload, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async update(id: string, payload: Partial<Pick<SecurityTip, "titulo" | "conteudo" | "categoria" | "ordem" | "ativo">>): Promise<SecurityTip> {
    const { data } = await api.patch(`/security/tips/${id}`, payload);
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/security/tips/${id}`);
  },
};

export const regrasSegurancaService = {
  async get(tenantId: string): Promise<RegraSeguranca> {
    const { data } = await api.get(`/security/rules/${tenantId}`);
    return data.data;
  },
  async update(regra: RegraSeguranca, _autor: string): Promise<RegraSeguranca> {
    const { tenantId, ...body } = regra;
    const { data } = await api.patch(`/security/rules/${tenantId}`, body);
    const { id, ...resto } = data.data;
    return resto;
  },
};
