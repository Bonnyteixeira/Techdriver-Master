// Módulo Marketplace TechDriver — real (backend/src/marketplace). Parceiros
// continua em services/marketplace-partners.service.ts (já era real, não
// tocado aqui). Nomes denormalizados (parceiroNome/itemNome) são fornecidos
// pelo chamador na criação — o backend não faz lookup, mesmo comportamento
// do mock original.
import api from "./api";

/* ─── Auditoria (real, /audit-logs) ─────────────────────────────────────── */

export interface LogAuditoriaMarketplace {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

const ACAO_LABEL: Record<string, string> = {
  MARKETPLACE_PRODUTO_CRIACAO: "Criação de Produto", MARKETPLACE_PRODUTO_EDICAO: "Alteração de Produto", MARKETPLACE_PRODUTO_EXCLUSAO: "Exclusão de Produto",
  MARKETPLACE_SERVICO_CRIACAO: "Criação de Serviço", MARKETPLACE_SERVICO_EDICAO: "Alteração de Serviço", MARKETPLACE_SERVICO_EXCLUSAO: "Exclusão de Serviço",
  MARKETPLACE_BENEFICIO_CRIACAO: "Criação de Benefício", MARKETPLACE_BENEFICIO_EDICAO: "Alteração de Benefício", MARKETPLACE_BENEFICIO_EXCLUSAO: "Exclusão de Benefício",
  MARKETPLACE_CONVENIO_CRIACAO: "Criação de Convênio", MARKETPLACE_CONVENIO_EDICAO: "Alteração de Convênio", MARKETPLACE_CONVENIO_EXCLUSAO: "Exclusão de Convênio",
  MARKETPLACE_SEGURO_CRIACAO: "Criação de Seguro", MARKETPLACE_SEGURO_EDICAO: "Alteração de Seguro", MARKETPLACE_SEGURO_EXCLUSAO: "Exclusão de Seguro",
  MARKETPLACE_CURSO_CRIACAO: "Criação de Curso", MARKETPLACE_CURSO_EDICAO: "Alteração de Curso", MARKETPLACE_CURSO_EXCLUSAO: "Exclusão de Curso",
  MARKETPLACE_ASSINATURA_CRIACAO: "Criação de Assinatura", MARKETPLACE_ASSINATURA_EDICAO: "Alteração de Assinatura", MARKETPLACE_ASSINATURA_EXCLUSAO: "Exclusão de Assinatura",
  MARKETPLACE_OFERTA_CRIACAO: "Criação de Oferta", MARKETPLACE_OFERTA_EDICAO: "Alteração de Oferta", MARKETPLACE_OFERTA_EXCLUSAO: "Exclusão de Oferta",
  MARKETPLACE_PEDIDO_CRIACAO: "Criação de Pedido",
  MARKETPLACE_COMISSAO_CRIACAO: "Configuração de Comissão", MARKETPLACE_COMISSAO_PAGA: "Comissão paga", MARKETPLACE_COMISSAO_EXCLUSAO: "Exclusão de Comissão",
};
const MODULO_POR_PREFIXO: [string, string][] = [
  ["MARKETPLACE_PRODUTO", "Produtos"], ["MARKETPLACE_SERVICO", "Serviços"], ["MARKETPLACE_BENEFICIO", "Clube de Benefícios"],
  ["MARKETPLACE_CONVENIO", "Convênios"], ["MARKETPLACE_SEGURO", "Seguros & Proteções"], ["MARKETPLACE_CURSO", "Cursos & Treinamentos"],
  ["MARKETPLACE_ASSINATURA", "Assinaturas"], ["MARKETPLACE_OFERTA", "Ofertas"], ["MARKETPLACE_PEDIDO", "Pedidos"], ["MARKETPLACE_COMISSAO", "Comissões"],
];

export const auditoriaMarketplaceService = {
  async list(tenantId?: string): Promise<LogAuditoriaMarketplace[]> {
    const { data } = await api.get("/audit-logs", { params: { tenantId, limit: 200 } });
    return (data.data ?? [])
      .filter((l: any) => l.resource === "marketplace_catalog")
      .map((l: any) => ({
        id: l.id, tenantId: l.tenantId ?? "", autor: l.userId ?? "—",
        acao: ACAO_LABEL[l.action] ?? l.action,
        modulo: MODULO_POR_PREFIXO.find(([p]) => l.action.startsWith(p))?.[1] ?? "Marketplace",
        registroAfetado: l.resourceId ?? "—",
        dataHora: l.createdAt,
      }));
  },
};
// Mantido pelo nome — algumas telas/serviços ainda chamam a função direta em vez do objeto.
export function registrarAuditoriaMarketplace(): void {}

/* ─── Disponibilidade compartilhada (Produtos, Ofertas) ─────────────────── */

export type TipoDisponibilidade = "TODA_REDE" | "FRANQUIA" | "CIDADE";

export interface Disponibilidade {
  tipo: TipoDisponibilidade;
  valor: string; // tenantId da franquia ou nome da cidade, conforme tipo
}

/* ─── Produtos ───────────────────────────────────────────────────────────── */

export type StatusItem = "ATIVO" | "INATIVO";

export interface Produto {
  id: string;
  tenantId: string;
  nome: string;
  sku: string;
  categoria: string;
  subcategoria: string;
  descricao: string;
  fornecedor: string;
  marca: string;
  preco: number;
  precoPromocional: number | null;
  comissaoPercentual: number;
  valorCusto: number;
  quantidade: number;
  estoqueMinimo: number;
  imagemPrincipal: string;
  galeria: string[];
  disponibilidade: Disponibilidade;
  status: StatusItem;
  createdAt: string;
  updatedAt: string;
}

function produtoFromApi(row: any): Produto {
  return { ...row, preco: Number(row.preco), precoPromocional: row.precoPromocional != null ? Number(row.precoPromocional) : null, comissaoPercentual: Number(row.comissaoPercentual), valorCusto: Number(row.valorCusto) };
}

export const produtosService = {
  async list(tenantId?: string): Promise<Produto[]> {
    const { data } = await api.get("/marketplace/products", { params: { tenantId } });
    return (data.data ?? []).map(produtoFromApi);
  },
  async create(payload: Omit<Produto, "id" | "createdAt" | "updatedAt">, _autor?: string): Promise<Produto> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/products`, body);
    return produtoFromApi(data.data);
  },
  async update(id: string, payload: Partial<Produto>, _autor?: string): Promise<Produto | null> {
    const { data } = await api.patch(`/marketplace/products/${id}`, payload);
    return produtoFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/products/${id}`);
  },
};

/* ─── Serviços ───────────────────────────────────────────────────────────── */

export interface Servico {
  id: string;
  tenantId: string;
  nome: string;
  categoria: string;
  descricao: string;
  valor: number;
  tempoMedioMinutos: number;
  fornecedor: string;
  contato: string;
  status: StatusItem;
  createdAt: string;
}

function servicoFromApi(row: any): Servico { return { ...row, valor: Number(row.valor) }; }

export const servicosService = {
  async list(tenantId?: string): Promise<Servico[]> {
    const { data } = await api.get("/marketplace/catalog-services", { params: { tenantId } });
    return (data.data ?? []).map(servicoFromApi);
  },
  async create(payload: Omit<Servico, "id" | "createdAt">, _autor?: string): Promise<Servico> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/catalog-services`, body);
    return servicoFromApi(data.data);
  },
  async update(id: string, payload: Partial<Servico>, _autor?: string): Promise<Servico | null> {
    const { data } = await api.patch(`/marketplace/catalog-services/${id}`, payload);
    return servicoFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/catalog-services/${id}`);
  },
};

/* ─── Clube de Benefícios ────────────────────────────────────────────────── */

export type PublicoBeneficio = "MOTORISTAS" | "PASSAGEIROS" | "FUNCIONARIOS" | "FRANQUEADOS";

export const PUBLICOS_BENEFICIO: { value: PublicoBeneficio; label: string }[] = [
  { value: "MOTORISTAS", label: "Motoristas" },
  { value: "PASSAGEIROS", label: "Passageiros" },
  { value: "FUNCIONARIOS", label: "Funcionários" },
  { value: "FRANQUEADOS", label: "Franqueados" },
];

export interface Beneficio {
  id: string;
  tenantId: string;
  nome: string;
  parceiroId: string;
  parceiroNome: string;
  descricao: string;
  percentualDesconto: number;
  publico: PublicoBeneficio[];
  regras: string;
  validade: string;
  status: StatusItem;
  createdAt: string;
}

function beneficioFromApi(row: any): Beneficio { return { ...row, percentualDesconto: Number(row.percentualDesconto) }; }

export const beneficiosService = {
  async list(tenantId?: string): Promise<Beneficio[]> {
    const { data } = await api.get("/marketplace/benefits", { params: { tenantId } });
    return (data.data ?? []).map(beneficioFromApi);
  },
  async create(payload: Omit<Beneficio, "id" | "createdAt">, _autor?: string): Promise<Beneficio> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/benefits`, body);
    return beneficioFromApi(data.data);
  },
  async update(id: string, payload: Partial<Beneficio>, _autor?: string): Promise<Beneficio | null> {
    const { data } = await api.patch(`/marketplace/benefits/${id}`, payload);
    return beneficioFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/benefits/${id}`);
  },
};

/* ─── Convênios ──────────────────────────────────────────────────────────── */

export type TipoConvenio = "EMPRESA" | "UNIVERSIDADE" | "ESCOLA" | "HOSPITAL" | "HOTEL" | "EVENTO" | "CLUBE" | "ASSOCIACAO";

export const TIPOS_CONVENIO: { value: TipoConvenio; label: string }[] = [
  { value: "EMPRESA", label: "Empresas" },
  { value: "UNIVERSIDADE", label: "Universidades" },
  { value: "ESCOLA", label: "Escolas" },
  { value: "HOSPITAL", label: "Hospitais" },
  { value: "HOTEL", label: "Hotéis" },
  { value: "EVENTO", label: "Eventos" },
  { value: "CLUBE", label: "Clubes" },
  { value: "ASSOCIACAO", label: "Associações" },
];

export interface Convenio {
  id: string;
  tenantId: string;
  tipo: TipoConvenio;
  nome: string;
  cnpj: string;
  responsavel: string;
  telefone: string;
  email: string;
  condicoesComerciais: string;
  validade: string;
  status: StatusItem;
  createdAt: string;
}

export const conveniosService = {
  async list(tenantId?: string): Promise<Convenio[]> {
    const { data } = await api.get("/marketplace/agreements", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<Convenio, "id" | "createdAt">, _autor?: string): Promise<Convenio> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/agreements`, body);
    return data.data;
  },
  async update(id: string, payload: Partial<Convenio>, _autor?: string): Promise<Convenio | null> {
    const { data } = await api.patch(`/marketplace/agreements/${id}`, payload);
    return data.data;
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/agreements/${id}`);
  },
};

/* ─── Seguros & Proteções ────────────────────────────────────────────────── */

export type CategoriaSeguro = "SEGURO_AUTO" | "SEGURO_APP" | "SEGURO_VIDA" | "PROTECAO_VEICULAR" | "ASSISTENCIA_24H" | "SEGURO_EMPRESARIAL";

export const CATEGORIAS_SEGURO: { value: CategoriaSeguro; label: string }[] = [
  { value: "SEGURO_AUTO", label: "Seguro Auto" },
  { value: "SEGURO_APP", label: "Seguro APP" },
  { value: "SEGURO_VIDA", label: "Seguro de Vida" },
  { value: "PROTECAO_VEICULAR", label: "Proteção Veicular" },
  { value: "ASSISTENCIA_24H", label: "Assistência 24h" },
  { value: "SEGURO_EMPRESARIAL", label: "Seguro Empresarial" },
];

export interface Seguro {
  id: string;
  tenantId: string;
  categoria: CategoriaSeguro;
  seguradora: string;
  produto: string;
  cobertura: string;
  valor: number;
  comissaoPercentual: number;
  validade: string;
  status: StatusItem;
  createdAt: string;
}

function seguroFromApi(row: any): Seguro { return { ...row, valor: Number(row.valor), comissaoPercentual: Number(row.comissaoPercentual) }; }

export const segurosService = {
  async list(tenantId?: string): Promise<Seguro[]> {
    const { data } = await api.get("/marketplace/insurances", { params: { tenantId } });
    return (data.data ?? []).map(seguroFromApi);
  },
  async create(payload: Omit<Seguro, "id" | "createdAt">, _autor?: string): Promise<Seguro> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/insurances`, body);
    return seguroFromApi(data.data);
  },
  async update(id: string, payload: Partial<Seguro>, _autor?: string): Promise<Seguro | null> {
    const { data } = await api.patch(`/marketplace/insurances/${id}`, payload);
    return seguroFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/insurances/${id}`);
  },
};

/* ─── Cursos & Treinamentos ──────────────────────────────────────────────── */

export type FormatoCurso = "PRESENCIAL" | "ONLINE" | "HIBRIDO";

export interface Curso {
  id: string;
  tenantId: string;
  titulo: string;
  categoria: string;
  instrutor: string;
  descricao: string;
  cargaHorariaHoras: number;
  certificado: boolean;
  formato: FormatoCurso;
  status: StatusItem;
  createdAt: string;
}

export const cursosService = {
  async list(tenantId?: string): Promise<Curso[]> {
    const { data } = await api.get("/marketplace/courses", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<Curso, "id" | "createdAt">, _autor?: string): Promise<Curso> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/courses`, body);
    return data.data;
  },
  async update(id: string, payload: Partial<Curso>, _autor?: string): Promise<Curso | null> {
    const { data } = await api.patch(`/marketplace/courses/${id}`, payload);
    return data.data;
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/courses/${id}`);
  },
};

/* ─── Assinaturas ────────────────────────────────────────────────────────── */

export type Periodicidade = "MENSAL" | "TRIMESTRAL" | "ANUAL";

export interface Assinatura {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string;
  valor: number;
  periodicidade: Periodicidade;
  beneficios: string[];
  assinantesAtivos: number;
  status: StatusItem;
  createdAt: string;
}

function assinaturaFromApi(row: any): Assinatura { return { ...row, valor: Number(row.valor) }; }

export const assinaturasService = {
  async list(tenantId?: string): Promise<Assinatura[]> {
    const { data } = await api.get("/marketplace/marketplace-subscriptions", { params: { tenantId } });
    return (data.data ?? []).map(assinaturaFromApi);
  },
  async create(payload: Omit<Assinatura, "id" | "createdAt" | "assinantesAtivos">, _autor?: string): Promise<Assinatura> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/marketplace-subscriptions`, body);
    return assinaturaFromApi(data.data);
  },
  async update(id: string, payload: Partial<Assinatura>, _autor?: string): Promise<Assinatura | null> {
    const { data } = await api.patch(`/marketplace/marketplace-subscriptions/${id}`, payload);
    return assinaturaFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/marketplace-subscriptions/${id}`);
  },
};

/* ─── Ofertas ────────────────────────────────────────────────────────────── */

export type TipoAlvoOferta = "PRODUTO" | "SERVICO";
export type TipoDescontoOferta = "PERCENTUAL" | "VALOR_FIXO";

export interface Oferta {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string;
  tipoAlvo: TipoAlvoOferta;
  itemId: string;
  itemNome: string;
  tipoDesconto: TipoDescontoOferta;
  desconto: number;
  validade: string;
  quantidade: number | null;
  quantidadeUsada: number;
  disponibilidade: Disponibilidade;
  status: StatusItem;
  createdAt: string;
}

function ofertaFromApi(row: any): Oferta { return { ...row, desconto: Number(row.desconto) }; }

export const ofertasService = {
  async list(tenantId?: string): Promise<Oferta[]> {
    const { data } = await api.get("/marketplace/offers", { params: { tenantId } });
    return (data.data ?? []).map(ofertaFromApi);
  },
  async create(payload: Omit<Oferta, "id" | "createdAt" | "quantidadeUsada">, _autor?: string): Promise<Oferta> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/offers`, body);
    return ofertaFromApi(data.data);
  },
  async update(id: string, payload: Partial<Oferta>, _autor?: string): Promise<Oferta | null> {
    const { data } = await api.patch(`/marketplace/offers/${id}`, payload);
    return ofertaFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/offers/${id}`);
  },
};

/* ─── Pedidos ────────────────────────────────────────────────────────────── */

export type StatusPedido = "PENDENTE" | "PAGO" | "PROCESSANDO" | "CONCLUIDO" | "CANCELADO";
export type TipoItemPedido = "PRODUTO" | "SERVICO";
export type FormaPagamento = "PIX" | "CARTAO_CREDITO" | "CARTAO_DEBITO" | "SALDO_CARTEIRA" | "BOLETO";

export const STATUS_PEDIDO: { value: StatusPedido; label: string }[] = [
  { value: "PENDENTE", label: "Pendente" }, { value: "PAGO", label: "Pago" }, { value: "PROCESSANDO", label: "Processando" },
  { value: "CONCLUIDO", label: "Concluído" }, { value: "CANCELADO", label: "Cancelado" },
];

export interface Pedido {
  id: string;
  numero: string;
  tenantId: string;
  clienteNome: string;
  tipoItem: TipoItemPedido;
  itemId: string;
  itemNome: string;
  valor: number;
  comissaoPercentual: number;
  parceiroId: string | null;
  parceiroNome: string | null;
  formaPagamento: FormaPagamento;
  status: StatusPedido;
  createdAt: string;
}

function pedidoFromApi(row: any): Pedido { return { ...row, valor: Number(row.valor), comissaoPercentual: Number(row.comissaoPercentual) }; }

export const pedidosService = {
  async list(tenantId?: string): Promise<Pedido[]> {
    const { data } = await api.get("/marketplace/orders", { params: { tenantId } });
    return (data.data ?? []).map(pedidoFromApi);
  },
  async create(payload: Omit<Pedido, "id" | "numero" | "createdAt">, _autor?: string): Promise<Pedido> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/orders`, body);
    return pedidoFromApi(data.data);
  },
  async updateStatus(id: string, status: StatusPedido, _autor?: string): Promise<Pedido | null> {
    const { data } = await api.patch(`/marketplace/orders/${id}/status`, { status });
    return pedidoFromApi(data.data);
  },
};

/* ─── Comissões ──────────────────────────────────────────────────────────── */

export type StatusComissao = "PENDENTE" | "PAGA";

export interface Comissao {
  id: string;
  tenantId: string;
  parceiroId: string | null;
  parceiroNome: string;
  itemNome: string;
  percentual: number;
  valorFixo: number;
  pedidoId: string | null;
  valorGerado: number;
  status: StatusComissao;
  createdAt: string;
}

function comissaoFromApi(row: any): Comissao { return { ...row, percentual: Number(row.percentual), valorFixo: Number(row.valorFixo), valorGerado: Number(row.valorGerado) }; }

export const comissoesService = {
  async list(tenantId?: string): Promise<Comissao[]> {
    const { data } = await api.get("/marketplace/commissions", { params: { tenantId } });
    return (data.data ?? []).map(comissaoFromApi);
  },
  async create(payload: Omit<Comissao, "id" | "createdAt">, _autor?: string): Promise<Comissao> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/marketplace/${tenantId}/commissions`, body);
    return comissaoFromApi(data.data);
  },
  async marcarPaga(id: string, _autor?: string): Promise<Comissao | null> {
    const { data } = await api.patch(`/marketplace/commissions/${id}/pagar`);
    return comissaoFromApi(data.data);
  },
  async remove(id: string, _autor?: string): Promise<void> {
    await api.delete(`/marketplace/commissions/${id}`);
  },
};
