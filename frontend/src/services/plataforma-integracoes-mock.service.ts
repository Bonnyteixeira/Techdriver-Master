// Módulo Plataforma & Integrações: centro tecnológico da TechDriver — só
// acessado pela Matriz (nunca por franqueados). Não há backend dedicado para
// a maior parte destas telas (Gateways múltiplos, Roteamento Financeiro,
// WhatsApp, IA, White Label, Aplicativo Mobile, Auditoria) — mesmo padrão
// local/localStorage já usado em Central de Notificações/Central de Despacho.
// A chave de API do Google Maps é a exceção: continua usando o backend real
// de configurações (`settings.service.ts`, chave GOOGLE_MAPS_API_KEY) porque
// Central Operacional Live e Mapa de Calor já leem esse mesmo valor.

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

function readRecord<T>(key: string, padrao: T): T {
  const raw = localStorage.getItem(key);
  if (!raw) return padrao;
  try { return { ...padrao, ...JSON.parse(raw) } as T; } catch { return padrao; }
}

function writeRecord<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

export type StatusApi = "ATIVO" | "INATIVO" | "ERRO";

/* ─── Aplicativo Mobile ───────────────────────────────────────────────────── */

export interface AplicativoMobileConfig {
  splashUrl: string | null;
  welcomeUrl: string | null;
  paisCidadeUrl: string | null;
  perfilUrl: string | null;
  publicadoEm: string | null;
}

const KEY_APP = "techdriver-plataforma-aplicativo-mobile";
const DEFAULT_APP: AplicativoMobileConfig = {
  splashUrl: null, welcomeUrl: null, paisCidadeUrl: null, perfilUrl: null, publicadoEm: null,
};

export const aplicativoMobileService = {
  async get(): Promise<AplicativoMobileConfig> { await delay(); return readRecord(KEY_APP, DEFAULT_APP); },
  async update(payload: Partial<AplicativoMobileConfig>): Promise<AplicativoMobileConfig> {
    await delay();
    const novo = { ...readRecord(KEY_APP, DEFAULT_APP), ...payload };
    writeRecord(KEY_APP, novo);
    return novo;
  },
  async publicar(): Promise<AplicativoMobileConfig> {
    return aplicativoMobileService.update({ publicadoEm: new Date().toISOString() });
  },
};

/* ─── Google Maps — APIs suportadas (complementar à key global real) ────── */

export const APIS_GOOGLE_MAPS_SUPORTADAS = ["Maps SDK Android", "Maps SDK iOS", "Places API", "Geocoding API", "Routes API", "Directions API"] as const;

export interface ApiGoogleMaps {
  id: string;
  nome: string;
  apiKey: string;
  descricao: string;
  status: StatusApi;
  ultimoTeste: string | null;
}

const KEY_MAPS_APIS = "techdriver-plataforma-google-maps-apis";

export const apisGoogleMapsService = {
  async list(): Promise<ApiGoogleMaps[]> { await delay(); return readList<ApiGoogleMaps>(KEY_MAPS_APIS); },
  async create(payload: Omit<ApiGoogleMaps, "id" | "ultimoTeste">): Promise<ApiGoogleMaps> {
    await delay();
    const novo: ApiGoogleMaps = { ...payload, id: genId("gmaps"), ultimoTeste: null };
    const all = readList<ApiGoogleMaps>(KEY_MAPS_APIS);
    all.push(novo);
    writeList(KEY_MAPS_APIS, all);
    return novo;
  },
  async testar(id: string): Promise<ApiGoogleMaps | null> {
    await delay();
    const all = readList<ApiGoogleMaps>(KEY_MAPS_APIS);
    const idx = all.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status: all[idx].apiKey.trim().length >= 8 ? "ATIVO" : "ERRO", ultimoTeste: new Date().toISOString() };
    writeList(KEY_MAPS_APIS, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_MAPS_APIS, readList<ApiGoogleMaps>(KEY_MAPS_APIS).filter((a) => a.id !== id));
  },
};

/* ─── WhatsApp ────────────────────────────────────────────────────────────── */

export const PROVEDORES_WHATSAPP = ["Meta Business (API Oficial)", "Twilio", "Zenvia", "Gupshup", "360dialog", "Outro"] as const;

export type TipoIntegracaoWhatsApp = "API_OFICIAL" | "QR_CODE";
export type StatusWhatsApp = "CONECTADO" | "DESCONECTADO" | "CONECTANDO" | "ERRO";

export interface ConfigWhatsApp {
  tipo: TipoIntegracaoWhatsApp;
  fornecedor: string;
  apiKey: string;
  webhook: string;
  numero: string;
  qrCodeGeradoEm: string | null;
  status: StatusWhatsApp;
  ultimaConexao: string | null;
}

const KEY_WHATSAPP = "techdriver-plataforma-whatsapp";
const DEFAULT_WHATSAPP: ConfigWhatsApp = {
  tipo: "API_OFICIAL", fornecedor: "", apiKey: "", webhook: "", numero: "",
  qrCodeGeradoEm: null, status: "DESCONECTADO", ultimaConexao: null,
};

export const whatsappService = {
  async get(): Promise<ConfigWhatsApp> { await delay(); return readRecord(KEY_WHATSAPP, DEFAULT_WHATSAPP); },
  async update(payload: Partial<ConfigWhatsApp>): Promise<ConfigWhatsApp> {
    await delay();
    const novo = { ...readRecord(KEY_WHATSAPP, DEFAULT_WHATSAPP), ...payload };
    writeRecord(KEY_WHATSAPP, novo);
    return novo;
  },
  async gerarQrCode(): Promise<ConfigWhatsApp> {
    return whatsappService.update({ qrCodeGeradoEm: new Date().toISOString(), status: "CONECTANDO" });
  },
  async testarConexao(): Promise<ConfigWhatsApp> {
    await delay();
    const atual = readRecord(KEY_WHATSAPP, DEFAULT_WHATSAPP);
    const conectado = atual.tipo === "API_OFICIAL" ? atual.apiKey.trim().length >= 8 : !!atual.qrCodeGeradoEm;
    const novo: ConfigWhatsApp = { ...atual, status: conectado ? "CONECTADO" : "ERRO", ultimaConexao: conectado ? new Date().toISOString() : atual.ultimaConexao };
    writeRecord(KEY_WHATSAPP, novo);
    return novo;
  },
};

/* ─── Gateways de Pagamento ───────────────────────────────────────────────── */

export const PROVEDORES_GATEWAY = ["Mercado Pago", "Asaas", "Pagar.me", "Stripe", "PagSeguro", "Cielo", "Rede", "GetNet", "Iugu", "Outro"] as const;

export const SERVICOS_GATEWAY = ["PIX", "Cartão", "Boleto", "Assinatura", "Parcelamento", "Split", "Link de Pagamento"] as const;
export type ServicoGateway = typeof SERVICOS_GATEWAY[number];
export type StatusGateway = "ATIVO" | "INATIVO" | "ERRO";

export interface Gateway {
  id: string;
  nome: string;
  fornecedor: string;
  publicKey: string;
  secretKey: string;
  webhook: string;
  descricao: string;
  servicos: ServicoGateway[];
  status: StatusGateway;
  ultimoTeste: string | null;
  criadoEm: string;
}

const KEY_GATEWAYS = "techdriver-plataforma-gateways";

export const gatewaysService = {
  async list(): Promise<Gateway[]> { await delay(); return readList<Gateway>(KEY_GATEWAYS); },
  async create(payload: Omit<Gateway, "id" | "criadoEm" | "ultimoTeste" | "status">): Promise<Gateway> {
    await delay();
    const novo: Gateway = { ...payload, id: genId("gw"), criadoEm: new Date().toISOString(), ultimoTeste: null, status: "INATIVO" };
    const all = readList<Gateway>(KEY_GATEWAYS);
    all.push(novo);
    writeList(KEY_GATEWAYS, all);
    return novo;
  },
  async update(id: string, payload: Partial<Gateway>): Promise<Gateway | null> {
    await delay();
    const all = readList<Gateway>(KEY_GATEWAYS);
    const idx = all.findIndex((g) => g.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    writeList(KEY_GATEWAYS, all);
    return all[idx];
  },
  async testar(id: string): Promise<Gateway | null> {
    await delay();
    const all = readList<Gateway>(KEY_GATEWAYS);
    const idx = all.findIndex((g) => g.id === id);
    if (idx === -1) return null;
    const ok = all[idx].publicKey.trim().length >= 4 && all[idx].secretKey.trim().length >= 4;
    all[idx] = { ...all[idx], status: ok ? "ATIVO" : "ERRO", ultimoTeste: new Date().toISOString() };
    writeList(KEY_GATEWAYS, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_GATEWAYS, readList<Gateway>(KEY_GATEWAYS).filter((g) => g.id !== id));
  },
};

/* ─── Roteamento Financeiro ───────────────────────────────────────────────── */

export interface RoteamentoFinanceiro {
  cobrancaFranquias: string | null;
  assinaturasMotoristas: string | null;
  pix: string | null;
  cartaoCredito: string | null;
  parcelamento: string | null;
  boleto: string | null;
  diarias: string | null;
  pagamentosFuturos: string | null;
}

const KEY_ROTEAMENTO = "techdriver-plataforma-roteamento-financeiro";
const DEFAULT_ROTEAMENTO: RoteamentoFinanceiro = {
  cobrancaFranquias: null, assinaturasMotoristas: null, pix: null, cartaoCredito: null,
  parcelamento: null, boleto: null, diarias: null, pagamentosFuturos: null,
};

export const roteamentoFinanceiroService = {
  async get(): Promise<RoteamentoFinanceiro> { await delay(); return readRecord(KEY_ROTEAMENTO, DEFAULT_ROTEAMENTO); },
  async update(payload: Partial<RoteamentoFinanceiro>): Promise<RoteamentoFinanceiro> {
    await delay();
    const novo = { ...readRecord(KEY_ROTEAMENTO, DEFAULT_ROTEAMENTO), ...payload };
    writeRecord(KEY_ROTEAMENTO, novo);
    return novo;
  },
};

/* ─── Inteligência Artificial ─────────────────────────────────────────────── */

export const PROVEDORES_IA = ["OpenAI", "Anthropic", "Google Gemini", "DeepSeek", "Outros"] as const;

export interface IntegracaoIA {
  id: string;
  nome: string;
  fornecedor: string;
  apiKey: string;
  modelo: string;
  status: StatusApi;
  ultimoTeste: string | null;
  criadoEm: string;
}

const KEY_IA = "techdriver-plataforma-ia";

export const integracoesIaService = {
  async list(): Promise<IntegracaoIA[]> { await delay(); return readList<IntegracaoIA>(KEY_IA); },
  async create(payload: Omit<IntegracaoIA, "id" | "criadoEm" | "ultimoTeste" | "status">): Promise<IntegracaoIA> {
    await delay();
    const novo: IntegracaoIA = { ...payload, id: genId("ia"), criadoEm: new Date().toISOString(), ultimoTeste: null, status: "INATIVO" };
    const all = readList<IntegracaoIA>(KEY_IA);
    all.push(novo);
    writeList(KEY_IA, all);
    return novo;
  },
  async testar(id: string): Promise<IntegracaoIA | null> {
    await delay();
    const all = readList<IntegracaoIA>(KEY_IA);
    const idx = all.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], status: all[idx].apiKey.trim().length >= 8 ? "ATIVO" : "ERRO", ultimoTeste: new Date().toISOString() };
    writeList(KEY_IA, all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    await delay();
    writeList(KEY_IA, readList<IntegracaoIA>(KEY_IA).filter((i) => i.id !== id));
  },
};

/* ─── White Label ─────────────────────────────────────────────────────────── */

export interface WhiteLabelConfig {
  logoPrincipalUrl: string | null;
  logoSecundariaUrl: string | null;
  faviconUrl: string | null;
  nomeComercial: string;
  nomeAplicativo: string;
  corPrimaria: string;
  corSecundaria: string;
}

const KEY_WHITE_LABEL = "techdriver-plataforma-white-label";
const DEFAULT_WHITE_LABEL: WhiteLabelConfig = {
  logoPrincipalUrl: null, logoSecundariaUrl: null, faviconUrl: null,
  nomeComercial: "TechDriver", nomeAplicativo: "TechDriver", corPrimaria: "#0055FF", corSecundaria: "#111111",
};

export const whiteLabelService = {
  async get(): Promise<WhiteLabelConfig> { await delay(); return readRecord(KEY_WHITE_LABEL, DEFAULT_WHITE_LABEL); },
  async update(payload: Partial<WhiteLabelConfig>): Promise<WhiteLabelConfig> {
    await delay();
    const novo = { ...readRecord(KEY_WHITE_LABEL, DEFAULT_WHITE_LABEL), ...payload };
    writeRecord(KEY_WHITE_LABEL, novo);
    return novo;
  },
};

/* ─── Auditoria ───────────────────────────────────────────────────────────── */

export interface LogAuditoria {
  id: string;
  usuario: string;
  acao: string;
  modulo: string;
  dataHoraIso: string;
  ip: string;
}

const KEY_AUDITORIA = "techdriver-plataforma-auditoria";

export const auditoriaPlataformaService = {
  async list(): Promise<LogAuditoria[]> {
    await delay();
    return readList<LogAuditoria>(KEY_AUDITORIA).sort((a, b) => new Date(b.dataHoraIso).getTime() - new Date(a.dataHoraIso).getTime());
  },
  registrar(usuario: string, acao: string, modulo: string): void {
    const entry: LogAuditoria = { id: genId("audit"), usuario, acao, modulo, dataHoraIso: new Date().toISOString(), ip: "—" };
    const all = readList<LogAuditoria>(KEY_AUDITORIA);
    all.unshift(entry);
    writeList(KEY_AUDITORIA, all.slice(0, 500));
  },
};
