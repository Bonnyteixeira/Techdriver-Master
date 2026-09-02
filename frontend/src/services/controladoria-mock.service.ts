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

// FASE 3 (bloqueador C3): as configurações fiscais/financeiras da Controladoria
// vivem no BACKEND (`settings`, chaves CONTROLADORIA_*), por tenant, persistidas
// e auditadas — NÃO mais em localStorage. `aliquotaPadrao` default é 0 (o
// domínio não tem 8% embutido — não se inventa tributação). O DRE só reflete o
// que estiver gravado no servidor.
export const configuracoesControladoriaService = {
  async get(): Promise<ConfiguracoesControladoria> {
    const { data } = await api.get("/controladoria/configuracoes");
    return data.data as ConfiguracoesControladoria;
  },
  async update(payload: Partial<ConfiguracoesControladoria>): Promise<ConfiguracoesControladoria> {
    const { data } = await api.put("/controladoria/configuracoes", payload);
    return data.data as ConfiguracoesControladoria;
  },
};

/* ─── Linhas de receita/despesa (shape usado pelo hook que mapeia a DRE) ─── */
// FASE 2/3: `montarReceitasAutomaticas` (agregação financeira no navegador
// sobre `limit:500`, com `new Date()` como data e taxa de cancelamento
// estimada por média) foi REMOVIDA — a fonte oficial é o motor de DRE no
// backend (controladoria.service.ts). Só o tipo permanece: `hooks.ts` mapeia
// as linhas da DRE real neste formato.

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
