// Módulo Passageiros — dados auxiliares (disciplina, cupons vinculados,
// histórico de atividades e configurações) agora reais via backend/src/
// passageiros (PassengerDisciplinaryAction/CupomVinculado + histórico de
// atividades reaproveitando AuditLogsService com resource='passageiro').
// Nome do arquivo mantido (mesma convenção de motoristas-mock.service.ts) pra
// não precisar tocar em todas as telas que importam daqui. Aprovações de
// cadastro não tem service próprio — deriva direto de Passageiro.status/
// blockReason (ver pages/aprovacoes). Configurações usa `settings` (key/value
// por tenant), mesmo mecanismo já real de Motoristas/Plataforma & Integrações.
import api from "./api";
import { settingsService } from "./settings.service";
import { listarAvaliacoes } from "./ratings.service";
import { listarMotoristas } from "./motoristas.service";
import { listarPassageiros } from "./passageiros.service";

export type StatusAprovacao = "PENDENTE" | "APROVADO" | "REPROVADO";

export type TipoAcaoDisciplinar = "ADVERTENCIA" | "SUSPENSAO" | "BLOQUEIO_PERMANENTE";

export interface AcaoDisciplinar {
  id: string;
  passageiroId: string;
  passageiroNome: string;
  tipo: TipoAcaoDisciplinar;
  motivo: string;
  observacoes: string;
  dataInicial: string;
  dataFinal: string | null;
  criadoEm: string;
}

export interface AvaliacaoRecebida {
  id: string;
  passageiroId: string;
  passageiroNome: string;
  motoristaNome: string;
  nota: 1 | 2 | 3 | 4 | 5;
  comentario: string;
  data: string;
}

export type StatusCupomVinculado = "DISPONIVEL" | "UTILIZADO" | "EXPIRADO";

export interface CupomVinculado {
  id: string;
  passageiroId: string;
  cupomId: string;
  codigo: string;
  tipo: "PERCENTUAL" | "VALOR_FIXO";
  valor: number;
  validade: string | null;
  status: StatusCupomVinculado;
  dataUtilizacao: string | null;
  vinculadoEm: string;
}

export type TipoAtividade = string;

export interface AtividadePassageiro {
  id: string;
  passageiroId: string;
  passageiroNome: string;
  tipo: TipoAtividade;
  descricao: string;
  data: string;
}

export interface ConfiguracoesModuloPassageiros {
  permitirAutoCadastro: boolean;
  permitirCadastroManual: boolean;
  exigirAprovacaoManual: boolean;
  exigirMfa: boolean;
  exigirValidacaoTelefone: boolean;
  exigirValidacaoEmail: boolean;
  permitirBloqueioManual: boolean;
  permitirSuspensaoTemporaria: boolean;
  enviarNotificacoesAutomaticas: boolean;
}

/* ─── Bloqueios e Suspensões (Tela 07) ──────────────────────────────────── */

export const disciplinaPassageirosService = {
  async list(tenantId?: string): Promise<AcaoDisciplinar[]> {
    const { data } = await api.get("/passageiros/disciplina", { params: { tenantId } });
    return (data.data as any[]).map((a) => ({
      id: a.id,
      passageiroId: a.passageiroId,
      passageiroNome: a.passageiroNome,
      tipo: a.tipo,
      motivo: a.motivo,
      observacoes: a.observacoes ?? "",
      dataInicial: a.dataInicial,
      dataFinal: a.dataFinal,
      criadoEm: a.createdAt,
    }));
  },
  // SUSPENSAO/BLOQUEIO_PERMANENTE já aplicam o status real do passageiro e já
  // registram atividade no backend (sem necessidade de registrar de novo).
  async create(payload: Omit<AcaoDisciplinar, "id" | "criadoEm" | "passageiroNome">): Promise<AcaoDisciplinar> {
    const { data } = await api.post("/passageiros/disciplina", payload);
    const a = data.data;
    return { id: a.id, passageiroId: a.passageiroId, passageiroNome: "", tipo: a.tipo, motivo: a.motivo, observacoes: a.observacoes ?? "", dataInicial: a.dataInicial, dataFinal: a.dataFinal, criadoEm: a.createdAt };
  },
};

/* ─── Avaliações recebidas (Tela 05) ────────────────────────────────────── */

// Avaliações reais (backend/src/ratings, target=PASSENGER — nota que o
// motorista dá ao passageiro). Mesmo padrão de lookup em memória usado no
// lado de Motoristas (o Rating não denormaliza nomes).
export const avaliacoesPassageirosService = {
  async list(tenantId?: string): Promise<AvaliacaoRecebida[]> {
    const [{ data: ratings }, passageiros, motoristas] = await Promise.all([
      listarAvaliacoes({ tenantId, target: "PASSENGER", limit: 500 }),
      listarPassageiros({ tenantId, limit: 1000 }),
      listarMotoristas({ tenantId, limit: 1000 }),
    ]);
    const nomePassageiro = new Map(passageiros.data.map((p) => [p.id, p.name]));
    const nomeMotorista = new Map(motoristas.data.map((m) => [m.id, m.name]));
    return ratings
      .map((r): AvaliacaoRecebida => ({
        id: r.id,
        passageiroId: r.toUserId,
        passageiroNome: nomePassageiro.get(r.toUserId) ?? "—",
        motoristaNome: nomeMotorista.get(r.fromUserId) ?? "—",
        nota: r.score as 1 | 2 | 3 | 4 | 5,
        comentario: r.comment ?? "",
        data: r.createdAt,
      }))
      .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
};

/* ─── Cupons Vinculados (Tela 06) ───────────────────────────────────────── */

function mapCupomVinculado(raw: any): CupomVinculado {
  return {
    id: raw.id,
    passageiroId: raw.passageiroId,
    cupomId: raw.cupomId,
    codigo: raw.codigo,
    tipo: raw.tipo,
    valor: Number(raw.valor),
    validade: raw.validade,
    status: raw.status,
    dataUtilizacao: raw.dataUtilizacao,
    vinculadoEm: raw.createdAt,
  };
}

export const cuponsVinculadosService = {
  async listPorPassageiro(passageiroId: string): Promise<CupomVinculado[]> {
    const { data } = await api.get("/passageiros/cupons-vinculados", { params: { passageiroId } });
    return (data.data as any[]).map(mapCupomVinculado);
  },
  async listAll(tenantId?: string): Promise<CupomVinculado[]> {
    const { data } = await api.get("/passageiros/cupons-vinculados", { params: { tenantId } });
    return (data.data as any[]).map(mapCupomVinculado);
  },
  async vincular(payload: { passageiroId: string; cupomId: string }): Promise<CupomVinculado> {
    const { data } = await api.post("/passageiros/cupons-vinculados", payload);
    return mapCupomVinculado(data.data);
  },
  async remover(id: string): Promise<void> {
    await api.delete(`/passageiros/cupons-vinculados/${id}`);
  },
};

/* ─── Histórico de Atividades (Tela 08) ─────────────────────────────────── */

export const atividadesPassageirosService = {
  async list(tenantId?: string): Promise<AtividadePassageiro[]> {
    const { data } = await api.get("/passageiros/atividades", { params: { tenantId, limit: 200 } });
    return data.data as AtividadePassageiro[];
  },
};

/* ─── Configurações (Tela 09) ───────────────────────────────────────────── */

const KEY_CONFIG = "PASSAGEIROS_CONFIG";

const DEFAULT_CONFIG: ConfiguracoesModuloPassageiros = {
  permitirAutoCadastro: true,
  permitirCadastroManual: true,
  exigirAprovacaoManual: false,
  exigirMfa: false,
  exigirValidacaoTelefone: true,
  exigirValidacaoEmail: true,
  permitirBloqueioManual: true,
  permitirSuspensaoTemporaria: true,
  enviarNotificacoesAutomaticas: true,
};

export const configuracoesPassageirosService = {
  async get(): Promise<ConfiguracoesModuloPassageiros> {
    const all = await settingsService.getAll();
    const raw = all[KEY_CONFIG];
    if (!raw) return DEFAULT_CONFIG;
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesModuloPassageiros;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesModuloPassageiros>): Promise<ConfiguracoesModuloPassageiros> {
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    await settingsService.update({ [KEY_CONFIG]: JSON.stringify(atualizado) });
    return atualizado;
  },
};
