// Módulo Controladoria: camada de gestão financeira gerencial acima do
// Financeiro/Pagamentos/Motoristas/Franquias/Corridas. Receitas e despesas
// manuais, centros de custo e configurações são locais/localStorage (não
// existe essa modelagem no backend); as "Receitas Automáticas" são MONTADAS
// a partir de dados reais já buscados pelas páginas (Payments, Corridas,
// Assinaturas, Royalties, Diárias) — este arquivo só normaliza, nunca busca
// dados reais sozinho, para não duplicar a fonte da verdade dos outros módulos.
import { Payment } from "./payments.service";
import { Corrida } from "./corridas.service";
import { SubscriptionWithDetails } from "./billing-plans.service";
import { ServiceCategory } from "./service-categories.service";
import { DiariaPagamento } from "./financeiro-mock.service";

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

/* ─── Centros de Custo ───────────────────────────────────────────────────── */

export interface CentroCusto {
  id: string;
  tenantId: string;
  nome: string;
  descricao?: string;
  responsavel?: string;
  criadoEm: string;
}

const KEY_CENTROS = "techdriver-controladoria-centros-custo";

export const centrosCustoService = {
  async list(tenantId?: string): Promise<CentroCusto[]> {
    await delay();
    const all = readList<CentroCusto>(KEY_CENTROS);
    return tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
  },
  async create(payload: Omit<CentroCusto, "id" | "criadoEm">): Promise<CentroCusto> {
    await delay();
    const novo: CentroCusto = { ...payload, id: genId("cc"), criadoEm: new Date().toISOString() };
    const all = readList<CentroCusto>(KEY_CENTROS);
    all.unshift(novo);
    writeList(KEY_CENTROS, all);
    return novo;
  },
  async update(id: string, payload: Partial<CentroCusto>): Promise<CentroCusto | null> {
    await delay();
    const all = readList<CentroCusto>(KEY_CENTROS);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_CENTROS, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_CENTROS, readList<CentroCusto>(KEY_CENTROS).filter((c) => c.id !== id));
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

const KEY_RECEITAS = "techdriver-controladoria-receitas-manuais";

export const receitasManuaisService = {
  async list(tenantId?: string): Promise<ReceitaManual[]> {
    await delay();
    const all = readList<ReceitaManual>(KEY_RECEITAS);
    return tenantId ? all.filter((r) => r.tenantId === tenantId) : all;
  },
  async create(payload: Omit<ReceitaManual, "id" | "criadoEm">): Promise<ReceitaManual> {
    await delay();
    const novo: ReceitaManual = { ...payload, id: genId("rec"), criadoEm: new Date().toISOString() };
    const all = readList<ReceitaManual>(KEY_RECEITAS);
    all.unshift(novo);
    writeList(KEY_RECEITAS, all);
    return novo;
  },
  async update(id: string, payload: Partial<ReceitaManual>): Promise<ReceitaManual | null> {
    await delay();
    const all = readList<ReceitaManual>(KEY_RECEITAS);
    const idx = all.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_RECEITAS, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_RECEITAS, readList<ReceitaManual>(KEY_RECEITAS).filter((r) => r.id !== id));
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

const KEY_DESPESAS = "techdriver-controladoria-despesas";

export const despesasService = {
  async list(tenantId?: string): Promise<Despesa[]> {
    await delay();
    const all = readList<Despesa>(KEY_DESPESAS);
    return tenantId ? all.filter((d) => d.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Despesa, "id" | "criadoEm">): Promise<Despesa> {
    await delay();
    const novo: Despesa = { ...payload, id: genId("desp"), criadoEm: new Date().toISOString() };
    const all = readList<Despesa>(KEY_DESPESAS);
    all.unshift(novo);
    writeList(KEY_DESPESAS, all);
    return novo;
  },
  async update(id: string, payload: Partial<Despesa>): Promise<Despesa | null> {
    await delay();
    const all = readList<Despesa>(KEY_DESPESAS);
    const idx = all.findIndex((d) => d.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_DESPESAS, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_DESPESAS, readList<Despesa>(KEY_DESPESAS).filter((d) => d.id !== id));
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
