// Dados do módulo Marketplace TechDriver que ainda não têm suporte no
// backend (produtos, serviços, clube de benefícios, convênios, seguros,
// cursos, assinaturas, ofertas, pedidos, comissões e a auditoria do próprio
// módulo). Parceiros é a única entidade real — ver
// `services/marketplace-partners.service.ts` (backend/src/marketplace/*).
// Tudo aqui é local/localStorage, mesmo padrão dos módulos Segurança,
// Marketing & Promoções e Central de Suporte.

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

export interface LogAuditoriaMarketplace {
  id: string;
  tenantId: string;
  autor: string;
  acao: string;
  modulo: string;
  registroAfetado: string;
  dataHora: string;
}

const KEY_AUDITORIA = "techdriver-marketplace-auditoria";

export function registrarAuditoriaMarketplace(entry: Omit<LogAuditoriaMarketplace, "id" | "dataHora">): void {
  const all = readList<LogAuditoriaMarketplace>(KEY_AUDITORIA);
  all.unshift({ ...entry, id: genId("audmkt"), dataHora: new Date().toISOString() });
  writeList(KEY_AUDITORIA, all);
}

export const auditoriaMarketplaceService = {
  async list(tenantId?: string): Promise<LogAuditoriaMarketplace[]> {
    await delay();
    const all = readList<LogAuditoriaMarketplace>(KEY_AUDITORIA);
    return (tenantId ? all.filter((l) => l.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime());
  },
};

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

const KEY_PRODUTOS = "techdriver-marketplace-produtos";

export const produtosService = {
  async list(tenantId?: string): Promise<Produto[]> {
    await delay();
    const all = readList<Produto>(KEY_PRODUTOS);
    return (tenantId ? all.filter((p) => p.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Produto, "id" | "createdAt" | "updatedAt">, autor: string): Promise<Produto> {
    await delay();
    const agora = new Date().toISOString();
    const novo: Produto = { ...payload, id: genId("prod"), createdAt: agora, updatedAt: agora };
    const all = readList<Produto>(KEY_PRODUTOS);
    all.unshift(novo);
    writeList(KEY_PRODUTOS, all);
    registrarAuditoriaMarketplace({ tenantId: novo.tenantId, autor, acao: "Criação de Produto", modulo: "Produtos", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<Produto>, autor: string): Promise<Produto | null> {
    await delay();
    const all = readList<Produto>(KEY_PRODUTOS);
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload, updatedAt: new Date().toISOString() };
    writeList(KEY_PRODUTOS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Produto", modulo: "Produtos", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Produto>(KEY_PRODUTOS);
    const alvo = all.find((p) => p.id === id);
    writeList(KEY_PRODUTOS, all.filter((p) => p.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Produto", modulo: "Produtos", registroAfetado: alvo.nome });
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

const KEY_SERVICOS = "techdriver-marketplace-servicos";

export const servicosService = {
  async list(tenantId?: string): Promise<Servico[]> {
    await delay();
    const all = readList<Servico>(KEY_SERVICOS);
    return tenantId ? all.filter((s) => s.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Servico, "id" | "createdAt">, autor: string): Promise<Servico> {
    await delay();
    const novo: Servico = { ...payload, id: genId("serv"), createdAt: new Date().toISOString() };
    const all = readList<Servico>(KEY_SERVICOS);
    all.unshift(novo);
    writeList(KEY_SERVICOS, all);
    registrarAuditoriaMarketplace({ tenantId: novo.tenantId, autor, acao: "Criação de Serviço", modulo: "Serviços", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<Servico>, autor: string): Promise<Servico | null> {
    await delay();
    const all = readList<Servico>(KEY_SERVICOS);
    const idx = all.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_SERVICOS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Serviço", modulo: "Serviços", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Servico>(KEY_SERVICOS);
    const alvo = all.find((s) => s.id === id);
    writeList(KEY_SERVICOS, all.filter((s) => s.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Serviço", modulo: "Serviços", registroAfetado: alvo.nome });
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

const KEY_BENEFICIOS = "techdriver-marketplace-beneficios";

export const beneficiosService = {
  async list(tenantId?: string): Promise<Beneficio[]> {
    await delay();
    const all = readList<Beneficio>(KEY_BENEFICIOS);
    return tenantId ? all.filter((b) => b.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Beneficio, "id" | "createdAt">, autor: string): Promise<Beneficio> {
    await delay();
    const novo: Beneficio = { ...payload, id: genId("benef"), createdAt: new Date().toISOString() };
    const all = readList<Beneficio>(KEY_BENEFICIOS);
    all.unshift(novo);
    writeList(KEY_BENEFICIOS, all);
    registrarAuditoriaMarketplace({ tenantId: novo.tenantId, autor, acao: "Criação de Benefício", modulo: "Clube de Benefícios", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<Beneficio>, autor: string): Promise<Beneficio | null> {
    await delay();
    const all = readList<Beneficio>(KEY_BENEFICIOS);
    const idx = all.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_BENEFICIOS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Benefício", modulo: "Clube de Benefícios", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Beneficio>(KEY_BENEFICIOS);
    const alvo = all.find((b) => b.id === id);
    writeList(KEY_BENEFICIOS, all.filter((b) => b.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Benefício", modulo: "Clube de Benefícios", registroAfetado: alvo.nome });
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

const KEY_CONVENIOS = "techdriver-marketplace-convenios";

export const conveniosService = {
  async list(tenantId?: string): Promise<Convenio[]> {
    await delay();
    const all = readList<Convenio>(KEY_CONVENIOS);
    return tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Convenio, "id" | "createdAt">, autor: string): Promise<Convenio> {
    await delay();
    const novo: Convenio = { ...payload, id: genId("conv"), createdAt: new Date().toISOString() };
    const all = readList<Convenio>(KEY_CONVENIOS);
    all.unshift(novo);
    writeList(KEY_CONVENIOS, all);
    registrarAuditoriaMarketplace({ tenantId: novo.tenantId, autor, acao: "Criação de Convênio", modulo: "Convênios", registroAfetado: novo.nome });
    return novo;
  },
  async update(id: string, payload: Partial<Convenio>, autor: string): Promise<Convenio | null> {
    await delay();
    const all = readList<Convenio>(KEY_CONVENIOS);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_CONVENIOS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Convênio", modulo: "Convênios", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Convenio>(KEY_CONVENIOS);
    const alvo = all.find((c) => c.id === id);
    writeList(KEY_CONVENIOS, all.filter((c) => c.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Convênio", modulo: "Convênios", registroAfetado: alvo.nome });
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

const KEY_SEGUROS = "techdriver-marketplace-seguros";

export const segurosService = {
  async list(tenantId?: string): Promise<Seguro[]> {
    await delay();
    const all = readList<Seguro>(KEY_SEGUROS);
    return tenantId ? all.filter((s) => s.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Seguro, "id" | "createdAt">, autor: string): Promise<Seguro> {
    await delay();
    const novo: Seguro = { ...payload, id: genId("seg"), createdAt: new Date().toISOString() };
    const all = readList<Seguro>(KEY_SEGUROS);
    all.unshift(novo);
    writeList(KEY_SEGUROS, all);
    registrarAuditoriaMarketplace({ tenantId: novo.tenantId, autor, acao: "Criação de Seguro", modulo: "Seguros & Proteções", registroAfetado: novo.produto });
    return novo;
  },
  async update(id: string, payload: Partial<Seguro>, autor: string): Promise<Seguro | null> {
    await delay();
    const all = readList<Seguro>(KEY_SEGUROS);
    const idx = all.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_SEGUROS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Seguro", modulo: "Seguros & Proteções", registroAfetado: all[idx].produto });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Seguro>(KEY_SEGUROS);
    const alvo = all.find((s) => s.id === id);
    writeList(KEY_SEGUROS, all.filter((s) => s.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Seguro", modulo: "Seguros & Proteções", registroAfetado: alvo.produto });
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

const KEY_CURSOS = "techdriver-marketplace-cursos";

export const cursosService = {
  async list(tenantId?: string): Promise<Curso[]> {
    await delay();
    const all = readList<Curso>(KEY_CURSOS);
    return tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Curso, "id" | "createdAt">, autor: string): Promise<Curso> {
    await delay();
    const novo: Curso = { ...payload, id: genId("curso"), createdAt: new Date().toISOString() };
    const all = readList<Curso>(KEY_CURSOS);
    all.unshift(novo);
    writeList(KEY_CURSOS, all);
    registrarAuditoriaMarketplace({ tenantId: novo.tenantId, autor, acao: "Criação de Curso", modulo: "Cursos & Treinamentos", registroAfetado: novo.titulo });
    return novo;
  },
  async update(id: string, payload: Partial<Curso>, autor: string): Promise<Curso | null> {
    await delay();
    const all = readList<Curso>(KEY_CURSOS);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_CURSOS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Curso", modulo: "Cursos & Treinamentos", registroAfetado: all[idx].titulo });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Curso>(KEY_CURSOS);
    const alvo = all.find((c) => c.id === id);
    writeList(KEY_CURSOS, all.filter((c) => c.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Curso", modulo: "Cursos & Treinamentos", registroAfetado: alvo.titulo });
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

const KEY_ASSINATURAS = "techdriver-marketplace-assinaturas";

export const assinaturasService = {
  async list(tenantId?: string): Promise<Assinatura[]> {
    await delay();
    const all = readList<Assinatura>(KEY_ASSINATURAS);
    return tenantId ? all.filter((a) => a.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Assinatura, "id" | "createdAt" | "assinantesAtivos">, autor: string): Promise<Assinatura> {
    await delay();
    const nova: Assinatura = { ...payload, id: genId("assin"), assinantesAtivos: 0, createdAt: new Date().toISOString() };
    const all = readList<Assinatura>(KEY_ASSINATURAS);
    all.unshift(nova);
    writeList(KEY_ASSINATURAS, all);
    registrarAuditoriaMarketplace({ tenantId: nova.tenantId, autor, acao: "Criação de Assinatura", modulo: "Assinaturas", registroAfetado: nova.nome });
    return nova;
  },
  async update(id: string, payload: Partial<Assinatura>, autor: string): Promise<Assinatura | null> {
    await delay();
    const all = readList<Assinatura>(KEY_ASSINATURAS);
    const idx = all.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_ASSINATURAS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Assinatura", modulo: "Assinaturas", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Assinatura>(KEY_ASSINATURAS);
    const alvo = all.find((a) => a.id === id);
    writeList(KEY_ASSINATURAS, all.filter((a) => a.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Assinatura", modulo: "Assinaturas", registroAfetado: alvo.nome });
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

const KEY_OFERTAS = "techdriver-marketplace-ofertas";

export const ofertasService = {
  async list(tenantId?: string): Promise<Oferta[]> {
    await delay();
    const all = readList<Oferta>(KEY_OFERTAS);
    return tenantId ? all.filter((o) => o.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Oferta, "id" | "createdAt" | "quantidadeUsada">, autor: string): Promise<Oferta> {
    await delay();
    const nova: Oferta = { ...payload, id: genId("of"), quantidadeUsada: 0, createdAt: new Date().toISOString() };
    const all = readList<Oferta>(KEY_OFERTAS);
    all.unshift(nova);
    writeList(KEY_OFERTAS, all);
    registrarAuditoriaMarketplace({ tenantId: nova.tenantId, autor, acao: "Criação de Oferta", modulo: "Ofertas", registroAfetado: nova.nome });
    return nova;
  },
  async update(id: string, payload: Partial<Oferta>, autor: string): Promise<Oferta | null> {
    await delay();
    const all = readList<Oferta>(KEY_OFERTAS);
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_OFERTAS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Alteração de Oferta", modulo: "Ofertas", registroAfetado: all[idx].nome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Oferta>(KEY_OFERTAS);
    const alvo = all.find((o) => o.id === id);
    writeList(KEY_OFERTAS, all.filter((o) => o.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Oferta", modulo: "Ofertas", registroAfetado: alvo.nome });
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

const KEY_PEDIDOS = "techdriver-marketplace-pedidos";

export const pedidosService = {
  async list(tenantId?: string): Promise<Pedido[]> {
    await delay();
    const all = readList<Pedido>(KEY_PEDIDOS);
    return (tenantId ? all.filter((p) => p.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  async create(payload: Omit<Pedido, "id" | "numero" | "createdAt">, autor: string): Promise<Pedido> {
    await delay();
    const all = readList<Pedido>(KEY_PEDIDOS);
    const numero = `PED-${new Date().getFullYear()}-${String(all.length + 1).padStart(5, "0")}`;
    const novo: Pedido = { ...payload, id: genId("pedido"), numero, createdAt: new Date().toISOString() };
    all.unshift(novo);
    writeList(KEY_PEDIDOS, all);
    registrarAuditoriaMarketplace({ tenantId: novo.tenantId, autor, acao: "Criação de Pedido", modulo: "Pedidos", registroAfetado: novo.numero });
    return novo;
  },
  async updateStatus(id: string, status: StatusPedido, autor: string): Promise<Pedido | null> {
    await delay();
    const all = readList<Pedido>(KEY_PEDIDOS);
    const idx = all.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status };
    writeList(KEY_PEDIDOS, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: `Pedido marcado como ${status}`, modulo: "Pedidos", registroAfetado: all[idx].numero });
    return all[idx];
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

const KEY_COMISSOES = "techdriver-marketplace-comissoes";

export const comissoesService = {
  async list(tenantId?: string): Promise<Comissao[]> {
    await delay();
    const all = readList<Comissao>(KEY_COMISSOES);
    return tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
  },
  async create(payload: Omit<Comissao, "id" | "createdAt">, autor: string): Promise<Comissao> {
    await delay();
    const nova: Comissao = { ...payload, id: genId("com"), createdAt: new Date().toISOString() };
    const all = readList<Comissao>(KEY_COMISSOES);
    all.unshift(nova);
    writeList(KEY_COMISSOES, all);
    registrarAuditoriaMarketplace({ tenantId: nova.tenantId, autor, acao: "Configuração de Comissão", modulo: "Comissões", registroAfetado: nova.itemNome });
    return nova;
  },
  async marcarPaga(id: string, autor: string): Promise<Comissao | null> {
    await delay();
    const all = readList<Comissao>(KEY_COMISSOES);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status: "PAGA" };
    writeList(KEY_COMISSOES, all);
    registrarAuditoriaMarketplace({ tenantId: all[idx].tenantId, autor, acao: "Comissão paga", modulo: "Comissões", registroAfetado: all[idx].itemNome });
    return all[idx];
  },
  async remove(id: string, autor: string): Promise<void> {
    await delay();
    const all = readList<Comissao>(KEY_COMISSOES);
    const alvo = all.find((c) => c.id === id);
    writeList(KEY_COMISSOES, all.filter((c) => c.id !== id));
    if (alvo) registrarAuditoriaMarketplace({ tenantId: alvo.tenantId, autor, acao: "Exclusão de Comissão", modulo: "Comissões", registroAfetado: alvo.itemNome });
  },
};
