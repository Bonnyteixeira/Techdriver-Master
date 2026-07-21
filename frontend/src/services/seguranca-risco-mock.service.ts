// Dados do módulo Segurança que ainda não têm suporte no
// backend (ocorrências, incidentes, fraudes, bloqueios unificados, botões de
// pânico, áreas de risco, regras de segurança e a auditoria do próprio
// módulo). Tudo local/localStorage, mesmo padrão já usado em Central de
// Atendimento, Cercas Geográficas e Central de Despacho — sem dados de
// demonstração pré-semeados: os registros aparecem conforme a operação usa o
// módulo, assim como acontece nos demais módulos reconstruídos.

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

/* ─── Auditoria (log central do módulo) ─────────────────────────────────── */

export interface LogAuditoriaSeguranca {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

const KEY_AUDITORIA = "techdriver-seguranca-auditoria";

function registrarAuditoria(entry: Omit<LogAuditoriaSeguranca, "id" | "dataHora">): void {
  const all = readList<LogAuditoriaSeguranca>(KEY_AUDITORIA);
  all.unshift({ ...entry, id: genId("audsec"), dataHora: new Date().toISOString() });
  writeList(KEY_AUDITORIA, all);
}

/** Registra uma advertência informal (sem mudança de status no cadastro real). */
export function advertirAlvo(tenantId: string, autor: string, modulo: string, registroAfetado: string): void {
  registrarAuditoria({ tenantId, autor, acao: "Advertência registrada", modulo, registroAfetado });
}

export const auditoriaSegurancaService = {
  async list(tenantId?: string): Promise<LogAuditoriaSeguranca[]> {
    await delay();
    const all = readList<LogAuditoriaSeguranca>(KEY_AUDITORIA);
    return (tenantId ? all.filter((l) => l.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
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

const KEY_OCORRENCIAS = "techdriver-seguranca-ocorrencias";

export const ocorrenciasService = {
  async list(tenantId?: string): Promise<Ocorrencia[]> {
    await delay();
    const all = readList<Ocorrencia>(KEY_OCORRENCIAS);
    return (tenantId ? all.filter((o) => o.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Ocorrencia, "id" | "numero" | "createdAt" | "updatedAt">, autor: string): Promise<Ocorrencia> {
    await delay();
    const all = readList<Ocorrencia>(KEY_OCORRENCIAS);
    const numero = `OC-${new Date().getFullYear()}-${String(all.length + 1).padStart(5, "0")}`;
    const agora = new Date().toISOString();
    const nova: Ocorrencia = { ...payload, id: genId("ocorr"), numero, createdAt: agora, updatedAt: agora };
    all.unshift(nova);
    writeList(KEY_OCORRENCIAS, all);
    registrarAuditoria({ tenantId: nova.tenantId, autor, acao: "Criação de Ocorrência", modulo: "Central de Ocorrências", registroAfetado: nova.numero });
    return nova;
  },
  async updateStatus(id: string, status: StatusOcorrencia, autor: string): Promise<Ocorrencia | null> {
    await delay();
    const all = readList<Ocorrencia>(KEY_OCORRENCIAS);
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status, updatedAt: new Date().toISOString() };
    writeList(KEY_OCORRENCIAS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Status alterado para ${status}`, modulo: "Central de Ocorrências", registroAfetado: all[idx].numero });
    return all[idx];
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

const KEY_INCIDENTES = "techdriver-seguranca-incidentes";

export const incidentesService = {
  async list(tenantId?: string): Promise<Incidente[]> {
    await delay();
    const all = readList<Incidente>(KEY_INCIDENTES);
    return (tenantId ? all.filter((i) => i.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Incidente, "id" | "createdAt" | "updatedAt">, autor: string): Promise<Incidente> {
    await delay();
    const agora = new Date().toISOString();
    const novo: Incidente = { ...payload, id: genId("incid"), createdAt: agora, updatedAt: agora };
    const all = readList<Incidente>(KEY_INCIDENTES);
    all.unshift(novo);
    writeList(KEY_INCIDENTES, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação de Incidente", modulo: "Gestão de Incidentes", registroAfetado: novo.titulo });
    return novo;
  },
  async avancarEtapa(id: string, etapa: EtapaIncidente, autor: string): Promise<Incidente | null> {
    await delay();
    const all = readList<Incidente>(KEY_INCIDENTES);
    const idx = all.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], etapa, updatedAt: new Date().toISOString() };
    writeList(KEY_INCIDENTES, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Incidente avançou para ${etapa}`, modulo: "Gestão de Incidentes", registroAfetado: all[idx].titulo });
    return all[idx];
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

const KEY_RISCO_OVERLAY = "techdriver-seguranca-risco-overlay";

export const riscoOverlayService = {
  async list(alvoTipo: AlvoRisco, tenantId?: string): Promise<RiscoOverlay[]> {
    await delay();
    const all = readList<RiscoOverlay>(KEY_RISCO_OVERLAY).filter((r) => r.alvoTipo === alvoTipo);
    return tenantId ? all.filter((r) => r.tenantId === tenantId) : all;
  },
  async setMonitorando(alvoTipo: AlvoRisco, alvoId: string, tenantId: string, monitorando: boolean, autor: string): Promise<RiscoOverlay> {
    await delay();
    const all = readList<RiscoOverlay>(KEY_RISCO_OVERLAY);
    const idx = all.findIndex((r) => r.alvoTipo === alvoTipo && r.alvoId === alvoId);
    const atualizadoEm = new Date().toISOString();
    let registro: RiscoOverlay;
    if (idx === -1) {
      registro = { id: genId("risco"), tenantId, alvoTipo, alvoId, monitorando, observacoes: "", atualizadoEm };
      all.unshift(registro);
    } else {
      registro = { ...all[idx], monitorando, atualizadoEm };
      all[idx] = registro;
    }
    writeList(KEY_RISCO_OVERLAY, all);
    registrarAuditoria({ tenantId, autor, acao: monitorando ? "Iniciou monitoramento" : "Encerrou monitoramento", modulo: `Risco — ${alvoTipo}`, registroAfetado: alvoId });
    return registro;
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

const KEY_FRAUDES = "techdriver-seguranca-fraudes";

export const fraudesService = {
  async list(tenantId?: string): Promise<Fraude[]> {
    await delay();
    const all = readList<Fraude>(KEY_FRAUDES);
    return (tenantId ? all.filter((f) => f.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Fraude, "id" | "createdAt">, autor: string): Promise<Fraude> {
    await delay();
    const nova: Fraude = { ...payload, id: genId("fraude"), createdAt: new Date().toISOString() };
    const all = readList<Fraude>(KEY_FRAUDES);
    all.unshift(nova);
    writeList(KEY_FRAUDES, all);
    registrarAuditoria({ tenantId: nova.tenantId, autor, acao: "Registro de Fraude", modulo: "Central de Fraudes", registroAfetado: nova.alvoNome });
    return nova;
  },
  async updateStatus(id: string, status: StatusFraude, autor: string): Promise<Fraude | null> {
    await delay();
    const all = readList<Fraude>(KEY_FRAUDES);
    const idx = all.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status };
    writeList(KEY_FRAUDES, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Fraude marcada como ${status}`, modulo: "Central de Fraudes", registroAfetado: all[idx].alvoNome });
    return all[idx];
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

const KEY_BLOQUEIOS = "techdriver-seguranca-bloqueios";

export const bloqueiosService = {
  async list(tenantId?: string): Promise<Bloqueio[]> {
    await delay();
    const all = readList<Bloqueio>(KEY_BLOQUEIOS);
    return (tenantId ? all.filter((b) => b.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async create(payload: Omit<Bloqueio, "id" | "ativo" | "criadoEm" | "encerradoEm">): Promise<Bloqueio> {
    await delay();
    const novo: Bloqueio = { ...payload, id: genId("bloq"), ativo: true, criadoEm: new Date().toISOString(), encerradoEm: null };
    const all = readList<Bloqueio>(KEY_BLOQUEIOS);
    all.unshift(novo);
    writeList(KEY_BLOQUEIOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor: novo.criadoPor, acao: `Bloqueio (${novo.motivo})`, modulo: "Bloqueios", registroAfetado: novo.alvoNome });
    return novo;
  },
  async desbloquear(id: string, autor: string): Promise<Bloqueio | null> {
    await delay();
    const all = readList<Bloqueio>(KEY_BLOQUEIOS);
    const idx = all.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ativo: false, encerradoEm: new Date().toISOString() };
    writeList(KEY_BLOQUEIOS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Desbloqueio", modulo: "Bloqueios", registroAfetado: all[idx].alvoNome });
    return all[idx];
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

const KEY_PANICO = "techdriver-seguranca-panico";

export const panicoService = {
  async list(tenantId?: string): Promise<PanicoEvento[]> {
    await delay();
    const all = readList<PanicoEvento>(KEY_PANICO);
    return (tenantId ? all.filter((p) => p.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  },
  async acionar(payload: Omit<PanicoEvento, "id" | "status" | "reconhecidoPor" | "reconhecidoEm">): Promise<PanicoEvento> {
    await delay();
    const novo: PanicoEvento = { ...payload, id: genId("panico"), status: "ATIVO", reconhecidoPor: null, reconhecidoEm: null };
    const all = readList<PanicoEvento>(KEY_PANICO);
    all.unshift(novo);
    writeList(KEY_PANICO, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor: novo.motoristaNome, acao: "Botão de Pânico Acionado", modulo: "Botões de Pânico", registroAfetado: novo.motoristaNome });
    return novo;
  },
  async reconhecer(id: string, autor: string): Promise<PanicoEvento | null> {
    await delay();
    const all = readList<PanicoEvento>(KEY_PANICO);
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status: "RECONHECIDO", reconhecidoPor: autor, reconhecidoEm: new Date().toISOString() };
    writeList(KEY_PANICO, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Pânico Reconhecido", modulo: "Botões de Pânico", registroAfetado: all[idx].motoristaNome });
    return all[idx];
  },
  async encerrar(id: string, autor: string): Promise<PanicoEvento | null> {
    await delay();
    const all = readList<PanicoEvento>(KEY_PANICO);
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status: "ENCERRADO" };
    writeList(KEY_PANICO, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Pânico Encerrado", modulo: "Botões de Pânico", registroAfetado: all[idx].motoristaNome });
    return all[idx];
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

const KEY_AREAS_RISCO = "techdriver-seguranca-areas-risco";

export const areasRiscoService = {
  async list(tenantId?: string): Promise<AreaRisco[]> {
    await delay();
    const all = readList<AreaRisco>(KEY_AREAS_RISCO);
    return tenantId ? all.filter((a) => a.tenantId === tenantId) : all;
  },
  async create(payload: Omit<AreaRisco, "id" | "ativo" | "createdAt">, autor: string): Promise<AreaRisco> {
    await delay();
    const nova: AreaRisco = { ...payload, id: genId("area"), ativo: true, createdAt: new Date().toISOString() };
    const all = readList<AreaRisco>(KEY_AREAS_RISCO);
    all.unshift(nova);
    writeList(KEY_AREAS_RISCO, all);
    registrarAuditoria({ tenantId: nova.tenantId, autor, acao: "Cadastro de Área de Risco", modulo: "Áreas de Risco", registroAfetado: nova.nome });
    return nova;
  },
  async update(id: string, payload: Partial<AreaRisco>, autor: string): Promise<AreaRisco | null> {
    await delay();
    const all = readList<AreaRisco>(KEY_AREAS_RISCO);
    const idx = all.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_AREAS_RISCO, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Área de Risco", modulo: "Áreas de Risco", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<AreaRisco>(KEY_AREAS_RISCO);
    const alvo = all.find((a) => a.id === id);
    writeList(KEY_AREAS_RISCO, all.filter((a) => a.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Área de Risco", modulo: "Áreas de Risco", registroAfetado: alvo.nome });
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
}

const KEY_REGRAS = "techdriver-seguranca-regras";

const REGRA_PADRAO = (tenantId: string): RegraSeguranca => ({
  tenantId, exigirSelfieMotorista: true, exigirSelfiePassageiro: false, pinEmbarque: true, pinDesembarque: false,
  codigoSeguranca: false, limiteCorridasNoturnas: false, monitoramentoAutomatico: true, alertaAreaRisco: true,
  bloqueioAutomaticoFraude: false,
});

export const regrasSegurancaService = {
  async get(tenantId: string): Promise<RegraSeguranca> {
    await delay();
    const all = readList<RegraSeguranca>(KEY_REGRAS);
    return all.find((r) => r.tenantId === tenantId) ?? REGRA_PADRAO(tenantId);
  },
  async update(regra: RegraSeguranca, autor: string): Promise<RegraSeguranca> {
    await delay();
    const all = readList<RegraSeguranca>(KEY_REGRAS);
    const idx = all.findIndex((r) => r.tenantId === regra.tenantId);
    if (idx === -1) all.push(regra); else all[idx] = regra;
    writeList(KEY_REGRAS, all);
    registrarAuditoria({ tenantId: regra.tenantId, autor, acao: "Atualização de Regras de Segurança", modulo: "Regras de Segurança", registroAfetado: regra.tenantId });
    return regra;
  },
};
