// Módulo Serviços Personalizados — real (backend/src/custom-services). Cada
// franquia (tenant) cria e gerencia seus próprios serviços adicionais de
// corrida, com precificação, compatibilidade, elegibilidade, distribuição
// financeira, regras e disponibilidade geográfica. Campos livres de
// configuração (precificacao/compatibilidade/distribuicao/regras/areas/
// uploadFotos/aprovacao/multa/etc.) são persistidos em `config` (JSONB) no
// backend e "achatados" de volta no objeto Servico aqui, pra não precisar
// mudar as 12 telas que já consomem esse shape.
//
// Multi-Tenant: todo registro carrega tenantId. A Matriz (tenantId undefined =
// "toda a rede") apenas visualiza/consolida; quem cria é a franquia.
import api from "./api";
import axios from "axios";

/* ══════════════════════════ TIPOS ══════════════════════════ */

export type DisponibilidadeAlvo = "PASSAGEIRO" | "MOTORISTA" | "AMBOS";
export type ServicoStatus = "ATIVO" | "INATIVO" | "ARQUIVADO";
export type TipoPreco = "FIXO" | "PERCENTUAL" | "KM" | "MINUTO" | "FAIXA" | "DINAMICA";
export type ModoDistribuicao = "PERCENTUAL" | "FIXO" | "HIBRIDO";
export type NivelGeografico = "ESTADO" | "CIDADE" | "BAIRRO";
export type VeiculoTipo = "SEDAN" | "SUV" | "MINIVAN" | "UTILITARIO" | "MOTO" | "COMPACTO";
// CAT-01: compatibilidade de serviço × categoria de corrida usa o ID real da
// ServiceCategory do tenant (service_categories), nunca um enum fixo. O tipo
// abaixo é um alias de `string` mantido só pra não renomear em 12 telas.
export type CategoriaCorrida = string;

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
  // Se o split herda do modelo operacional da franquia (DriverBillingPlan real)
  // ou usa override manual (motorista/franquia acima). Persistido no mesmo
  // `config` JSONB do serviço — antes vivia em localStorage, uma configuração
  // financeira que não sincronizava entre dispositivos/usuários.
  herdarSplitPadrao?: boolean;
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
  // métricas — reais, mas só passam a ter valor > 0 quando uma corrida puder
  // registrar quais serviços personalizados usou (fora do escopo atual)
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

export function mensagemErroServicos(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(", ");
    if (typeof message === "string" && message.trim()) return message;
    return fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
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
  return { modo: "PERCENTUAL", motorista: 70, franquia: 20, matriz: 10, herdarSplitPadrao: true };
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
    aplicar: (b) => ({ ...b, nome: "Veículo Executivo", icone: "Crown", cor: "#0055FF", precificacao: { ...precificacaoPadrao(), tipo: "PERCENTUAL", valor: 20 }, compatibilidade: { ...compatibilidadePadrao(), avaliacaoMinima: 4.8 } }) },
  { chave: "pcd", nome: "Veículo Adaptado PCD", descricao: "Veículo adaptado para pessoas com deficiência.", icone: "Accessibility", cor: "#06B6D4", categoriaNome: "Acessibilidade", precoSugerido: 0,
    aplicar: (b) => ({ ...b, nome: "Veículo Adaptado PCD", icone: "Accessibility", cor: "#06B6D4", precificacao: precificacaoPadrao(), compatibilidade: { ...compatibilidadePadrao(), veiculosPermitidos: ["MINIVAN", "UTILITARIO"], documentacaoObrigatoria: true } }) },
  { chave: "bicicleta", nome: "Transporte de Bicicletas", descricao: "Suporte para transporte de bicicletas.", icone: "Bike", cor: "#84CC16", categoriaNome: "Serviços", precoSugerido: 9,
    aplicar: (b) => ({ ...b, nome: "Transporte de Bicicletas", icone: "Bike", cor: "#84CC16", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 9 }, compatibilidade: { ...compatibilidadePadrao(), veiculosPermitidos: ["SUV", "MINIVAN", "UTILITARIO"] } }) },
  { chave: "paradas", nome: "Paradas Extras", descricao: "Permite paradas adicionais durante o trajeto.", icone: "MapPin", cor: "#F59E0B", categoriaNome: "Serviços", precoSugerido: 4,
    aplicar: (b) => ({ ...b, nome: "Paradas Extras", icone: "MapPin", cor: "#F59E0B", precificacao: { ...precificacaoPadrao(), tipo: "FIXO", valor: 4 } }) },
];

/* ══════════════════════════ ADAPTAÇÃO backend <-> Servico achatado ══════════════════════════ */

const CONFIG_KEYS = [
  "uploadFotos", "aprovacao", "permitirAgendamento", "obrigatorio", "solicitarObservacao", "permitirAnexos",
  "multa", "exigirConfirmacaoMotorista", "exigirConfirmacaoPassageiro", "precificacao", "compatibilidade", "regras", "areas",
] as const;

const SERVICO_API_FIELDS = [
  "nome", "nomeInterno", "codigo", "descricao", "categoriaId", "icone", "cor", "ordem", "disponibilidade", "status",
] as const;

function fromApiRow(row: any): Servico {
  const config = row.config ?? {};
  const base = servicoVazio(row.tenantId);
  return {
    ...base,
    id: row.id, tenantId: row.tenantId, nome: row.nome, nomeInterno: row.nomeInterno ?? "", codigo: row.codigo ?? "",
    descricao: row.descricao ?? "", categoriaId: row.categoriaId ?? null, icone: row.icone, cor: row.cor, ordem: row.ordem,
    disponibilidade: row.disponibilidade, status: row.status,
    utilizacao: row.utilizacao, receita: Number(row.receita),
    criadoEm: row.createdAt, atualizadoEm: row.updatedAt,
    uploadFotos: config.uploadFotos ?? base.uploadFotos,
    aprovacao: config.aprovacao ?? base.aprovacao,
    permitirAgendamento: config.permitirAgendamento ?? base.permitirAgendamento,
    obrigatorio: config.obrigatorio ?? base.obrigatorio,
    solicitarObservacao: config.solicitarObservacao ?? base.solicitarObservacao,
    permitirAnexos: config.permitirAnexos ?? base.permitirAnexos,
    multa: config.multa ?? base.multa,
    exigirConfirmacaoMotorista: config.exigirConfirmacaoMotorista ?? base.exigirConfirmacaoMotorista,
    exigirConfirmacaoPassageiro: config.exigirConfirmacaoPassageiro ?? base.exigirConfirmacaoPassageiro,
    precificacao: config.precificacao ?? base.precificacao,
    compatibilidade: config.compatibilidade ?? base.compatibilidade,
    distribuicao: config.distribuicao ?? base.distribuicao,
    regras: config.regras ?? base.regras,
    areas: config.areas ?? base.areas,
  };
}

function toApiPayload(payload: Partial<Servico>): Record<string, unknown> {
  const config: Record<string, unknown> = {};
  const top: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (key === "distribuicao" || (CONFIG_KEYS as readonly string[]).includes(key)) config[key] = value;
    else if ((SERVICO_API_FIELDS as readonly string[]).includes(key)) top[key] = value;
  }
  return Object.keys(config).length ? { ...top, config } : top;
}

/* ══════════════════════════ AUDITORIA (real, /audit-logs) ══════════════════════════ */

const ACAO_LABEL: Record<string, AcaoAuditoria> = {
  CUSTOM_SERVICE_CRIACAO: "CRIACAO", CUSTOM_SERVICE_EDICAO: "EDICAO", CUSTOM_SERVICE_EXCLUSAO: "EXCLUSAO",
  CUSTOM_SERVICE_ATIVACAO: "ATIVACAO", CUSTOM_SERVICE_DESATIVACAO: "DESATIVACAO", CUSTOM_SERVICE_ARQUIVAMENTO: "ARQUIVAMENTO",
  CUSTOM_SERVICE_DUPLICACAO: "DUPLICACAO",
};

export const auditoriaServicosService = {
  async list(tenantId?: string): Promise<RegistroAuditoria[]> {
    const [logsResp, servicos] = await Promise.all([
      api.get("/audit-logs", { params: { tenantId, resource: "custom_service", limit: 200 } }),
      servicosPersonalizadosService.list(tenantId),
    ]);
    const nomePorId = new Map(servicos.map((s) => [s.id, s.nome]));
    const logs = logsResp.data.data ?? [];
    return logs.map((l: any) => ({
      id: l.id, tenantId: l.tenantId ?? "", servicoId: l.resourceId ?? "",
      servicoNome: nomePorId.get(l.resourceId) ?? "(serviço removido)",
      acao: ACAO_LABEL[l.action] ?? "EDICAO",
      detalhe: `${ACAO_LABEL[l.action] ?? l.action}`,
      usuario: l.userId ?? "—", data: l.createdAt,
    }));
  },
  // Auditoria já é registrada pelo backend em toda mutação — nada a fazer aqui.
  registrar(): void {},
};

/* ══════════════════════════ CATEGORIAS (Tela 03) ══════════════════════════ */

export const categoriasServicoService = {
  async list(tenantId?: string): Promise<CategoriaServico[]> {
    const { data } = await api.get("/custom-services/categories", { params: { tenantId } });
    return data.data ?? [];
  },
  async create(payload: Omit<CategoriaServico, "id">): Promise<CategoriaServico> {
    const { tenantId, ...body } = payload;
    const { nome, icone, cor, ordem, status } = body;
    const { data } = await api.post(`/custom-services/${tenantId}/categories`, { nome, icone, cor, ordem, status });
    return data.data;
  },
  async update(id: string, patch: Partial<CategoriaServico>): Promise<CategoriaServico | null> {
    const { nome, icone, cor, ordem, status } = patch;
    const { data } = await api.patch(`/custom-services/categories/${id}`, { nome, icone, cor, ordem, status });
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/custom-services/categories/${id}`);
  },
};

/* ══════════════════════════ SERVIÇOS (Tela 02) ══════════════════════════ */

export const servicosPersonalizadosService = {
  async list(tenantId?: string): Promise<Servico[]> {
    const { data } = await api.get("/custom-services", { params: { tenantId } });
    return (data.data ?? []).map(fromApiRow);
  },
  async get(id: string): Promise<Servico | null> {
    const { data } = await api.get(`/custom-services/${id}`);
    return data.data ? fromApiRow(data.data) : null;
  },
  // Missão Enterprise Gold Final (achado J) — busca paginada real (LIMIT/
  // OFFSET + COUNT no Postgres) pro seletor "Selecione o Serviço"; `list()`
  // acima continua trazendo tudo de uma vez pros consumidores que precisam
  // do catálogo completo (Dashboard, Relatórios, Analytics, tela principal).
  async search(tenantId: string | undefined, params: { q?: string; limit?: number; offset?: number } = {}): Promise<{ data: Servico[]; total: number }> {
    const { data } = await api.get("/custom-services/search", { params: { tenantId, ...params } });
    return { data: (data.data ?? []).map(fromApiRow), total: data.total ?? 0 };
  },
  // usuario/acao/detalhe eram usados só pra montar o registro de auditoria
  // local — o backend já audita cada mutação sozinho (via JWT), mas os
  // parâmetros seguem aceitos (e ignorados) pra não quebrar as telas que
  // ainda os passam.
  async create(payload: Omit<Servico, "id" | "criadoEm" | "atualizadoEm">, _usuario?: string): Promise<Servico> {
    const { tenantId, ...body } = payload;
    const { data } = await api.post(`/custom-services/${tenantId}`, toApiPayload(body));
    return fromApiRow(data.data);
  },
  async update(id: string, patch: Partial<Servico>, _usuario?: string, _acao?: AcaoAuditoria, _detalhe?: string): Promise<Servico | null> {
    const { data } = await api.patch(`/custom-services/${id}`, toApiPayload(patch));
    return fromApiRow(data.data);
  },
  async setStatus(id: string, status: ServicoStatus, _usuario?: string): Promise<Servico | null> {
    const { data } = await api.patch(`/custom-services/${id}/status`, { status });
    return fromApiRow(data.data);
  },
  async duplicate(id: string, _usuario?: string): Promise<Servico | null> {
    const { data } = await api.post(`/custom-services/${id}/duplicate`);
    return fromApiRow(data.data);
  },
  async remove(id: string, _usuario?: string): Promise<void> {
    await api.delete(`/custom-services/${id}`);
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
  // Gate Final (Achado B) — um serviço com "herdar split padrão" ativado
  // (`distribuicao = {herdarSplitPadrao:true}`, sem motorista/franquia/
  // matriz definidos) fazia `undefined / 100 = NaN`, e por ser um `reduce`
  // (soma), um único serviço nessa condição contaminava o total agregado
  // da franquia inteira em produção. Mesma rede de segurança que o backend
  // (`CustomServicesService.resumo()`) já usa: `?? 70/20/10` por campo.
  const rMot = servicos.reduce((acc, s) => acc + s.receita * (s.distribuicao.modo === "FIXO" ? 0.7 : (s.distribuicao.motorista ?? 70) / 100), 0);
  const rFr = servicos.reduce((acc, s) => acc + s.receita * (s.distribuicao.modo === "FIXO" ? 0.2 : (s.distribuicao.franquia ?? 20) / 100), 0);
  const rMat = servicos.reduce((acc, s) => acc + s.receita * (s.distribuicao.modo === "FIXO" ? 0.1 : (s.distribuicao.matriz ?? 10) / 100), 0);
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
export const LABEL_VEICULO: Record<VeiculoTipo, string> = { SEDAN: "Sedan", SUV: "SUV", MINIVAN: "Minivan", UTILITARIO: "Utilitário", MOTO: "Moto", COMPACTO: "Compacto" };
