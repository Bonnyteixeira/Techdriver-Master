// Módulo Corridas — agendamento e disputas/ocorrências agora reais via
// backend/src/corridas (CorridaAgendada + CorridasAgendadasSchedulerService,
// que dispara uma Corrida real quando a data/hora chega; Ocorrencia vinculada
// a uma corrida real). Nome do arquivo mantido (mesma convenção de
// motoristas-mock.service.ts) — usado também por Central de Atendimento.
// Configurações usa `settings`, mesmo mecanismo já real dos outros módulos.
import api from "./api";
import { settingsService } from "./settings.service";

export type StatusAgendamento = "AGENDADA" | "CONFIRMADA" | "EM_EXECUCAO" | "FINALIZADA" | "CANCELADA";

export interface CorridaAgendada {
  id: string;
  tenantId?: string;
  data: string;
  hora: string;
  passageiroId: string;
  passageiroNome: string;
  origem: string;
  destino: string;
  categoria: string;
  status: StatusAgendamento;
  motoristaId?: string | null;
  motoristaNome?: string | null;
  criadoEm: string;
}

export type TipoOcorrencia =
  | "RECLAMACAO" | "COBRANCA_INDEVIDA" | "ROTA_DIVERGENTE"
  | "COMPORTAMENTO_INADEQUADO" | "OBJETO_PERDIDO" | "PROBLEMA_OPERACIONAL";

export type StatusOcorrencia = "ABERTA" | "EM_ANALISE" | "RESOLVIDA" | "ENCERRADA";

export interface Ocorrencia {
  id: string;
  tenantId?: string;
  corridaId: string;
  corridaCodigo: string;
  motoristaId?: string | null;
  motoristaNome?: string | null;
  passageiroId?: string | null;
  passageiroNome?: string | null;
  tipo: TipoOcorrencia;
  descricao: string;
  anexos: string[];
  status: StatusOcorrencia;
  criadoEm: string;
}

export interface ConfiguracoesModuloCorridas {
  permitirCorridasAgendadas: boolean;
  tempoMaximoEsperaMinutos: number;
  tempoCardAceitoSegundos: number;
  // RN-078 — janela do agendamento pelo passageiro (lida pelo backend em
  // CORRIDAS_CONFIG; vazio = padrão 30 min / 30 dias).
  agendamentoAntecedenciaMinimaMinutos: number;
  agendamentoAntecedenciaMaximaDias: number;
  cancelamentoAutomatico: boolean;
  atualizacaoTempoReal: boolean;
  exibirRotas: boolean;
  exibirCoordenadas: boolean;
  salvarHistorico: boolean;
  salvarRotas: boolean;
  registrarAlteracoes: boolean;
}

/* ─── Corridas Agendadas (Tela 04) ──────────────────────────────────────── */

function mapAgendada(raw: any): CorridaAgendada {
  return {
    id: raw.id,
    tenantId: raw.tenantId,
    data: raw.data,
    hora: raw.hora,
    passageiroId: raw.passageiroId,
    passageiroNome: raw.passageiroNome ?? "",
    origem: raw.origem,
    destino: raw.destino,
    categoria: raw.categoria ?? "",
    status: raw.status,
    motoristaId: raw.motoristaId,
    motoristaNome: raw.motoristaNome ?? null,
    criadoEm: raw.createdAt,
  };
}

export const corridasAgendadasService = {
  async list(tenantId?: string): Promise<CorridaAgendada[]> {
    const { data } = await api.get("/corridas/agendadas", { params: { tenantId } });
    return (data.data as any[]).map(mapAgendada);
  },
  async create(payload: Omit<CorridaAgendada, "id" | "criadoEm" | "passageiroNome" | "motoristaNome">): Promise<CorridaAgendada> {
    const { data } = await api.post("/corridas/agendadas", payload);
    return mapAgendada(data.data);
  },
  async update(id: string, payload: Partial<Pick<CorridaAgendada, "data" | "hora" | "origem" | "destino" | "categoria" | "status" | "motoristaId">>): Promise<CorridaAgendada | null> {
    const { data } = await api.patch(`/corridas/agendadas/${id}`, payload);
    return mapAgendada(data.data);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/corridas/agendadas/${id}`);
  },
};

/* ─── Disputas e Ocorrências (Tela 07) ─────────────────────────────────── */

function mapOcorrencia(raw: any): Ocorrencia {
  return {
    id: raw.id,
    tenantId: raw.tenantId,
    corridaId: raw.corridaId,
    corridaCodigo: raw.corridaCodigo,
    motoristaId: raw.motoristaId,
    motoristaNome: raw.motoristaNome,
    passageiroId: raw.passageiroId,
    passageiroNome: raw.passageiroNome,
    tipo: raw.tipo,
    descricao: raw.descricao,
    anexos: raw.anexos ?? [],
    status: raw.status,
    criadoEm: raw.createdAt,
  };
}

export const ocorrenciasService = {
  async list(tenantId?: string): Promise<Ocorrencia[]> {
    const { data } = await api.get("/corridas/ocorrencias", { params: { tenantId } });
    return (data.data as any[]).map(mapOcorrencia);
  },
  async create(payload: { corridaId: string; tipo: TipoOcorrencia; descricao: string; anexos?: string[] }): Promise<Ocorrencia> {
    const { data } = await api.post("/corridas/ocorrencias", payload);
    return mapOcorrencia(data.data);
  },
  async updateStatus(id: string, status: StatusOcorrencia): Promise<Ocorrencia | null> {
    const { data } = await api.patch(`/corridas/ocorrencias/${id}/status`, { status });
    return mapOcorrencia(data.data);
  },
};

/* ─── Configurações (Tela 09) ──────────────────────────────────────────── */

const KEY_CONFIG = "CORRIDAS_CONFIG";

const DEFAULT_CONFIG: ConfiguracoesModuloCorridas = {
  permitirCorridasAgendadas: true,
  tempoMaximoEsperaMinutos: 10,
  tempoCardAceitoSegundos: 6,
  agendamentoAntecedenciaMinimaMinutos: 30,
  agendamentoAntecedenciaMaximaDias: 30,
  cancelamentoAutomatico: true,
  atualizacaoTempoReal: true,
  exibirRotas: true,
  exibirCoordenadas: false,
  salvarHistorico: true,
  salvarRotas: true,
  registrarAlteracoes: true,
};

export const configuracoesCorridasService = {
  async get(): Promise<ConfiguracoesModuloCorridas> {
    const all = await settingsService.getAll();
    const raw = all[KEY_CONFIG];
    if (!raw) return DEFAULT_CONFIG;
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesModuloCorridas;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesModuloCorridas>): Promise<ConfiguracoesModuloCorridas> {
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    await settingsService.update({ [KEY_CONFIG]: JSON.stringify(atualizado) });
    return atualizado;
  },
};
