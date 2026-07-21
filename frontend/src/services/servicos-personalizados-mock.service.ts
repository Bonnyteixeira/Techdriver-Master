// Módulo Serviços Personalizados — dados locais (localStorage), mesmo padrão já
// usado em Central de Atendimento, Cercas Geográficas e Diárias. Não há suporte
// no backend ainda: cada franquia (tenant) cria e gerencia seus próprios
// serviços adicionais de corrida, com precificação, compatibilidade,
// elegibilidade, distribuição financeira, regras e disponibilidade geográfica.
//
// Multi-Tenant: todo registro carrega tenantId. A Matriz (tenantId undefined =
// "toda a rede") apenas visualiza/consolida; quem cria é a franquia.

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

const delay = () => new Promise((resolve) => setTimeout(resolve, 90));

/* ══════════════════════════ TIPOS ══════════════════════════ */

export type DisponibilidadeAlvo = "PASSAGEIRO" | "MOTORISTA" | "AMBOS";
export type ServicoStatus = "ATIVO" | "INATIVO" | "ARQUIVADO";
export type TipoPreco = "FIXO" | "PERCENTUAL" | "KM" | "MINUTO" | "FAIXA" | "DINAMICA";
export type ModoDistribuicao = "PERCENTUAL" | "FIXO" | "HIBRIDO";
export type NivelGeografico = "ESTADO" | "CIDADE" | "BAIRRO";
export type VeiculoTipo = "SEDAN" | "SUV" | "MINIVAN" | "UTILITARIO" | "MOTO" | "COMPACTO";
export type CategoriaCorrida = "ECONOMICA" | "EXECUTIVA" | "BLACK" | "PREMIUM" | "MOTO";

export interface UploadFotosConfig { exigir: boolean; minimo: number; maximo: number; formatos: string; tamanhoMaxMb: number; }
export interface AprovacaoConfig { exigir: boolean; responsavel: string; prazoHoras: number; notificar: boolean; }
export interface MultaConfig { aplicar: boolean; valor: number; }

export interface FaixaPreco { ateKm: number; valor: number; }
export interface PrecificacaoConfig {
  tipo: TipoPreco;
  valor: number;               // valor base (fixo / % / por km / por min)
  faixas: FaixaPreco[];         // usado quando tipo === FAIXA
  dinamica: { horario: boolean; demanda: boolean; regiao: boolean; categoria: boolean };
}

export interface CompatibilidadeConfig {
  aceitaPet: boolean;
  avaliacaoMinima: number;
  tempoPlataformaMeses: number;
  documentacaoObrigatoria: boolean;
  veiculosPermitidos: VeiculoTipo[];
  veiculosBloqueados: VeiculoTipo[];
  categoriasPermitidas: CategoriaCorrida[];
}

export interface DistribuicaoConfig {
  modo: ModoDistribuicao;
  motorista: number;
  franquia: number;
  matriz: number;
}

export interface RegrasConfig {
  exigirConfirmacaoMotorista: boolean;
  exigirConfirmacaoPassageiro: boolean;
  permitirCancelamentoSemMulta: boolean;
  aplicarMulta: boolean;
  bloquearDespachoIncompativel: boolean;
  solicitarObservacao: boolean;
  solicitarUpload: boolean;
  permitirAgendamento: boolean;
  exigirAprovacaoOperacional: boolean;
}

export interface AreaGeografica { id: string; nivel: NivelGeografico; nome: string; disponivel: boolean; }

export interface Servico {
  id: string;
  tenantId: string;
  nome: string;
  nomeInterno: string;
  codigo: string;
  descricao: string;
  categoriaId: string | null;
  icone: string;
  cor: string;
  ordem: number;
  disponibilidade: DisponibilidadeAlvo;
  status: ServicoStatus;
  // recursos adicionais (toggles)
  uploadFotos: UploadFotosConfig;
  aprovacao: AprovacaoConfig;
  permitirAgendamento: boolean;
  obrigatorio: boolean;
  solicitarObservacao: boolean;
  permitirAnexos: boolean;
  multa: MultaConfig;
  exigirConfirmacaoMotorista: boolean;
  exigirConfirmacaoPassageiro: boolean;
  // configurações avançadas
  precificacao: PrecificacaoConfig;
  compatibilidade: CompatibilidadeConfig;
  distribuicao: DistribuicaoConfig;
  regras: RegrasConfig;
  areas: AreaGeografica[];
  // métricas (mock — seedadas de forma estável)
  utilizacao: number;
  receita: number;
  criadoEm: string;
  atualizadoEm: string;
}

export interface CategoriaServico {
  id: string;
  tenantId: string;
  nome: string;
  icone: string;
  cor: string;
  ordem: number;
  status: "ATIVO" | "INATIVO";
}

export type AcaoAuditoria =
  | "CRIACAO" | "EDICAO" | "EXCLUSAO" | "ATIVACAO" | "DESATIVACAO"
  | "ARQUIVAMENTO" | "DUPLICACAO" | "ALTERACAO_PRECO" | "ALTERACAO_REGRAS" | "ALTERACAO_DISTRIBUICAO";

export interface RegistroAuditoria {
  id: string;
  tenantId: string;
  servicoId: string;
  servicoNome: string;
  acao: AcaoAuditoria;
  detalhe: string;
  usuario: string;
  data: string;
}

/* ══════════════════════════ DEFAULTS / FACTORY ══════════════════════════ */

export const CORES_SERVICO = ["#0055FF", "#8B5CF6", "#10B981", "#F59E0B", "#EF4444", "#EC4899", "#06B6D4", "#84CC16"];
export const ICONES_SERVICO = ["PawPrint", "Wifi", "Snowflake", "BatteryCharging", "Luggage", "ShoppingCart", "ShoppingBasket", "MapPin", "Baby", "Crown", "Languages", "Briefcase", "Bike", "Accessibility", "Sparkles", "Gift"];

export function precificacaoPadrao(): PrecificacaoConfig {
  return { tipo: "FIXO", valor: 0, faixas: [], dinamica: { horario: false, demanda: false, regiao: false, categoria: false } };
}
export function compatibilidadePadrao(): CompatibilidadeConfig {
  return { aceitaPet: false, avaliacaoMinima: 0, tempoPlataformaMeses: 0, documentacaoObrigatoria: false, veiculosPermitidos: [], veiculosBloqueados: [], categoriasPermitidas: [] };
}
export function distribuicaoPadrao(): DistribuicaoConfig {
  return { modo: "PERCENTUAL", motorista: 70, franquia: 20, matriz: 10 };
}
export function regrasPadrao(): RegrasConfig {
  return {
    exigirConfirmacaoMotorista: true, exigirConfirmacaoPassageiro: false, permitirCancelamentoSemMulta: true,
    aplicarMulta: false, bloquearDespachoIncompativel: true, solicitarObservacao: false, solicitarUpload: false,
    permitirAgendamento: false, exigirAprovacaoOperacional: false,
  };
}

export function servicoVazio(tenantId: string): Omit<Servico, "id" | "criadoEm" | "atualizadoEm"> {
  return {
    tenantId, nome: "", nomeInterno: "", codigo: "", descricao: "", categoriaId: null,
    icone: "Gift", cor: CORES_SERVICO[0], ordem: 0, disponibilidade: "AMBOS", status: "ATIVO",
    uploadFotos: { exigir: false, minimo: 1, maximo: 3, formatos: "JPG, PNG", tamanhoMaxMb: 5 },
    aprovacao: { exigir: false, responsavel: "", prazoHoras: 24, notificar: true },
    permitirAgendamento: false, obrigatorio: false, solicitarObservacao: false, permitirAnexos: false,
    multa: { aplicar: false, valor: 0 },
    exigirConfirmacaoMotorista: true, exigirConfirmacaoPassageiro: false,
    precificacao: precificacaoPadrao(), compatibilidade: compatibilidadePadrao(),
    distribuicao: distribuicaoPadrao(), regras: regrasPadrao(), areas: [],
    utilizacao: 0, receita: 0,
  };
}

/* ══════════════════════════ TEMPLATES (Tela 04) ══════════════════════════ */

export interface TemplateServico {
  chave: string;
  nome: string;
  descricao: string;
  icone: string;
  cor: string;
  categoriaNome: string;
  precoSugerido: number;
  aplicar: (base: Omit<Servico, "id" | "criadoEm" | "atualizadoEm">) => Omit<Servico, "id" | "criadoEm" | "atualizadoEm">;
}

export const TEMPLATES: TemplateServico[] = [
  { chave: "pet", nome: "Pet", descricao: "Transporte de animais de estimação com conforto e segurança.", icone: "PawPrint", cor: "#10B981", categoriaNome: "Conforto", precoSugerido: 8,
    aplicar: (b) => ({ ...b, nome: "Pet", icone: "PawPrint", cor: "#10B981", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 8 }, compatibilidade: { ...compatibilidadePadrao(), aceitaPet: true, avaliacaoMinima: 4.5 } }) },
  { chave: "mercado", nome: "Compras de Mercado", descricao: "Auxílio no transporte de compras de supermercado.", icone: "ShoppingCart", cor: "#F59E0B", categoriaNome: "Serviços", precoSugerido: 10,
    aplicar: (b) => ({ ...b, nome: "Compras de Mercado", icone: "ShoppingCart", cor: "#F59E0B", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 10 } }) },
  { chave: "atacado", nome: "Compras de Atacado", descricao: "Transporte de volumes maiores de atacado.", icone: "ShoppingBasket", cor: "#EF4444", categoriaNome: "Serviços", precoSugerido: 18,
    aplicar: (b) => ({ ...b, nome: "Compras de Atacado", icone: "ShoppingBasket", cor: "#EF4444", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 18 }, compatibilidade: { ...compatibilidadePadrao(), veiculosPermitidos: ["SUV", "MINIVAN", "UTILITARIO"] } }) },
  { chave: "bagagem", nome: "Bagagem Extra", descricao: "Espaço adicional para bagagens volumosas.", icone: "Luggage", cor: "#8B5CF6", categoriaNome: "Conforto", precoSugerido: 6,
    aplicar: (b) => ({ ...b, nome: "Bagagem Extra", icone: "Luggage", cor: "#8B5CF6", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 6 }, compatibilidade: { ...compatibilidadePadrao(), veiculosPermitidos: ["SEDAN", "SUV", "MINIVAN"] } }) },
  { chave: "cadeirinha", nome: "Cadeirinha Infantil", descricao: "Veículo equipado com cadeirinha para crianças.", icone: "Baby", cor: "#EC4899", categoriaNome: "Conforto", precoSugerido: 7,
    aplicar: (b) => ({ ...b, nome: "Cadeirinha Infantil", icone: "Baby", cor: "#EC4899", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 7 }, regras: { ...regrasPadrao(), exigirConfirmacaoMotorista: true } }) },
  { chave: "executivo", nome: "Veículo Executivo", descricao: "Experiência premium com veículo executivo.", icone: "Crown", cor: "#0055FF", categoriaNome: "Premium", precoSugerido: 15,
    aplicar: (b) => ({ ...b, nome: "Veículo Executivo", icone: "Crown", cor: "#0055FF", precificacao: { ...precificacaoPadrao(), tipo: "PERCENTUAL", valor: 20 }, compatibilidade: { ...compatibilidadePadrao(), categoriasPermitidas: ["EXECUTIVA", "BLACK", "PREMIUM"], avaliacaoMinima: 4.8 } }) },
  { chave: "pcd", nome: "Veículo Adaptado PCD", descricao: "Veículo adaptado para pessoas com deficiência.", icone: "Accessibility", cor: "#06B6D4", categoriaNome: "Acessibilidade", precoSugerido: 0,
    aplicar: (b) => ({ ...b, nome: "Veículo Adaptado PCD", icone: "Accessibility", cor: "#06B6D4", precificacao: precificacaoPadrao(), compatibilidade: { ...compatibilidadePadrao(), veiculosPermitidos: ["MINIVAN", "UTILITARIO"], documentacaoObrigatoria: true } }) },
  { chave: "bicicleta", nome: "Transporte de Bicicletas", descricao: "Suporte para transporte de bicicletas.", icone: "Bike", cor: "#84CC16", categoriaNome: "Serviços", precoSugerido: 9,
    aplicar: (b) => ({ ...b, nome: "Transporte de Bicicletas", icone: "Bike", cor: "#84CC16", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 9 }, compatibilidade: { ...compatibilidadePadrao(), veiculosPermitidos: ["SUV", "MINIVAN", "UTILITARIO"] } }) },
  { chave: "paradas", nome: "Paradas Extras", descricao: "Permite paradas adicionais durante o trajeto.", icone: "MapPin", cor: "#F59E0B", categoriaNome: "Serviços", precoSugerido: 4,
    aplicar: (b) => ({ ...b, nome: "Paradas Extras", icone: "MapPin", cor: "#F59E0B", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 4 } }) },
];

/* ══════════════════════════ STORAGE KEYS ══════════════════════════ */

const KEY_SERVICOS = "techdriver-sp-servicos";
const KEY_CATEGORIAS = "techdriver-sp-categorias";
const KEY_AUDITORIA = "techdriver-sp-auditoria";
const KEY_SEEDED = "techdriver-sp-seeded";

/* ══════════════════════════ SEED (por tenant) ══════════════════════════ */

function seedTenant(tenantId: string): void {
  const seededRaw = localStorage.getItem(KEY_SEEDED);
  const seeded: string[] = seededRaw ? JSON.parse(seededRaw) : [];
  if (seeded.includes(tenantId)) return;

  const cats = readList<CategoriaServico>(KEY_CATEGORIAS);
  const nomesCat = ["Conforto", "Premium", "Serviços", "Acessibilidade"];
  const novasCats: CategoriaServico[] = nomesCat.map((nome, i) => ({
    id: genId("cat"), tenantId, nome, icone: ICONES_SERVICO[i], cor: CORES_SERVICO[i % CORES_SERVICO.length], ordem: i, status: "ATIVO",
  }));
  writeList(KEY_CATEGORIAS, [...cats, ...novasCats]);

  const catConforto = novasCats[0].id;
  const catPremium = novasCats[1].id;
  const servicos = readList<Servico>(KEY_SERVICOS);
  const agora = new Date().toISOString();
  const exemplos: Servico[] = [
    { ...servicoVazio(tenantId), id: genId("srv"), nome: "Pet", nomeInterno: "pet", codigo: "PET", descricao: "Transporte de animais com conforto.", categoriaId: catConforto, icone: "PawPrint", cor: "#10B981", ordem: 0, precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 8 }, compatibilidade: { ...compatibilidadePadrao(), aceitaPet: true, avaliacaoMinima: 4.5 }, utilizacao: 128, receita: 1024, criadoEm: agora, atualizadoEm: agora },
    { ...servicoVazio(tenantId), id: genId("srv"), nome: "Wi-Fi a Bordo", nomeInterno: "wifi", codigo: "WIFI", descricao: "Internet durante a corrida.", categoriaId: catConforto, icone: "Wifi", cor: "#0055FF", ordem: 1, precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 3 }, utilizacao: 86, receita: 258, criadoEm: agora, atualizadoEm: agora },
    { ...servicoVazio(tenantId), id: genId("srv"), nome: "Veículo Executivo", nomeInterno: "executivo", codigo: "EXEC", descricao: "Experiência premium.", categoriaId: catPremium, icone: "Crown", cor: "#8B5CF6", ordem: 2, precificacao: { ...precificacaoPadrao(), tipo: "PERCENTUAL", valor: 20 }, compatibilidade: { ...compatibilidadePadrao(), categoriasPermitidas: ["EXECUTIVA", "BLACK"], avaliacaoMinima: 4.8 }, utilizacao: 54, receita: 972, criadoEm: agora, atualizadoEm: agora },
  ];
  writeList(KEY_SERVICOS, [...servicos, ...exemplos]);

  localStorage.setItem(KEY_SEEDED, JSON.stringify([...seeded, tenantId]));
}

/* ══════════════════════════ AUDITORIA ══════════════════════════ */

export const auditoriaServicosService = {
  async list(tenantId?: string): Promise<RegistroAuditoria[]> {
    await delay();
    const all = readList<RegistroAuditoria>(KEY_AUDITORIA);
    return (tenantId ? all.filter((a) => a.tenantId === tenantId) : all)
      .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  },
  registrar(tenantId: string, servicoId: string, servicoNome: string, acao: AcaoAuditoria, detalhe: string, usuario = "Operador"): void {
    const novo: RegistroAuditoria = { id: genId("aud"), tenantId, servicoId, servicoNome, acao, detalhe, usuario, data: new Date().toISOString() };
    const all = readList<RegistroAuditoria>(KEY_AUDITORIA);
    all.unshift(novo);
    writeList(KEY_AUDITORIA, all);
  },
};

/* ══════════════════════════ CATEGORIAS (Tela 03) ══════════════════════════ */

export const categoriasServicoService = {
  async list(tenantId?: string): Promise<CategoriaServico[]> {
    await delay();
    if (tenantId) seedTenant(tenantId);
    const all = readList<CategoriaServico>(KEY_CATEGORIAS);
    return (tenantId ? all.filter((c) => c.tenantId === tenantId) : all).sort((a, b) => a.ordem - b.ordem);
  },
  async create(payload: Omit<CategoriaServico, "id">): Promise<CategoriaServico> {
    await delay();
    const nova: CategoriaServico = { ...payload, id: genId("cat") };
    const all = readList<CategoriaServico>(KEY_CATEGORIAS);
    all.push(nova);
    writeList(KEY_CATEGORIAS, all);
    return nova;
  },
  async update(id: string, patch: Partial<CategoriaServico>): Promise<CategoriaServico | null> {
    await delay();
    const all = readList<CategoriaServico>(KEY_CATEGORIAS);
    const idx = all.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    all[idx] = { ...all[idx], ...patch };
    writeList(KEY_CATEGORIAS, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_CATEGORIAS, readList<CategoriaServico>(KEY_CATEGORIAS).filter((c) => c.id !== id));
  },
};

/* ══════════════════════════ SERVIÇOS (Tela 02) ══════════════════════════ */

export const servicosPersonalizadosService = {
  async list(tenantId?: string): Promise<Servico[]> {
    await delay();
    if (tenantId) seedTenant(tenantId);
    const all = readList<Servico>(KEY_SERVICOS);
    return (tenantId ? all.filter((s) => s.tenantId === tenantId) : all).sort((a, b) => a.ordem - b.ordem);
  },
  async get(id: string): Promise<Servico | null> {
    await delay();
    return readList<Servico>(KEY_SERVICOS).find((s) => s.id === id) ?? null;
  },
  async create(payload: Omit<Servico, "id" | "criadoEm" | "atualizadoEm">, usuario?: string): Promise<Servico> {
    await delay();
    const agora = new Date().toISOString();
    const novo: Servico = { ...payload, id: genId("srv"), criadoEm: agora, atualizadoEm: agora };
    const all = readList<Servico>(KEY_SERVICOS);
    all.push(novo);
    writeList(KEY_SERVICOS, all);
    auditoriaServicosService.registrar(novo.tenantId, novo.id, novo.nome, "CRIACAO", `Serviço "${novo.nome}" criado.`, usuario);
    return novo;
  },
  async update(id: string, patch: Partial<Servico>, usuario?: string, acao: AcaoAuditoria = "EDICAO", detalhe?: string): Promise<Servico | null> {
    await delay();
    const all = readList<Servico>(KEY_SERVICOS);
    const idx = all.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const atualizado = { ...all[idx], ...patch, atualizadoEm: new Date().toISOString() };
    all[idx] = atualizado;
    writeList(KEY_SERVICOS, all);
    auditoriaServicosService.registrar(atualizado.tenantId, atualizado.id, atualizado.nome, acao, detalhe ?? `Serviço "${atualizado.nome}" atualizado.`, usuario);
    return atualizado;
  },
  async setStatus(id: string, status: ServicoStatus, usuario?: string): Promise<Servico | null> {
    const acao: AcaoAuditoria = status === "ATIVO" ? "ATIVACAO" : status === "ARQUIVADO" ? "ARQUIVAMENTO" : "DESATIVACAO";
    const label = status === "ATIVO" ? "ativado" : status === "ARQUIVADO" ? "arquivado" : "desativado";
    const svc = readList<Servico>(KEY_SERVICOS).find((s) => s.id === id);
    return this.update(id, { status }, usuario, acao, svc ? `Serviço "${svc.nome}" ${label}.` : undefined);
  },
  async duplicate(id: string, usuario?: string): Promise<Servico | null> {
    await delay();
    const all = readList<Servico>(KEY_SERVICOS);
    const orig = all.find((s) => s.id === id);
    if (!orig) return null;
    const agora = new Date().toISOString();
    const copia: Servico = { ...orig, id: genId("srv"), nome: `${orig.nome} (cópia)`, codigo: `${orig.codigo}-2`, utilizacao: 0, receita: 0, criadoEm: agora, atualizadoEm: agora };
    all.push(copia);
    writeList(KEY_SERVICOS, all);
    auditoriaServicosService.registrar(copia.tenantId, copia.id, copia.nome, "DUPLICACAO", `Duplicado a partir de "${orig.nome}".`, usuario);
    return copia;
  },
  async remove(id: string, usuario?: string): Promise<void> {
    await delay();
    const all = readList<Servico>(KEY_SERVICOS);
    const svc = all.find((s) => s.id === id);
    writeList(KEY_SERVICOS, all.filter((s) => s.id !== id));
    if (svc) auditoriaServicosService.registrar(svc.tenantId, svc.id, svc.nome, "EXCLUSAO", `Serviço "${svc.nome}" excluído.`, usuario);
  },
};

/* ══════════════════════════ MÉTRICAS (Dashboard / Relatórios) ══════════════════════════ */

export interface ResumoServicos {
  total: number;
  ativos: number;
  inativos: number;
  arquivados: number;
  receitaTotal: number;
  receitaMotoristas: number;
  receitaFranquias: number;
  receitaMatriz: number;
  corridasComServicos: number;
  taxaUtilizacao: number;      // %
  maisUtilizado: string | null;
}

export function resumoServicos(servicos: Servico[]): ResumoServicos {
  const ativos = servicos.filter((s) => s.status === "ATIVO");
  const receitaTotal = servicos.reduce((acc, s) => acc + s.receita, 0);
  const corridas = servicos.reduce((acc, s) => acc + s.utilizacao, 0);
  const rMot = servicos.reduce((acc, s) => acc + s.receita * (s.distribuicao.modo === "FIXO" ? 0.7 : s.distribuicao.motorista / 100), 0);
  const rFr = servicos.reduce((acc, s) => acc + s.receita * (s.distribuicao.modo === "FIXO" ? 0.2 : s.distribuicao.franquia / 100), 0);
  const rMat = servicos.reduce((acc, s) => acc + s.receita * (s.distribuicao.modo === "FIXO" ? 0.1 : s.distribuicao.matriz / 100), 0);
  const mais = [...servicos].sort((a, b) => b.utilizacao - a.utilizacao)[0] ?? null;
  return {
    total: servicos.length,
    ativos: ativos.length,
    inativos: servicos.filter((s) => s.status === "INATIVO").length,
    arquivados: servicos.filter((s) => s.status === "ARQUIVADO").length,
    receitaTotal, receitaMotoristas: rMot, receitaFranquias: rFr, receitaMatriz: rMat,
    corridasComServicos: corridas,
    taxaUtilizacao: servicos.length ? Math.round((ativos.length / servicos.length) * 100) : 0,
    maisUtilizado: mais?.nome ?? null,
  };
}

export const LABEL_PRECO: Record<TipoPreco, string> = {
  FIXO: "Valor Fixo", PERCENTUAL: "Percentual", KM: "Por Quilômetro", MINUTO: "Por Minuto", FAIXA: "Por Faixa", DINAMICA: "Dinâmica",
};
export const LABEL_ACAO: Record<AcaoAuditoria, string> = {
  CRIACAO: "Criação", EDICAO: "Edição", EXCLUSAO: "Exclusão", ATIVACAO: "Ativação", DESATIVACAO: "Desativação",
  ARQUIVAMENTO: "Arquivamento", DUPLICACAO: "Duplicação", ALTERACAO_PRECO: "Alteração de Preço",
  ALTERACAO_REGRAS: "Alteração de Regras", ALTERACAO_DISTRIBUICAO: "Alteração de Distribuição",
};
export const VEICULOS_TIPO: VeiculoTipo[] = ["SEDAN", "SUV", "MINIVAN", "UTILITARIO", "MOTO", "COMPACTO"];
export const CATEGORIAS_CORRIDA: CategoriaCorrida[] = ["ECONOMICA", "EXECUTIVA", "BLACK", "PREMIUM", "MOTO"];
export const LABEL_VEICULO: Record<VeiculoTipo, string> = { SEDAN: "Sedan", SUV: "SUV", MINIVAN: "Minivan", UTILITARIO: "Utilitário", MOTO: "Moto", COMPACTO: "Compacto" };
export const LABEL_CATEGORIA_CORRIDA: Record<CategoriaCorrida, string> = { ECONOMICA: "Econômica", EXECUTIVA: "Executiva", BLACK: "Black", PREMIUM: "Premium", MOTO: "Moto" };
