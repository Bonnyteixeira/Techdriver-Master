// Módulo Controladoria: camada de gestão financeira gerencial acima do
// Financeiro/Pagamentos/Motoristas/Franquias/Corridas.
//
// P8 (hardening): Centros de Custo e lançamentos manuais de Receitas/Despesas
// eram locais/localStorage (achado da auditoria — dado financeiro real
// tratado como preferência de navegador) — agora chamam
// backend/src/controladoria real, mantendo os mesmos shapes/assinaturas
// exportados (nenhuma das 11 telas que já usavam este arquivo precisou mudar).
// "Configurações" continua local (mesmo motivo de RH/Contabilidade: não existe
// infraestrutura de enforcement por tenant pra essas preferências ainda).
// "Receitas/Despesas Automáticas" seguem MONTADAS a partir de dados reais já
// buscados pelas páginas (Payments, Corridas, Assinaturas, Royalties,
// Diárias) — este arquivo só normaliza, nunca busca dado real sozinho, pra
// não duplicar a fonte da verdade dos outros módulos.
import api from "./api";
import { Payment } from "./payments.service";
import { Corrida } from "./corridas.service";
import { SubscriptionWithDetails } from "./billing-plans.service";
import { ServiceCategory } from "./service-categories.service";
import { DiariaPagamento } from "./financeiro-mock.service";

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

/* ─── Centros de Custo ───────────────────────────────────────────────────── */

export interface CentroCusto {
  id: string;
  tenantId: string;
  nome: string;
  descricao?: string;
  responsavel?: string;
  criadoEm: string;
}

function normalizarCentroCusto(raw: any): CentroCusto {
  return { id: raw.id, tenantId: raw.tenantId, nome: raw.nome, descricao: raw.descricao ?? undefined, responsavel: raw.responsavel ?? undefined, criadoEm: raw.createdAt };
}

export const centrosCustoService = {
  async list(tenantId?: string): Promise<CentroCusto[]> {
    const { data } = await api.get("/controladoria/centros-custo", { params: tenantId ? { tenantId } : undefined });
    return (data.data ?? []).map(normalizarCentroCusto);
  },
  async create(payload: Omit<CentroCusto, "id" | "criadoEm">): Promise<CentroCusto> {
    const { tenantId, ...corpo } = payload;
    const { data } = await api.post("/controladoria/centros-custo", corpo, { params: tenantId ? { tenantId } : undefined });
    return normalizarCentroCusto(data.data);
  },
  async update(id: string, payload: Partial<CentroCusto>): Promise<CentroCusto | null> {
    const { tenantId, criadoEm, ...corpo } = payload as any;
    const { data } = await api.patch(`/controladoria/centros-custo/${id}`, corpo);
    return normalizarCentroCusto(data.data);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/controladoria/centros-custo/${id}`);
  },
};

/* ─── Receitas Manuais ───────────────────────────────────────────────────── */

export const CATEGORIAS_RECEITA_MANUAL = ["Patrocínio", "Publicidade", "Parcerias", "Serviços", "Outras Receitas"] as const;
/** Texto livre — o usuário pode criar categorias novas além das sugeridas acima. */
export type CategoriaReceitaManual = string;

export interface ReceitaManual {
  id: string;
  tenantId: string;
  descricao: string;
  categoria: CategoriaReceitaManual;
  centroCustoId: string | null;
  valor: number;
  data: string;
  observacao?: string;
  criadoEm: string;
}

function normalizarReceitaManual(raw: any): ReceitaManual {
  return {
    id: raw.id, tenantId: raw.tenantId, descricao: raw.descricao, categoria: raw.categoria,
    centroCustoId: raw.centroCustoId, valor: Number(raw.valor), data: raw.data,
    observacao: raw.observacao ?? undefined, criadoEm: raw.createdAt,
  };
}

export const receitasManuaisService = {
  async list(tenantId?: string): Promise<ReceitaManual[]> {
    const { data } = await api.get("/controladoria/lancamentos", { params: { tipo: "RECEITA", ...(tenantId ? { tenantId } : {}) } });
    return (data.data ?? []).map(normalizarReceitaManual);
  },
  async create(payload: Omit<ReceitaManual, "id" | "criadoEm">): Promise<ReceitaManual> {
    const { tenantId, ...corpo } = payload;
    const { data } = await api.post("/controladoria/lancamentos", { ...corpo, tipo: "RECEITA" }, { params: tenantId ? { tenantId } : undefined });
    return normalizarReceitaManual(data.data);
  },
  async update(id: string, payload: Partial<ReceitaManual>): Promise<ReceitaManual | null> {
    const { tenantId, criadoEm, ...corpo } = payload as any;
    const { data } = await api.patch(`/controladoria/lancamentos/${id}`, corpo);
    return normalizarReceitaManual(data.data);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/controladoria/lancamentos/${id}`);
  },
};

/* ─── Despesas ────────────────────────────────────────────────────────────── */

export const CATEGORIAS_DESPESA = ["Salários", "Marketing", "Tecnologia", "Infraestrutura", "Contabilidade", "Terceiros", "Outros Custos"] as const;
/** Texto livre — o usuário pode criar categorias novas além das sugeridas acima. */
export type CategoriaDespesa = string;
export type StatusDespesa = "PAGO" | "PENDENTE" | "VENCIDO" | "CANCELADO";
export type FormaPagamentoDespesa = "PIX" | "BOLETO" | "CARTAO" | "TRANSFERENCIA" | "DINHEIRO";
export type PeriodicidadeDespesa = "MENSAL" | "SEMANAL" | "ANUAL";

export interface Despesa {
  id: string;
  tenantId: string;
  descricao: string;
  categoria: CategoriaDespesa;
  fornecedor?: string;
  centroCustoId: string | null;
  formaPagamento: FormaPagamentoDespesa;
  documentoFiscal?: string;
  valor: number;
  competencia: string;
  vencimento: string;
  dataPagamento?: string | null;
  status: StatusDespesa;
  anexo?: string | null;
  anexoNome?: string | null;
  recorrente: boolean;
  periodicidade?: PeriodicidadeDespesa | null;
  criadoEm: string;
}

function normalizarDespesa(raw: any): Despesa {
  return {
    id: raw.id, tenantId: raw.tenantId, descricao: raw.descricao, categoria: raw.categoria,
    fornecedor: raw.fornecedor ?? undefined, centroCustoId: raw.centroCustoId,
    formaPagamento: raw.formaPagamento, documentoFiscal: raw.documentoFiscal ?? undefined,
    valor: Number(raw.valor), competencia: raw.competencia, vencimento: raw.vencimento,
    dataPagamento: raw.dataPagamento ?? null, status: raw.status,
    anexo: raw.anexoBase64 ?? null, anexoNome: raw.anexoNome ?? null,
    recorrente: raw.recorrente, periodicidade: raw.periodicidade ?? null, criadoEm: raw.createdAt,
  };
}

export const despesasService = {
  async list(tenantId?: string): Promise<Despesa[]> {
    const { data } = await api.get("/controladoria/lancamentos", { params: { tipo: "DESPESA", ...(tenantId ? { tenantId } : {}) } });
    return (data.data ?? []).map(normalizarDespesa);
  },
  async create(payload: Omit<Despesa, "id" | "criadoEm">): Promise<Despesa> {
    const { tenantId, anexo, ...resto } = payload as any;
    // Backend guarda uma data de referência única (`data`) além dos campos
    // próprios de despesa — usamos o vencimento, que é sempre preenchido.
    const corpo = { ...resto, data: resto.vencimento, anexoBase64: anexo ?? undefined };
    const { data } = await api.post("/controladoria/lancamentos", { ...corpo, tipo: "DESPESA" }, { params: tenantId ? { tenantId } : undefined });
    return normalizarDespesa(data.data);
  },
  async update(id: string, payload: Partial<Despesa>): Promise<Despesa | null> {
    const { tenantId, criadoEm, anexo, ...resto } = payload as any;
    const corpo = { ...resto, ...(anexo !== undefined ? { anexoBase64: anexo } : {}) };
    const { data } = await api.patch(`/controladoria/lancamentos/${id}`, corpo);
    return normalizarDespesa(data.data);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/controladoria/lancamentos/${id}`);
  },
};

/* ─── Configurações do módulo ────────────────────────────────────────────── */

export interface ConfiguracoesControladoria {
  aliquotaPadrao: number;
  regimeTributario: "SIMPLES_NACIONAL" | "LUCRO_PRESUMIDO" | "LUCRO_REAL";
  competenciaFiscal: "MENSAL" | "TRIMESTRAL";
  moeda: "BRL" | "USD" | "EUR";
  formatoMonetario: "1.234,56" | "1,234.56";
  centrosCustoPadrao: string;
  integracaoFinanceiro: boolean;
  integracaoPagamentos: boolean;
  integracaoContabilidade: boolean;
  /** Cobrada uma vez da franquia — como não há data de adesão registrada no
   *  sistema ainda, hoje é aplicada mensalmente (mesma limitação da mensalidade
   *  de suporte); quando existir data de adesão, passa a ser cobrada só uma vez. */
  taxaImplantacaoPadrao: number;
  taxaSuporteMensal: number;
}

const DEFAULT_CONFIG_CTRL: ConfiguracoesControladoria = {
  aliquotaPadrao: 8,
  regimeTributario: "SIMPLES_NACIONAL",
  competenciaFiscal: "MENSAL",
  moeda: "BRL",
  formatoMonetario: "1.234,56",
  centrosCustoPadrao: "Operações, Marketing, Financeiro, Tecnologia",
  integracaoFinanceiro: true,
  integracaoPagamentos: true,
  integracaoContabilidade: false,
  taxaImplantacaoPadrao: 5000,
  taxaSuporteMensal: 500,
};

const KEY_CONFIG_CTRL = "techdriver-controladoria-configuracoes";

export const configuracoesControladoriaService = {
  async get(): Promise<ConfiguracoesControladoria> {
    await delay();
    const raw = localStorage.getItem(KEY_CONFIG_CTRL);
    if (!raw) {
      localStorage.setItem(KEY_CONFIG_CTRL, JSON.stringify(DEFAULT_CONFIG_CTRL));
      return DEFAULT_CONFIG_CTRL;
    }
    try {
      return { ...DEFAULT_CONFIG_CTRL, ...JSON.parse(raw) } as ConfiguracoesControladoria;
    } catch {
      return DEFAULT_CONFIG_CTRL;
    }
  },
  async update(payload: Partial<ConfiguracoesControladoria>): Promise<ConfiguracoesControladoria> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEY_CONFIG_CTRL, JSON.stringify(atualizado));
    return atualizado;
  },
};

/* ─── Receitas/Despesas Automáticas (montadas a partir de dados reais) ──── */

export type OrigemLinhaReceita = "Pagamentos" | "Assinaturas" | "Royalties" | "Diárias" | "Cancelamentos" | "Taxa de Implantação" | "Taxa de Suporte";

export interface LinhaReceitaAutomatica {
  id: string;
  descricao: string;
  categoria: string;
  origem: OrigemLinhaReceita;
  valor: number;
  data: string;
  tenantId: string;
}

/** Valores que a franquia deve à Matriz (royalties, taxa de implantação, taxa de
 *  suporte/mensalidade). Do ponto de vista de quem está vendo os dados, o mesmo
 *  lançamento é receita (Matriz recebendo) OU despesa (franqueado pagando) —
 *  nunca as duas coisas para o mesmo usuário. */
export function montarReceitasAutomaticas(input: {
  isMaster: boolean;
  payments: Payment[];
  assinaturas: SubscriptionWithDetails[];
  royaltiesPorTenant: { tenantId: string; nomeTenant: string; valor: number }[];
  taxasFranquiaPorTenant: { tenantId: string; nomeTenant: string; taxaImplantacao: number; taxaSuporte: number }[];
  diarias: DiariaPagamento[];
  corridas: Corrida[];
  categorias: ServiceCategory[];
}): { receitas: LinhaReceitaAutomatica[]; despesas: LinhaReceitaAutomatica[] } {
  const receitas: LinhaReceitaAutomatica[] = [];
  const despesas: LinhaReceitaAutomatica[] = [];

  // Receita da plataforma por corrida = taxa administrativa retida (platformFee), não o valor
  // bruto da corrida (que inclui o repasse ao motorista e não é receita da empresa).
  input.payments.filter((p) => p.status === "APROVADO" && p.platformFee > 0).forEach((p) => {
    receitas.push({ id: `pg-${p.id}`, descricao: `Taxa administrativa — Corrida #${p.rideId.slice(0, 8)}`, categoria: "Taxas Administrativas", origem: "Pagamentos", valor: p.platformFee, data: p.createdAt, tenantId: p.tenantId });
  });

  input.assinaturas.filter((a) => a.status === "ATIVO").forEach((a) => {
    receitas.push({ id: `sub-${a.id}`, descricao: `Assinatura — ${a.motoristaNome}`, categoria: "Assinaturas", origem: "Assinaturas", valor: a.planoValor, data: a.startedAt, tenantId: a.tenantId });
  });

  // Royalties, taxa de implantação e taxa de suporte: receita da Matriz, despesa do franqueado.
  input.royaltiesPorTenant.filter((r) => r.valor > 0).forEach((r) => {
    const alvo = input.isMaster ? receitas : despesas;
    alvo.push({ id: `roy-${r.tenantId}`, descricao: input.isMaster ? `Royalties — ${r.nomeTenant}` : "Royalties devidos à Plataforma", categoria: "Royalties", origem: "Royalties", valor: r.valor, data: new Date().toISOString(), tenantId: r.tenantId });
  });

  input.taxasFranquiaPorTenant.forEach((t) => {
    const alvo = input.isMaster ? receitas : despesas;
    if (t.taxaImplantacao > 0) alvo.push({ id: `impl-${t.tenantId}`, descricao: input.isMaster ? `Taxa de Implantação — ${t.nomeTenant}` : "Taxa de Implantação devida à Plataforma", categoria: "Taxa de Implantação", origem: "Taxa de Implantação", valor: t.taxaImplantacao, data: new Date().toISOString(), tenantId: t.tenantId });
    if (t.taxaSuporte > 0) alvo.push({ id: `sup-${t.tenantId}`, descricao: input.isMaster ? `Taxa de Suporte (Mensalidade) — ${t.nomeTenant}` : "Taxa de Suporte (Mensalidade) devida à Plataforma", categoria: "Taxa de Suporte", origem: "Taxa de Suporte", valor: t.taxaSuporte, data: new Date().toISOString(), tenantId: t.tenantId });
  });

  input.diarias.filter((d) => d.status === "PAGA").forEach((d) => {
    receitas.push({ id: `diaria-${d.id}`, descricao: `Diária — ${d.motoristaNome}`, categoria: "Diárias", origem: "Diárias", valor: d.valor, data: d.data, tenantId: d.tenantId });
  });

  const canceladasPorTenant = new Map<string, number>();
  input.corridas.filter((c) => c.status === "CANCELADA").forEach((c) => canceladasPorTenant.set(c.tenantId, (canceladasPorTenant.get(c.tenantId) ?? 0) + 1));
  const taxasComFee = input.categorias.map((c) => c.cancellationFee ?? 0).filter((v) => v > 0);
  const taxaMediaCancelamento = taxasComFee.length ? taxasComFee.reduce((s, v) => s + v, 0) / taxasComFee.length : 0;
  if (taxaMediaCancelamento > 0) {
    canceladasPorTenant.forEach((qtd, tenantId) => {
      receitas.push({ id: `canc-${tenantId}`, descricao: `Taxas de Cancelamento (${qtd} corrida${qtd > 1 ? "s" : ""})`, categoria: "Taxas de Cancelamento", origem: "Cancelamentos", valor: qtd * taxaMediaCancelamento, data: new Date().toISOString(), tenantId });
    });
  }

  const porData = (a: LinhaReceitaAutomatica, b: LinhaReceitaAutomatica) => new Date(b.data).getTime() - new Date(a.data).getTime();
  return { receitas: receitas.sort(porData), despesas: despesas.sort(porData) };
}
