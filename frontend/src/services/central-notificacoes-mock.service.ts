// Módulo Central de Notificações: modelos, segmentações, campanhas (envio,
// agendamento e histórico) — real (backend/src/notification-campaigns). A
// integração FCM em si (aba Configurações) já era real antes desta mudança —
// ver "Configurações / Integração" no fim do arquivo, não tocada aqui.
//
// Resolução de audiência (quantos motoristas/passageiros uma campanha alcança)
// agora é sempre calculada no servidor, contra os dados reais de motoristas/
// passageiros — nunca mais client-side. "Categorias" existia como critério de
// segmentação no protótipo mas nunca teve vínculo real com ServiceCategory em
// Motorista/Passageiro — removido por honestidade (mesmo motivo que já tirou o
// filtro de categoria fictício do Mapa de Calor).
import api from "./api";

/* ─── Destinatários / Segmentação ────────────────────────────────────────── */

export type TipoDestinatario = "TODOS_USUARIOS" | "TODOS_MOTORISTAS" | "TODOS_PASSAGEIROS" | "MOTORISTAS" | "PASSAGEIROS" | "SEGMENTACAO_PERSONALIZADA";

export const TIPOS_DESTINATARIO: { value: TipoDestinatario; label: string }[] = [
  { value: "TODOS_USUARIOS", label: "Todos os Usuários" },
  { value: "TODOS_MOTORISTAS", label: "Todos os Motoristas" },
  { value: "TODOS_PASSAGEIROS", label: "Todos os Passageiros" },
  { value: "MOTORISTAS", label: "Motoristas" },
  { value: "PASSAGEIROS", label: "Passageiros" },
  { value: "SEGMENTACAO_PERSONALIZADA", label: "Segmentação Personalizada" },
];

export interface CriteriosSegmentacao {
  franquiaIds: string[];
  cidades: string[];
  publico: "MOTORISTAS" | "PASSAGEIROS" | "AMBOS";
  status: "ATIVOS" | "INATIVOS" | "TODOS";
  cadastradoApos: string | null;
  faixaUtilizacaoMin: number | null;
  faixaUtilizacaoMax: number | null;
}

export const criteriosVazios = (): CriteriosSegmentacao => ({
  franquiaIds: [], cidades: [], publico: "AMBOS", status: "TODOS",
  cadastradoApos: null, faixaUtilizacaoMin: null, faixaUtilizacaoMax: null,
});

export async function previewAudiencia(tenantId: string | null | undefined, destinatarioTipo: TipoDestinatario, criterios?: CriteriosSegmentacao | null): Promise<number> {
  const { data } = await api.post("/notification-campaigns/audiencia/preview", { destinatarioTipo, criterios }, tenantId ? { params: { tenantId } } : undefined);
  return data.data.count;
}

/* ─── Notificações (envios/agendamentos/histórico) ───────────────────────── */

export type TipoEnvio = "AGORA" | "AGENDADO";
export type StatusNotificacao = "AGENDADA" | "EM_PROCESSAMENTO" | "CONCLUIDA" | "CANCELADA";

export interface Notificacao {
  id: string;
  tenantId: string | null;
  titulo: string;
  mensagem: string;
  imagem: string | null;
  imagemNome: string | null;
  urlDestino: string | null;
  tipoEnvio: TipoEnvio;
  dataAgendada: string | null;
  horaAgendada: string | null;
  destinatarioTipo: TipoDestinatario;
  segmentacaoNome: string | null;
  criterios: CriteriosSegmentacao | null;
  status: StatusNotificacao;
  destinatariosCount: number;
  entreguesCount: number;
  abertosCount: number;
  falhasCount: number;
  criadoEm: string;
  enviadoEm: string | null;
}

function normalizarNotificacao(raw: any): Notificacao {
  return {
    ...raw,
    dataAgendada: raw.dataAgendada ? String(raw.dataAgendada).slice(0, 10) : raw.dataAgendada,
  };
}

export const notificacoesService = {
  async list(tenantId?: string): Promise<Notificacao[]> {
    const { data } = await api.get("/notification-campaigns", tenantId ? { params: { tenantId } } : undefined);
    return (data.data as any[]).map(normalizarNotificacao);
  },
  async create(payload: Omit<Notificacao, "id" | "criadoEm" | "status" | "entreguesCount" | "abertosCount" | "falhasCount" | "enviadoEm" | "destinatariosCount">): Promise<Notificacao> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/notification-campaigns", body, tenantId ? { params: { tenantId } } : undefined);
    return normalizarNotificacao(data.data);
  },
  async update(id: string, payload: Partial<Pick<Notificacao, "titulo" | "mensagem" | "dataAgendada" | "horaAgendada">>): Promise<Notificacao | null> {
    const { data } = await api.patch(`/notification-campaigns/${id}`, payload);
    return normalizarNotificacao(data.data);
  },
  async cancelar(id: string): Promise<Notificacao | null> {
    const { data } = await api.post(`/notification-campaigns/${id}/cancelar`);
    return normalizarNotificacao(data.data);
  },
  async reenviar(id: string): Promise<Notificacao | null> {
    const { data } = await api.post(`/notification-campaigns/${id}/reenviar`);
    return normalizarNotificacao(data.data);
  },
};

/* ─── Modelos ─────────────────────────────────────────────────────────────── */

export const CATEGORIAS_MODELO = ["Promoção", "Campanha", "Comunicado", "Aviso Operacional", "Atualização do Sistema"] as const;
export type CategoriaModelo = typeof CATEGORIAS_MODELO[number];

export interface ModeloNotificacao {
  id: string;
  tenantId: string | null;
  nome: string;
  categoria: CategoriaModelo;
  titulo: string;
  mensagem: string;
  imagem: string | null;
  imagemNome: string | null;
  criadoEm: string;
}

export const modelosService = {
  async list(tenantId?: string): Promise<ModeloNotificacao[]> {
    const { data } = await api.get("/notification-campaigns/templates", tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async create(payload: Omit<ModeloNotificacao, "id" | "criadoEm">): Promise<ModeloNotificacao> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/notification-campaigns/templates", body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/notification-campaigns/templates/${id}`);
  },
};

/* ─── Segmentações ────────────────────────────────────────────────────────── */

export interface Segmentacao {
  id: string;
  tenantId: string | null;
  nome: string;
  descricao: string;
  criterios: CriteriosSegmentacao;
  criadoEm: string;
}

export const segmentacoesService = {
  async list(tenantId?: string): Promise<Segmentacao[]> {
    const { data } = await api.get("/notification-campaigns/segments", tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async create(payload: Omit<Segmentacao, "id" | "criadoEm">): Promise<Segmentacao> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post("/notification-campaigns/segments", body, tenantId ? { params: { tenantId } } : undefined);
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/notification-campaigns/segments/${id}`);
  },
};

/* ─── Configurações / Integração ─────────────────────────────────────────── */
// Único provedor de push suportado é o FCM (Firebase Cloud Messaging) — real,
// via backend/src/notifications/fcm.service.ts. A tela cola o JSON da conta de
// serviço baixado no console do Firebase; o backend grava as 3 credenciais em
// settings (global, mesmo padrão de GOOGLE_MAPS_API_KEY) e reinicializa o
// Firebase Admin em runtime, sem exigir restart do servidor.

export interface FcmStatus {
  configured: boolean;
  projectId: string | null;
}

export const configuracoesNotificacoesService = {
  async getStatus(): Promise<FcmStatus> {
    const { data } = await api.get("/notifications/fcm-status");
    return data.data;
  },
  async salvarServiceAccount(serviceAccountJson: string): Promise<{ success: boolean; message: string; data: FcmStatus }> {
    const { data } = await api.post("/notifications/fcm-config", { serviceAccountJson });
    return data;
  },
};
