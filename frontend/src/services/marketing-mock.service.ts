// Módulo Marketing & Promoções — real (backend/src/marketing). Cupons
// continua em services/cupons.service.ts (já era real, não tocado aqui).
import api from "./api";

/* ─── Auditoria (real, /audit-logs) ─────────────────────────────────────── */

export interface LogAuditoriaMarketing {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

const ACAO_LABEL: Record<string, string> = {
  MARKETING_CAMPANHA_CRIACAO: "Criação de Campanha", MARKETING_CAMPANHA_EDICAO: "Campanha atualizada", MARKETING_CAMPANHA_EXCLUSAO: "Exclusão de Campanha",
  MARKETING_CASHBACK_CRIACAO: "Criação de Cashback", MARKETING_CASHBACK_VALORES: "Atualização de valores de Cashback",
  MARKETING_CASHBACK_ATIVACAO: "Cashback ativado", MARKETING_CASHBACK_DESATIVACAO: "Cashback pausado", MARKETING_CASHBACK_EXCLUSAO: "Exclusão de Cashback",
  MARKETING_FIDELIDADE_CRIACAO: "Criação de Programa de Fidelidade", MARKETING_FIDELIDADE_ATIVACAO: "Programa ativado",
  MARKETING_FIDELIDADE_DESATIVACAO: "Programa pausado", MARKETING_FIDELIDADE_EXCLUSAO: "Exclusão de Programa de Fidelidade",
  MARKETING_INDIQUE_GANHE_CRIACAO: "Criação de Programa Indique e Ganhe", MARKETING_INDIQUE_GANHE_ATIVACAO: "Programa ativado",
  MARKETING_INDIQUE_GANHE_DESATIVACAO: "Programa pausado", MARKETING_INDIQUE_GANHE_EXCLUSAO: "Exclusão de Programa Indique e Ganhe",
  MARKETING_PROMOCAO_AUTO_CRIACAO: "Criação de Promoção Automática", MARKETING_PROMOCAO_AUTO_ATIVACAO: "Automação ativada",
  MARKETING_PROMOCAO_AUTO_DESATIVACAO: "Automação pausada", MARKETING_PROMOCAO_AUTO_EXCLUSAO: "Exclusão de Promoção Automática",
  MARKETING_BONUS_MOTORISTA_CRIACAO: "Criação de Bônus para Motoristas", MARKETING_BONUS_MOTORISTA_ATIVACAO: "Campanha ativada",
  MARKETING_BONUS_MOTORISTA_DESATIVACAO: "Campanha pausada", MARKETING_BONUS_MOTORISTA_EXCLUSAO: "Exclusão de Bônus para Motoristas",
  MARKETING_SEGMENTO_CRIACAO: "Criação de Segmento", MARKETING_SEGMENTO_EXCLUSAO: "Exclusão de Segmento",
  MARKETING_CALENDARIO_CRIACAO: "Criação de Evento no Calendário", MARKETING_CALENDARIO_EDICAO: "Alteração de Evento no Calendário",
  MARKETING_CALENDARIO_DUPLICACAO: "Duplicação de Evento no Calendário", MARKETING_CALENDARIO_EXCLUSAO: "Exclusão de Evento no Calendário",
};
const MODULO_POR_PREFIXO: [string, string][] = [
  ["MARKETING_CAMPANHA", "Campanhas"], ["MARKETING_CASHBACK", "Cashback"], ["MARKETING_FIDELIDADE", "Fidelidade"],
  ["MARKETING_INDIQUE_GANHE", "Indique e Ganhe"], ["MARKETING_PROMOCAO_AUTO", "Promoções Automáticas"],
  ["MARKETING_BONUS_MOTORISTA", "Bônus para Motoristas"], ["MARKETING_SEGMENTO", "Segmentação"], ["MARKETING_CALENDARIO", "Calendário Promocional"],
];

export const auditoriaMarketingService = {
  async list(tenantId?: string): Promise<LogAuditoriaMarketing[]> {
    const { data } = await api.get("/audit-logs", { params: { tenantId, limit: 200 } });
    return (data.data ?? [])
      .filter((l: any) => l.resource === "marketing")
      .map((l: any) => ({
        id: l.id, tenantId: l.tenantId ?? "", autor: l.userId ?? "—",
        acao: ACAO_LABEL[l.action] ?? l.action,
        modulo: MODULO_POR_PREFIXO.find(([p]) => l.action.startsWith(p))?.[1] ?? "Marketing",
        registroAfetado: l.resourceId ?? "—",
        dataHora: l.createdAt,
      }));
  },
};

/* ─── Campanhas ──────────────────────────────────────────────────────────── */

export type TipoCampanha = "AQUISICAO" | "RETENCAO" | "REATIVACAO" | "SAZONAL" | "INSTITUCIONAL" | "MOTORISTAS" | "PASSAGEIROS";

export const TIPOS_CAMPANHA: { value: TipoCampanha; label: string }[] = [
  { value: "AQUISICAO", label: "Aquisição" },
  { value: "RETENCAO", label: "Retenção" },
  { value: "REATIVACAO", label: "Reativação" },
  { value: "SAZONAL", label: "Sazonal" },
  { value: "INSTITUCIONAL", label: "Institucional" },
  { value: "MOTORISTAS", label: "Motoristas" },
  { value: "PASSAGEIROS", label: "Passageiros" },
];

export type PublicoCampanha = "TODOS" | "NOVOS_USUARIOS" | "USUARIOS_INATIVOS" | "PASSAGEIROS" | "MOTORISTAS" | "CATEGORIA_ESPECIFICA";

export const PUBLICOS_CAMPANHA: { value: PublicoCampanha; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "NOVOS_USUARIOS", label: "Novos Usuários" },
  { value: "USUARIOS_INATIVOS", label: "Usuários Inativos" },
  { value: "PASSAGEIROS", label: "Passageiros" },
  { value: "MOTORISTAS", label: "Motoristas" },
  { value: "CATEGORIA_ESPECIFICA", label: "Categoria Específica" },
];

export type StatusCampanha = "RASCUNHO" | "ATIVA" | "PAUSADA" | "ENCERRADA";

export const STATUS_CAMPANHA: { value: StatusCampanha; label: string }[] = [
  { value: "RASCUNHO", label: "Rascunho" },
  { value: "ATIVA", label: "Ativa" },
  { value: "PAUSADA", label: "Pausada" },
  { value: "ENCERRADA", label: "Encerrada" },
];

export interface Campanha {
  id: string;
  tenantId: string;
  nome: string;
  codigoInterno: string;
  descricao: string;
  objetivo: string;
  dataInicial: string;
  dataFinal: string;
  tipo: TipoCampanha;
  publico: PublicoCampanha;
  status: StatusCampanha;
  receitaGerada: number;
  conversoes: number;
  createdAt: string;
  updatedAt: string;
}

function campanhaFromApi(row: any): Campanha { return { ...row, receitaGerada: Number(row.receitaGerada) }; }

export const campanhasService = {
  async list(tenantId?: string): Promise<Campanha[]> {
    const { data } = await api.get("/marketing/campaigns", { params: { tenantId } });
    return (data.data ?? []).map(campanhaFromApi);
  },
  async create(payload: Omit<Campanha, "id" | "createdAt" | "updatedAt">, _autor?: string): Promise<Campanha> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketing/${tenantId}/campaigns`, body);
    return campanhaFromApi(data.data);
  },
  async update(id: string, payload: Partial<Campanha>, _autor?: string): Promise<Campanha | null> {
    const { data } = await api.patch(`/marketing/campaigns/${id}`, payload);
    return campanhaFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketing/campaigns/${id}`);
  },
};

/* ─── Cashback ───────────────────────────────────────────────────────────── */

export type TipoValor = "PERCENTUAL" | "VALOR_FIXO";

export interface Cashback {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string;
  tipo: TipoValor;
  valor: number;
  valorMaximo: number | null;
  quantidadeMaxima: number | null;
  validoDe: string;
  validoAte: string;
  valorGerado: number;
  valorUtilizado: number;
  ativo: boolean;
  createdAt: string;
}

function cashbackFromApi(row: any): Cashback {
  return { ...row, valor: Number(row.valor), valorMaximo: row.valorMaximo != null ? Number(row.valorMaximo) : null, valorGerado: Number(row.valorGerado), valorUtilizado: Number(row.valorUtilizado) };
}

export const cashbackService = {
  async list(tenantId?: string): Promise<Cashback[]> {
    const { data } = await api.get("/marketing/cashbacks", { params: { tenantId } });
    return (data.data ?? []).map(cashbackFromApi);
  },
  async create(payload: Omit<Cashback, "id" | "ativo" | "createdAt" | "valorGerado" | "valorUtilizado">, _autor?: string): Promise<Cashback> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketing/${tenantId}/cashbacks`, body);
    return cashbackFromApi(data.data);
  },
  async atualizarValores(id: string, valorGerado: number, valorUtilizado: number, _autor?: string): Promise<Cashback | null> {
    const { data } = await api.patch(`/marketing/cashbacks/${id}/valores`, { valorGerado, valorUtilizado });
    return cashbackFromApi(data.data);
  },
  async toggleAtivo(id: string, ativo: boolean, _autor?: string): Promise<Cashback | null> {
    const { data } = await api.patch(`/marketing/cashbacks/${id}/ativo`, { ativo });
    return cashbackFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketing/cashbacks/${id}`);
  },
};

/* ─── Fidelidade ─────────────────────────────────────────────────────────── */

export type TipoRecompensa = "CUPOM" | "CASHBACK" | "CORRIDA_GRATIS" | "DESCONTO" | "BENEFICIO_ESPECIAL";

export const TIPOS_RECOMPENSA: { value: TipoRecompensa; label: string }[] = [
  { value: "CUPOM", label: "Cupom" },
  { value: "CASHBACK", label: "Cashback" },
  { value: "CORRIDA_GRATIS", label: "Corrida Grátis" },
  { value: "DESCONTO", label: "Desconto" },
  { value: "BENEFICIO_ESPECIAL", label: "Benefício Especial" },
];

export interface NivelFidelidade {
  corridasNecessarias: number;
  recompensaTipo: TipoRecompensa;
  recompensaDescricao: string;
}

export interface ProgramaFidelidade {
  id: string;
  tenantId: string;
  nome: string;
  niveis: NivelFidelidade[];
  ativo: boolean;
  createdAt: string;
}

export const fidelidadeService = {
  async list(tenantId?: string): Promise<ProgramaFidelidade[]> {
    const { data } = await api.get("/marketing/loyalty-programs", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<ProgramaFidelidade, "id" | "ativo" | "createdAt">, _autor?: string): Promise<ProgramaFidelidade> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketing/${tenantId}/loyalty-programs`, body);
    return data.data;
  },
  async toggleAtivo(id: string, ativo: boolean, _autor?: string): Promise<ProgramaFidelidade | null> {
    const { data } = await api.patch(`/marketing/loyalty-programs/${id}/ativo`, { ativo });
    return data.data;
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketing/loyalty-programs/${id}`);
  },
};

/* ─── Indique e Ganhe ────────────────────────────────────────────────────── */

export type TipoIndicacao = "PASSAGEIRO_PASSAGEIRO" | "MOTORISTA_MOTORISTA" | "FRANQUIA_FRANQUIA";

export const TIPOS_INDICACAO: { value: TipoIndicacao; label: string }[] = [
  { value: "PASSAGEIRO_PASSAGEIRO", label: "Passageiro indica Passageiro" },
  { value: "MOTORISTA_MOTORISTA", label: "Motorista indica Motorista" },
  { value: "FRANQUIA_FRANQUIA", label: "Franquia indica Franquia" },
];

export type RecompensaIndicacao = "CUPOM" | "CASHBACK" | "BONUS_FINANCEIRO";

export const RECOMPENSAS_INDICACAO: { value: RecompensaIndicacao; label: string }[] = [
  { value: "CUPOM", label: "Cupom" },
  { value: "CASHBACK", label: "Cashback" },
  { value: "BONUS_FINANCEIRO", label: "Bônus Financeiro" },
];

export type RegraIndicacao = "CADASTRO" | "PRIMEIRA_CORRIDA" | "QUANTIDADE_CORRIDAS" | "PERIODO_MINIMO";

export const REGRAS_INDICACAO: { value: RegraIndicacao; label: string }[] = [
  { value: "CADASTRO", label: "Cadastro" },
  { value: "PRIMEIRA_CORRIDA", label: "Primeira Corrida" },
  { value: "QUANTIDADE_CORRIDAS", label: "Quantidade de Corridas" },
  { value: "PERIODO_MINIMO", label: "Período Mínimo (dias)" },
];

export interface IndiqueGanhe {
  id: string;
  tenantId: string;
  nome: string;
  tipo: TipoIndicacao;
  recompensaTipo: RecompensaIndicacao;
  recompensaValor: number;
  regra: RegraIndicacao;
  regraValor: number | null;
  ativo: boolean;
  createdAt: string;
}

function indiqueFromApi(row: any): IndiqueGanhe { return { ...row, recompensaValor: Number(row.recompensaValor) }; }

export const indiqueGanheService = {
  async list(tenantId?: string): Promise<IndiqueGanhe[]> {
    const { data } = await api.get("/marketing/referral-programs", { params: { tenantId } });
    return (data.data ?? []).map(indiqueFromApi);
  },
  async create(payload: Omit<IndiqueGanhe, "id" | "ativo" | "createdAt">, _autor?: string): Promise<IndiqueGanhe> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketing/${tenantId}/referral-programs`, body);
    return indiqueFromApi(data.data);
  },
  async toggleAtivo(id: string, ativo: boolean, _autor?: string): Promise<IndiqueGanhe | null> {
    const { data } = await api.patch(`/marketing/referral-programs/${id}/ativo`, { ativo });
    return indiqueFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketing/referral-programs/${id}`);
  },
};

/* ─── Indique e Ganhe — Franquia→Franquia (resumo de autoatendimento) ────── */
// Gate Enterprise Gold Definitivo / Certificação Final de Evidências: o motor
// e a API (GET /referrals/franquias/resumo) já eram reais desde a rodada
// anterior, mas sem consumo nenhum na UI nenhuma franquia real conseguia ver
// o próprio código ou o que já ganhou — só um engenheiro chamando a API
// direto. Este bloco fecha essa lacuna operacional real.

export interface ResumoFranquiaIndicacao {
  id: string;
  franquiaNome: string;
  status: "CADASTRADO" | "BONIFICADO" | "REJEITADO";
  valor: number | null;
  dataCadastro: string;
  dataBonificacao: string | null;
}

export interface ResumoFranquia {
  codigo: string;
  totalIndicacoes: number;
  bonificadas: number;
  ganhoTotal: number;
  indicacoes: ResumoFranquiaIndicacao[];
}

export const referralsFranquiaService = {
  async getResumo(tenantId: string): Promise<ResumoFranquia> {
    const { data } = await api.get("/referrals/franquias/resumo", { params: { tenantId } });
    return data.data;
  },
};

/* ─── Promoções Automáticas ─────────────────────────────────────────────── */

export type GatilhoPromocao = "SEM_CORRIDA_7D" | "SEM_CORRIDA_15D" | "SEM_CORRIDA_30D" | "ANIVERSARIO" | "PRIMEIRA_CORRIDA" | "META_CORRIDAS";

export const GATILHOS_PROMOCAO: { value: GatilhoPromocao; label: string }[] = [
  { value: "SEM_CORRIDA_7D", label: "Usuário sem corrida há 7 dias" },
  { value: "SEM_CORRIDA_15D", label: "Usuário sem corrida há 15 dias" },
  { value: "SEM_CORRIDA_30D", label: "Usuário sem corrida há 30 dias" },
  { value: "ANIVERSARIO", label: "Aniversário" },
  { value: "PRIMEIRA_CORRIDA", label: "Primeira Corrida" },
  { value: "META_CORRIDAS", label: "Meta de Corridas" },
];

export type AcaoPromocao = "ENVIAR_CUPOM" | "ENVIAR_CASHBACK" | "ENVIAR_BENEFICIO" | "ENVIAR_PUSH" | "ENVIAR_WHATSAPP";

export const ACOES_PROMOCAO: { value: AcaoPromocao; label: string }[] = [
  { value: "ENVIAR_CUPOM", label: "Enviar Cupom" },
  { value: "ENVIAR_CASHBACK", label: "Enviar Cashback" },
  { value: "ENVIAR_BENEFICIO", label: "Enviar Benefício" },
  { value: "ENVIAR_PUSH", label: "Enviar Notificação Push" },
  { value: "ENVIAR_WHATSAPP", label: "Enviar WhatsApp" },
];

export interface PromocaoAutomatica {
  id: string;
  tenantId: string;
  nome: string;
  gatilho: GatilhoPromocao;
  acao: AcaoPromocao;
  detalheAcao: string;
  metaCorridas: number | null;
  ativo: boolean;
  createdAt: string;
}

export const promocoesAutomaticasService = {
  async list(tenantId?: string): Promise<PromocaoAutomatica[]> {
    const { data } = await api.get("/marketing/auto-promotions", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<PromocaoAutomatica, "id" | "ativo" | "createdAt">, _autor?: string): Promise<PromocaoAutomatica> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketing/${tenantId}/auto-promotions`, body);
    return data.data;
  },
  async toggleAtivo(id: string, ativo: boolean, _autor?: string): Promise<PromocaoAutomatica | null> {
    const { data } = await api.patch(`/marketing/auto-promotions/${id}/ativo`, { ativo });
    return data.data;
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketing/auto-promotions/${id}`);
  },
};

/* ─── Bônus para Motoristas ──────────────────────────────────────────────── */

export type MetaBonusMotorista = "META_CORRIDAS" | "META_FATURAMENTO" | "META_HORAS_ONLINE";

export const METAS_BONUS_MOTORISTA: { value: MetaBonusMotorista; label: string }[] = [
  { value: "META_CORRIDAS", label: "Meta de Corridas" },
  { value: "META_FATURAMENTO", label: "Meta de Faturamento" },
  { value: "META_HORAS_ONLINE", label: "Meta de Horas Online" },
];

export interface BonusMotorista {
  id: string;
  tenantId: string;
  nome: string;
  metaTipo: MetaBonusMotorista;
  metaValor: number;
  recompensaValor: number;
  periodoInicio: string;
  periodoFim: string;
  ativo: boolean;
  createdAt: string;
}

function bonusFromApi(row: any): BonusMotorista { return { ...row, metaValor: Number(row.metaValor), recompensaValor: Number(row.recompensaValor) }; }

export const bonusMotoristaService = {
  async list(tenantId?: string): Promise<BonusMotorista[]> {
    const { data } = await api.get("/marketing/driver-bonuses", { params: { tenantId } });
    return (data.data ?? []).map(bonusFromApi);
  },
  async create(payload: Omit<BonusMotorista, "id" | "ativo" | "createdAt">, _autor?: string): Promise<BonusMotorista> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketing/${tenantId}/driver-bonuses`, body);
    return bonusFromApi(data.data);
  },
  async toggleAtivo(id: string, ativo: boolean, _autor?: string): Promise<BonusMotorista | null> {
    const { data } = await api.patch(`/marketing/driver-bonuses/${id}/ativo`, { ativo });
    return bonusFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketing/driver-bonuses/${id}`);
  },
};

/* ─── Segmentação ────────────────────────────────────────────────────────── */

export interface FiltrosSegmento {
  cidade: string;
  publico: "PASSAGEIROS" | "MOTORISTAS" | "AMBOS";
  categoria: string;
  faixaEtariaMin: number | null;
  faixaEtariaMax: number | null;
  semCorridaHaDias: number | null;
}

export interface Segmento {
  id: string;
  tenantId: string;
  nome: string;
  filtros: FiltrosSegmento;
  createdAt: string;
}

export const segmentosService = {
  async list(tenantId?: string): Promise<Segmento[]> {
    const { data } = await api.get("/marketing/segments", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<Segmento, "id" | "createdAt">, _autor?: string): Promise<Segmento> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketing/${tenantId}/segments`, body);
    return data.data;
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketing/segments/${id}`);
  },
};

/* ─── Calendário Promocional ─────────────────────────────────────────────── */

export type TipoEventoCalendario = "BLACK_FRIDAY" | "NATAL" | "ANO_NOVO" | "DIA_DAS_MAES" | "DIA_DOS_PAIS" | "ANIVERSARIO_CIDADE" | "CAMPANHA_FRANQUIA" | "OUTRO";

export const TIPOS_EVENTO_CALENDARIO: { value: TipoEventoCalendario; label: string }[] = [
  { value: "BLACK_FRIDAY", label: "Black Friday" },
  { value: "NATAL", label: "Natal" },
  { value: "ANO_NOVO", label: "Ano Novo" },
  { value: "DIA_DAS_MAES", label: "Dia das Mães" },
  { value: "DIA_DOS_PAIS", label: "Dia dos Pais" },
  { value: "ANIVERSARIO_CIDADE", label: "Aniversário da Cidade" },
  { value: "CAMPANHA_FRANQUIA", label: "Campanha da Franquia" },
  { value: "OUTRO", label: "Outro" },
];

export type StatusEventoCalendario = "PLANEJADO" | "ATIVO" | "ENCERRADO";

export interface EventoCalendario {
  id: string;
  tenantId: string;
  titulo: string;
  tipo: TipoEventoCalendario;
  data: string;
  descricao: string;
  status: StatusEventoCalendario;
  createdAt: string;
}

export const calendarioService = {
  async list(tenantId?: string): Promise<EventoCalendario[]> {
    const { data } = await api.get("/marketing/calendar-events", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<EventoCalendario, "id" | "createdAt">, _autor?: string): Promise<EventoCalendario> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketing/${tenantId}/calendar-events`, body);
    return data.data;
  },
  async update(id: string, payload: Partial<EventoCalendario>, _autor?: string): Promise<EventoCalendario | null> {
    const { data } = await api.patch(`/marketing/calendar-events/${id}`, payload);
    return data.data;
  },
  async duplicar(id: string, novaData: string, _autor?: string): Promise<EventoCalendario | null> {
    const { data } = await api.post(`/marketing/calendar-events/${id}/duplicate`, { novaData });
    return data.data;
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketing/calendar-events/${id}`);
  },
};
