// Dados do módulo Marketing & Promoções que ainda não têm suporte no backend
// (campanhas, cashback, fidelidade, indique e ganhe, promoções automáticas,
// bônus para motoristas, segmentação, calendário promocional e a auditoria
// do próprio módulo). Cupons é a única entidade real — continua em
// `services/cupons.service.ts`, consumida também por
// `modules/passageiros/pages/cupons-vinculados`. Tudo aqui é local/localStorage,
// mesmo padrão do `seguranca-risco-mock.service.ts` — sem dados de demonstração
// pré-semeados.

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

export interface LogAuditoriaMarketing {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

const KEY_AUDITORIA = "techdriver-marketing-auditoria";

function registrarAuditoria(entry: Omit<LogAuditoriaMarketing, "id" | "dataHora">): void {
  const all = readList<LogAuditoriaMarketing>(KEY_AUDITORIA);
  all.unshift({ ...entry, id: genId("audmkt"), dataHora: new Date().toISOString() });
  writeList(KEY_AUDITORIA, all);
}

export const auditoriaMarketingService = {
  async list(tenantId?: string): Promise<LogAuditoriaMarketing[]> {
    await delay();
    const all = readList<LogAuditoriaMarketing>(KEY_AUDITORIA);
    return (tenantId ? all.filter((l) => l.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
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

const KEY_CAMPANHAS = "techdriver-marketing-campanhas";

export const campanhasService = {
  async list(tenantId?: string): Promise<Campanha[]> {
    await delay();
    const all = readList<Campanha>(KEY_CAMPANHAS);
    return (tenantId ? all.filter((c) => c.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Campanha, "id" | "createdAt" | "updatedAt">, autor: string): Promise<Campanha> {
    await delay();
    const agora = new Date().toISOString();
    const nova: Campanha = { ...payload, id: genId("camp"), createdAt: agora, updatedAt: agora };
    const all = readList<Campanha>(KEY_CAMPANHAS);
    all.unshift(nova);
    writeList(KEY_CAMPANHAS, all);
    registrarAuditoria({ tenantId: nova.tenantId, autor, acao: "Criação de Campanha", modulo: "Campanhas", registroAfetado: nova.nome });
    return nova;
  },
  async update(id: string, payload: Partial<Campanha>, autor: string): Promise<Campanha | null> {
    await delay();
    const all = readList<Campanha>(KEY_CAMPANHAS);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload, updatedAt: new Date().toISOString() };
    writeList(KEY_CAMPANHAS, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: `Campanha atualizada${payload.status ? ` (${payload.status})` : ""}`, modulo: "Campanhas", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Campanha>(KEY_CAMPANHAS);
    const alvo = all.find((c) => c.id === id);
    writeList(KEY_CAMPANHAS, all.filter((c) => c.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Campanha", modulo: "Campanhas", registroAfetado: alvo.nome });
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

const KEY_CASHBACK = "techdriver-marketing-cashback";

export const cashbackService = {
  async list(tenantId?: string): Promise<Cashback[]> {
    await delay();
    const all = readList<Cashback>(KEY_CASHBACK);
    return tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Cashback, "id" | "ativo" | "createdAt" | "valorGerado" | "valorUtilizado">, autor: string): Promise<Cashback> {
    await delay();
    const novo: Cashback = { ...payload, id: genId("cb"), ativo: true, valorGerado: 0, valorUtilizado: 0, createdAt: new Date().toISOString() };
    const all = readList<Cashback>(KEY_CASHBACK);
    all.unshift(novo);
    writeList(KEY_CASHBACK, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação de Cashback", modulo: "Cashback", registroAfetado: novo.nome });
    return novo;
  },
  async atualizarValores(id: string, valorGerado: number, valorUtilizado: number, autor: string): Promise<Cashback | null> {
    await delay();
    const all = readList<Cashback>(KEY_CASHBACK);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], valorGerado, valorUtilizado };
    writeList(KEY_CASHBACK, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Atualização de valores de Cashback", modulo: "Cashback", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async toggleAtivo(id: string, ativo: boolean, autor: string): Promise<Cashback | null> {
    await delay();
    const all = readList<Cashback>(KEY_CASHBACK);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ativo };
    writeList(KEY_CASHBACK, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: ativo ? "Cashback ativado" : "Cashback pausado", modulo: "Cashback", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Cashback>(KEY_CASHBACK);
    const alvo = all.find((c) => c.id === id);
    writeList(KEY_CASHBACK, all.filter((c) => c.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Cashback", modulo: "Cashback", registroAfetado: alvo.nome });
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

const KEY_FIDELIDADE = "techdriver-marketing-fidelidade";

export const fidelidadeService = {
  async list(tenantId?: string): Promise<ProgramaFidelidade[]> {
    await delay();
    const all = readList<ProgramaFidelidade>(KEY_FIDELIDADE);
    return tenantId ? all.filter((p) => p.tenantId === tenantId) : all;
  },
  async create(payload: Omit<ProgramaFidelidade, "id" | "ativo" | "createdAt">, autor: string): Promise<ProgramaFidelidade> {
    await delay();
    const novo: ProgramaFidelidade = { ...payload, id: genId("fid"), ativo: true, createdAt: new Date().toISOString() };
    const all = readList<ProgramaFidelidade>(KEY_FIDELIDADE);
    all.unshift(novo);
    writeList(KEY_FIDELIDADE, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação de Programa de Fidelidade", modulo: "Fidelidade", registroAfetado: novo.nome });
    return novo;
  },
  async toggleAtivo(id: string, ativo: boolean, autor: string): Promise<ProgramaFidelidade | null> {
    await delay();
    const all = readList<ProgramaFidelidade>(KEY_FIDELIDADE);
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ativo };
    writeList(KEY_FIDELIDADE, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: ativo ? "Programa ativado" : "Programa pausado", modulo: "Fidelidade", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<ProgramaFidelidade>(KEY_FIDELIDADE);
    const alvo = all.find((p) => p.id === id);
    writeList(KEY_FIDELIDADE, all.filter((p) => p.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Programa de Fidelidade", modulo: "Fidelidade", registroAfetado: alvo.nome });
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

const KEY_INDIQUE = "techdriver-marketing-indique-ganhe";

export const indiqueGanheService = {
  async list(tenantId?: string): Promise<IndiqueGanhe[]> {
    await delay();
    const all = readList<IndiqueGanhe>(KEY_INDIQUE);
    return tenantId ? all.filter((i) => i.tenantId === tenantId) : all;
  },
  async create(payload: Omit<IndiqueGanhe, "id" | "ativo" | "createdAt">, autor: string): Promise<IndiqueGanhe> {
    await delay();
    const novo: IndiqueGanhe = { ...payload, id: genId("ind"), ativo: true, createdAt: new Date().toISOString() };
    const all = readList<IndiqueGanhe>(KEY_INDIQUE);
    all.unshift(novo);
    writeList(KEY_INDIQUE, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação de Programa Indique e Ganhe", modulo: "Indique e Ganhe", registroAfetado: novo.nome });
    return novo;
  },
  async toggleAtivo(id: string, ativo: boolean, autor: string): Promise<IndiqueGanhe | null> {
    await delay();
    const all = readList<IndiqueGanhe>(KEY_INDIQUE);
    const idx = all.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ativo };
    writeList(KEY_INDIQUE, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: ativo ? "Programa ativado" : "Programa pausado", modulo: "Indique e Ganhe", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<IndiqueGanhe>(KEY_INDIQUE);
    const alvo = all.find((i) => i.id === id);
    writeList(KEY_INDIQUE, all.filter((i) => i.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Programa Indique e Ganhe", modulo: "Indique e Ganhe", registroAfetado: alvo.nome });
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
  ativo: boolean;
  createdAt: string;
}

const KEY_PROMO_AUTO = "techdriver-marketing-promocoes-automaticas";

export const promocoesAutomaticasService = {
  async list(tenantId?: string): Promise<PromocaoAutomatica[]> {
    await delay();
    const all = readList<PromocaoAutomatica>(KEY_PROMO_AUTO);
    return tenantId ? all.filter((p) => p.tenantId === tenantId) : all;
  },
  async create(payload: Omit<PromocaoAutomatica, "id" | "ativo" | "createdAt">, autor: string): Promise<PromocaoAutomatica> {
    await delay();
    const nova: PromocaoAutomatica = { ...payload, id: genId("pauto"), ativo: true, createdAt: new Date().toISOString() };
    const all = readList<PromocaoAutomatica>(KEY_PROMO_AUTO);
    all.unshift(nova);
    writeList(KEY_PROMO_AUTO, all);
    registrarAuditoria({ tenantId: nova.tenantId, autor, acao: "Criação de Promoção Automática", modulo: "Promoções Automáticas", registroAfetado: nova.nome });
    return nova;
  },
  async toggleAtivo(id: string, ativo: boolean, autor: string): Promise<PromocaoAutomatica | null> {
    await delay();
    const all = readList<PromocaoAutomatica>(KEY_PROMO_AUTO);
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ativo };
    writeList(KEY_PROMO_AUTO, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: ativo ? "Automação ativada" : "Automação pausada", modulo: "Promoções Automáticas", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<PromocaoAutomatica>(KEY_PROMO_AUTO);
    const alvo = all.find((p) => p.id === id);
    writeList(KEY_PROMO_AUTO, all.filter((p) => p.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Promoção Automática", modulo: "Promoções Automáticas", registroAfetado: alvo.nome });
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

const KEY_BONUS_MOTORISTA = "techdriver-marketing-bonus-motoristas";

export const bonusMotoristaService = {
  async list(tenantId?: string): Promise<BonusMotorista[]> {
    await delay();
    const all = readList<BonusMotorista>(KEY_BONUS_MOTORISTA);
    return tenantId ? all.filter((b) => b.tenantId === tenantId) : all;
  },
  async create(payload: Omit<BonusMotorista, "id" | "ativo" | "createdAt">, autor: string): Promise<BonusMotorista> {
    await delay();
    const novo: BonusMotorista = { ...payload, id: genId("bmot"), ativo: true, createdAt: new Date().toISOString() };
    const all = readList<BonusMotorista>(KEY_BONUS_MOTORISTA);
    all.unshift(novo);
    writeList(KEY_BONUS_MOTORISTA, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação de Bônus para Motoristas", modulo: "Bônus para Motoristas", registroAfetado: novo.nome });
    return novo;
  },
  async toggleAtivo(id: string, ativo: boolean, autor: string): Promise<BonusMotorista | null> {
    await delay();
    const all = readList<BonusMotorista>(KEY_BONUS_MOTORISTA);
    const idx = all.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ativo };
    writeList(KEY_BONUS_MOTORISTA, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: ativo ? "Campanha ativada" : "Campanha pausada", modulo: "Bônus para Motoristas", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<BonusMotorista>(KEY_BONUS_MOTORISTA);
    const alvo = all.find((b) => b.id === id);
    writeList(KEY_BONUS_MOTORISTA, all.filter((b) => b.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Bônus para Motoristas", modulo: "Bônus para Motoristas", registroAfetado: alvo.nome });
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

const KEY_SEGMENTOS = "techdriver-marketing-segmentos";

export const segmentosService = {
  async list(tenantId?: string): Promise<Segmento[]> {
    await delay();
    const all = readList<Segmento>(KEY_SEGMENTOS);
    return tenantId ? all.filter((s) => s.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Segmento, "id" | "createdAt">, autor: string): Promise<Segmento> {
    await delay();
    const novo: Segmento = { ...payload, id: genId("seg"), createdAt: new Date().toISOString() };
    const all = readList<Segmento>(KEY_SEGMENTOS);
    all.unshift(novo);
    writeList(KEY_SEGMENTOS, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação de Segmento", modulo: "Segmentação", registroAfetado: novo.nome });
    return novo;
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Segmento>(KEY_SEGMENTOS);
    const alvo = all.find((s) => s.id === id);
    writeList(KEY_SEGMENTOS, all.filter((s) => s.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Segmento", modulo: "Segmentação", registroAfetado: alvo.nome });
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

const KEY_CALENDARIO = "techdriver-marketing-calendario";

export const calendarioService = {
  async list(tenantId?: string): Promise<EventoCalendario[]> {
    await delay();
    const all = readList<EventoCalendario>(KEY_CALENDARIO);
    return tenantId ? all.filter((e) => e.tenantId === tenantId) : all;
  },
  async create(payload: Omit<EventoCalendario, "id" | "createdAt">, autor: string): Promise<EventoCalendario> {
    await delay();
    const novo: EventoCalendario = { ...payload, id: genId("evt"), createdAt: new Date().toISOString() };
    const all = readList<EventoCalendario>(KEY_CALENDARIO);
    all.unshift(novo);
    writeList(KEY_CALENDARIO, all);
    registrarAuditoria({ tenantId: novo.tenantId, autor, acao: "Criação de Evento no Calendário", modulo: "Calendário Promocional", registroAfetado: novo.titulo });
    return novo;
  },
  async update(id: string, payload: Partial<EventoCalendario>, autor: string): Promise<EventoCalendario | null> {
    await delay();
    const all = readList<EventoCalendario>(KEY_CALENDARIO);
    const idx = all.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_CALENDARIO, all);
    registrarAuditoria({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Evento no Calendário", modulo: "Calendário Promocional", registroAfetado: all[idx].titulo });
    return all[idx];
  },
  async duplicar(id: string, novaData: string, autor: string): Promise<EventoCalendario | null> {
    await delay();
    const all = readList<EventoCalendario>(KEY_CALENDARIO);
    const original = all.find((e) => e.id === id);
    if (!original) return null;
    const copia: EventoCalendario = { ...original, id: genId("evt"), data: novaData, status: "PLANEJADO", createdAt: new Date().toISOString() };
    all.unshift(copia);
    writeList(KEY_CALENDARIO, all);
    registrarAuditoria({ tenantId: copia.tenantId, autor, acao: "Duplicação de Evento no Calendário", modulo: "Calendário Promocional", registroAfetado: copia.titulo });
    return copia;
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<EventoCalendario>(KEY_CALENDARIO);
    const alvo = all.find((e) => e.id === id);
    writeList(KEY_CALENDARIO, all.filter((e) => e.id !== id));
    if (alvo) registrarAuditoria({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Evento no Calendário", modulo: "Calendário Promocional", registroAfetado: alvo.titulo });
  },
};
