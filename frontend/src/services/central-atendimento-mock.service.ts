// Dados auxiliares do módulo Central de Atendimento que ainda não têm suporte
// no backend. A corrida em si (Passageiros, Motoristas, Categorias, criação da
// corrida, aceite de motorista) é 100% real — o que falta é o registro do
// ATENDIMENTO manual (canal, operador, cliente no momento da ligação) e os
// cadastros de Clientes Frequentes / Convênios, que não são conceitos que
// existem no backend atual (Passageiro exige conta de app; aqui o público é
// justamente quem NÃO usa o app). Tudo local/localStorage, mesmo padrão já
// usado em Cercas Geográficas, Diárias (Financeiro) e Boletos (Pagamentos).

import { ServiceCategory } from "./service-categories.service";
import { VeiculoCategoria } from "./veiculos.service";
import { gerarAtendimentoDemo } from "./central-atendimento-demo-seed";

// Enquanto não há backend real do módulo: quando um tenant não tem NENHUM
// registro próprio, as telas exibem dados de exemplo (gerador puro, não
// persiste). Some assim que existir 1 registro real. Remover junto com este
// arquivo quando o backend real entrar.
const DEMO_FALLBACK = true;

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

/* ─── Mapeamento Categoria de Serviço → Categoria de Veículo ────────────── */
// ServiceCategory (módulo Categorias) e VeiculoCategoria (módulo Veículos) são
// enums independentes no backend — o despacho precisa de uma ponte entre eles.

export function categoriaParaVeiculo(categoria: ServiceCategory): VeiculoCategoria {
  switch (categoria.vehicleType) {
    case "MOTO": return "MOTO";
    case "SUV": return "SUV";
    case "VAN": return "VAN";
    case "TAXI": return "PREMIUM";
    case "CARRO": {
      const nome = categoria.name.toLowerCase();
      if (nome.includes("execut")) return "CONFORTO";
      return "ECONOMICO";
    }
    default: return "ECONOMICO";
  }
}

/* ─── Atendimentos (registro de cada solicitação manual) ───────────────── */

export type CanalAtendimento = "TELEFONE" | "WHATSAPP" | "CONVENIO";

export interface AtendimentoManual {
  id: string;
  corridaId: string;
  tenantId: string;
  canal: CanalAtendimento;
  operadorNome: string;
  clienteNome: string;
  clienteTelefone: string;
  convenioId?: string | null;
  categoriaNome: string;
  valorEstimado: number;
  criadoEm: string;
}

const KEY_ATENDIMENTOS = "techdriver-atendimento-atendimentos";

export const atendimentosService = {
  async list(tenantId?: string): Promise<AtendimentoManual[]> {
    await delay();
    const all = readList<AtendimentoManual>(KEY_ATENDIMENTOS);
    const proprios = tenantId ? all.filter((a) => a.tenantId === tenantId) : all;
    const lista = proprios.length === 0 && DEMO_FALLBACK ? gerarAtendimentoDemo(tenantId ?? "").atendimentos : proprios;
    return [...lista].sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime());
  },
  async registrar(payload: Omit<AtendimentoManual, "id" | "criadoEm">): Promise<AtendimentoManual> {
    await delay();
    const novo: AtendimentoManual = { ...payload, id: genId("atend"), criadoEm: new Date().toISOString() };
    const all = readList<AtendimentoManual>(KEY_ATENDIMENTOS);
    all.unshift(novo);
    writeList(KEY_ATENDIMENTOS, all);
    return novo;
  },
  async porCorridaId(corridaId: string): Promise<AtendimentoManual | null> {
    await delay();
    return readList<AtendimentoManual>(KEY_ATENDIMENTOS).find((a) => a.corridaId === corridaId) ?? null;
  },
  async porTelefone(telefone: string): Promise<AtendimentoManual[]> {
    await delay();
    return readList<AtendimentoManual>(KEY_ATENDIMENTOS).filter((a) => a.clienteTelefone === telefone);
  },
};

/* ─── Clientes Frequentes ───────────────────────────────────────────────── */

export interface ClienteFrequente {
  id: string;
  tenantId: string;
  nome: string;
  telefone: string;
  whatsapp?: string;
  enderecoPrincipal: string;
  enderecoSecundario?: string;
  observacoes?: string;
  passageiroId?: string | null;
  criadoEm: string;
}

const KEY_CLIENTES = "techdriver-atendimento-clientes-frequentes";

export const clientesFrequentesService = {
  async list(tenantId?: string): Promise<ClienteFrequente[]> {
    await delay();
    const all = readList<ClienteFrequente>(KEY_CLIENTES);
    const proprios = tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
    return proprios.length === 0 && DEMO_FALLBACK ? gerarAtendimentoDemo(tenantId ?? "").clientes : proprios;
  },
  async buscarPorTelefone(telefone: string): Promise<ClienteFrequente | null> {
    await delay();
    return readList<ClienteFrequente>(KEY_CLIENTES).find((c) => c.telefone === telefone) ?? null;
  },
  async create(payload: Omit<ClienteFrequente, "id" | "criadoEm">): Promise<ClienteFrequente> {
    await delay();
    const novo: ClienteFrequente = { ...payload, id: genId("cliente"), criadoEm: new Date().toISOString() };
    const all = readList<ClienteFrequente>(KEY_CLIENTES);
    all.unshift(novo);
    writeList(KEY_CLIENTES, all);
    return novo;
  },
  async update(id: string, payload: Partial<ClienteFrequente>): Promise<ClienteFrequente | null> {
    await delay();
    const all = readList<ClienteFrequente>(KEY_CLIENTES);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_CLIENTES, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_CLIENTES, readList<ClienteFrequente>(KEY_CLIENTES).filter((c) => c.id !== id));
  },
};

/* ─── Convênios ──────────────────────────────────────────────────────────── */

export interface Convenio {
  id: string;
  tenantId: string;
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  responsavel: string;
  telefone: string;
  email: string;
  observacoes?: string;
  ativo: boolean;
  criadoEm: string;
}

const KEY_CONVENIOS = "techdriver-atendimento-convenios";

export const conveniosService = {
  async list(tenantId?: string): Promise<Convenio[]> {
    await delay();
    const all = readList<Convenio>(KEY_CONVENIOS);
    const proprios = tenantId ? all.filter((c) => c.tenantId === tenantId) : all;
    return proprios.length === 0 && DEMO_FALLBACK ? gerarAtendimentoDemo(tenantId ?? "").convenios : proprios;
  },
  async create(payload: Omit<Convenio, "id" | "criadoEm">): Promise<Convenio> {
    await delay();
    const novo: Convenio = { ...payload, id: genId("convenio"), criadoEm: new Date().toISOString() };
    const all = readList<Convenio>(KEY_CONVENIOS);
    all.unshift(novo);
    writeList(KEY_CONVENIOS, all);
    return novo;
  },
  async update(id: string, payload: Partial<Convenio>): Promise<Convenio | null> {
    await delay();
    const all = readList<Convenio>(KEY_CONVENIOS);
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_CONVENIOS, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_CONVENIOS, readList<Convenio>(KEY_CONVENIOS).filter((c) => c.id !== id));
  },
};

/* ─── Rascunhos de solicitação ──────────────────────────────────────────── */

export interface RascunhoSolicitacao {
  id: string;
  tenantId: string;
  clienteNome: string;
  clienteTelefone: string;
  origemEndereco: string;
  destinoEndereco: string;
  dadosJson: string;
  criadoEm: string;
}

const KEY_RASCUNHOS = "techdriver-atendimento-rascunhos";

export const rascunhosService = {
  async list(tenantId?: string): Promise<RascunhoSolicitacao[]> {
    await delay();
    const all = readList<RascunhoSolicitacao>(KEY_RASCUNHOS);
    return tenantId ? all.filter((r) => r.tenantId === tenantId) : all;
  },
  async salvar(payload: Omit<RascunhoSolicitacao, "id" | "criadoEm">): Promise<RascunhoSolicitacao> {
    await delay();
    const novo: RascunhoSolicitacao = { ...payload, id: genId("rascunho"), criadoEm: new Date().toISOString() };
    const all = readList<RascunhoSolicitacao>(KEY_RASCUNHOS);
    all.unshift(novo);
    writeList(KEY_RASCUNHOS, all);
    return novo;
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_RASCUNHOS, readList<RascunhoSolicitacao>(KEY_RASCUNHOS).filter((r) => r.id !== id));
  },
};

/* ─── Configurações do módulo ───────────────────────────────────────────── */

export interface ConfiguracoesAtendimento {
  permitirTelefone: boolean;
  permitirWhatsapp: boolean;
  permitirAgendadas: boolean;
  despachoAutomatico: boolean;
  tempoMaximoAceitacaoMinutos: number;
  cadastroAutomaticoCliente: boolean;
  historicoEnderecos: boolean;
  enderecosFavoritos: boolean;
}

const DEFAULT_CONFIG: ConfiguracoesAtendimento = {
  permitirTelefone: true,
  permitirWhatsapp: true,
  permitirAgendadas: true,
  despachoAutomatico: false,
  tempoMaximoAceitacaoMinutos: 5,
  cadastroAutomaticoCliente: true,
  historicoEnderecos: true,
  enderecosFavoritos: true,
};

const KEY_CONFIG = "techdriver-atendimento-configuracoes";

export const configuracoesAtendimentoService = {
  async get(): Promise<ConfiguracoesAtendimento> {
    await delay();
    const raw = localStorage.getItem(KEY_CONFIG);
    if (!raw) {
      localStorage.setItem(KEY_CONFIG, JSON.stringify(DEFAULT_CONFIG));
      return DEFAULT_CONFIG;
    }
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesAtendimento;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesAtendimento>): Promise<ConfiguracoesAtendimento> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(KEY_CONFIG, JSON.stringify(atualizado));
    return atualizado;
  },
};
