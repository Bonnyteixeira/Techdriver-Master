// Serviços da Central de Comunicação que não são mensageria em si (que mora
// em messaging.service.ts — conversas, mensagens, grupos, presença, tudo
// real via API + WebSocket). Auditoria (2026-09) — antes deste arquivo se
// chamar `comunicacao-mock.service.ts`:
//  - Comunicados oficiais: 100% localStorage (achado P8, já corrigido antes
//    desta auditoria) — bate em backend/src/messaging/comunicados.* de verdade.
//  - Configurações do módulo (10 campos): 100% localStorage, por navegador —
//    achado ALTO desta auditoria, agora tenant-scoped via GET/PATCH
//    /messaging/configuracao.
//  - Permissão de grupo (Todos/Admins/Leitura): era um overlay em
//    localStorage nunca aplicado no backend — achado CRÍTICO desta auditoria.
//    Removido daqui: agora é o campo real `Conversation.permissionMode`
//    (messaging.service.ts), passado direto em createGroup/updateGroup e
//    aplicado de verdade em MessagingService.sendMessage() no servidor.
// O nome do arquivo mudou porque "mock" parava de descrever a maior parte
// do que ele contém — só Status Manual (abaixo) continua deliberadamente
// local, por não ter um conceito equivalente no backend.
import api from "./api";

/* ─── Comunicados Oficiais (real) ────────────────────────────────────────── */

export type CategoriaComunicado = "Atualizações" | "Operações" | "Financeiro" | "Marketing" | "Tecnologia" | "Treinamentos" | "Expansão";

export interface Comunicado {
  id: string;
  titulo: string;
  categoria: CategoriaComunicado;
  descricao: string;
  imagemUrl?: string | null;
  anexoUrl?: string | null;
  anexoNome?: string | null;
  autorId: string;
  autorNome: string;
  dataPublicacao: string;
  criadoEm: string;
}

function normalizarComunicado(raw: any): Comunicado {
  return {
    id: raw.id, titulo: raw.titulo, categoria: raw.categoria, descricao: raw.descricao,
    imagemUrl: raw.imagemUrl ?? null, anexoUrl: raw.anexoUrl ?? null, anexoNome: raw.anexoNome ?? null,
    autorId: raw.autorId, autorNome: raw.autorNome, dataPublicacao: raw.dataPublicacao, criadoEm: raw.createdAt,
  };
}

export const comunicadosService = {
  async list(): Promise<Comunicado[]> {
    const { data } = await api.get("/comunicados");
    return (data.data ?? []).map(normalizarComunicado);
  },
  async create(payload: Omit<Comunicado, "id" | "criadoEm">, publicarParaRede = false): Promise<Comunicado> {
    const { autorId, autorNome, ...corpo } = payload as any; // autor é sempre resolvido no servidor a partir do token
    const { data } = await api.post("/comunicados", corpo, { params: publicarParaRede ? { rede: "true" } : undefined });
    return normalizarComunicado(data.data);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/comunicados/${id}`);
  },
};

/* ─── Status manual (Ausente / Ocupado) — sobreposto ao online/offline real ─
   Deliberadamente local: o backend só sabe conectado/desconectado (usado
   como "Online"/"Offline"); Ausente/Ocupado são uma preferência de
   apresentação do PRÓPRIO usuário, não algo que os outros participantes
   veem em tempo real — não há campo equivalente em ConversationMember nem
   um canal de presença "detalhada" no gateway. */

export type StatusManual = "DISPONIVEL" | "AUSENTE" | "OCUPADO";
const KEY_STATUS_MANUAL = "techdriver-comunicacao-status-manual";

export function getStatusManual(): StatusManual {
  return (localStorage.getItem(KEY_STATUS_MANUAL) as StatusManual) || "DISPONIVEL";
}
export function setStatusManual(status: StatusManual): void {
  localStorage.setItem(KEY_STATUS_MANUAL, status);
}

/* ─── Configurações do módulo (tenant-scoped, real) ──────────────────────── */

export interface ConfiguracoesComunicacao {
  permitirEntreFranquias: boolean;
  permitirAudios: boolean;
  permitirImagens: boolean;
  permitirArquivos: boolean;
  notificacoesTempoReal: boolean;
  somNotificacao: boolean;
  alertasPrioritarios: boolean;
  tempoArmazenamentoDias: number;
  limiteArquivosPorConversa: number;
  limiteUploadMb: number;
}

export const configuracoesComunicacaoService = {
  async get(tenantId?: string): Promise<ConfiguracoesComunicacao | null> {
    const { data } = await api.get("/messaging/configuracao", { params: tenantId ? { tenantId } : undefined });
    return data.data;
  },
  async update(payload: Partial<ConfiguracoesComunicacao>, tenantId?: string): Promise<ConfiguracoesComunicacao> {
    const { data } = await api.patch("/messaging/configuracao", payload, { params: tenantId ? { tenantId } : undefined });
    return data.data;
  },
};

/* ─── Grupos corporativos padrão ─────────────────────────────────────────── */

export const GRUPOS_PADRAO = [
  { nome: "🏢 Rede TechDriver", descricao: "Canal geral com toda a rede." },
  { nome: "📢 Franqueados", descricao: "Comunicação com todos os franqueados." },
  { nome: "📢 Operações", descricao: "Departamento de Operações." },
  { nome: "📢 Financeiro", descricao: "Departamento Financeiro." },
  { nome: "📢 Expansão", descricao: "Departamento de Expansão." },
  { nome: "📢 Marketing", descricao: "Departamento de Marketing." },
  { nome: "📢 Tecnologia", descricao: "Departamento de Tecnologia." },
  { nome: "📢 Suporte Técnico", descricao: "Departamento de Suporte Técnico." },
] as const;
