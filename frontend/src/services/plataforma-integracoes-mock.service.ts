// Módulo Plataforma & Integrações — real. Não existe uma entidade dedicada por
// aba (WhatsApp/Gateways/IA/White Label/Aplicativo Mobile/Roteamento Financeiro)
// no backend, então a persistência reaproveita `settings` (backend/src/settings —
// key/value por tenant, `tenant_id IS NULL` = configuração global da Matriz, o
// mesmo mecanismo já usado por GOOGLE_MAPS_API_KEY): valores simples viram uma
// chave, listas (Gateways/IA) viram uma chave só com um array JSON serializado.
// As chaves de WhatsApp/Gateway/IA usam os MESMOS nomes que o wizard de cadastro
// de franquia grava por tenant (`franquias/pages/Cadastro.tsx`) — a config daqui
// é o default global, e uma franquia pode sobrepor com a própria via o wizard
// (merge automático em `SettingsService.findAll`).
//
// Todo teste de conectividade ("Testar Conexão"/"Testar Integração"/QR Code) chama
// a API real do provedor via `backend/src/integrations` — o mesmo endpoint que o
// wizard usa — não há mais heurística local (`apiKey.length >= 8`) simulando sucesso.
import { settingsService } from "./settings.service";
import {
  testGatewayKey, testAIKey, testWhatsAppKey, gerarWhatsAppQr, statusWhatsAppQr,
} from "./franchisees.service";

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function readJson<T>(all: Record<string, string>, key: string, fallback: T): T {
  const raw = all[key];
  if (!raw) return fallback;
  try { return { ...fallback, ...JSON.parse(raw) } as T; } catch { return fallback; }
}

function readJsonList<T>(all: Record<string, string>, key: string): T[] {
  const raw = all[key];
  if (!raw) return [];
  try { return JSON.parse(raw) as T[]; } catch { return []; }
}

export type StatusApi = "ATIVO" | "INATIVO" | "ERRO";

/* ─── Aplicativo Mobile ───────────────────────────────────────────────────── */

export interface AplicativoMobileConfig {
  splashUrl: string | null;
  welcomeUrl: string | null;
  paisCidadeUrl: string | null;
  perfilUrl: string | null;
  publicadoEm: string | null;
}

const KEY_APP = "PLATFORM_MOBILE_APP";
const DEFAULT_APP: AplicativoMobileConfig = {
  splashUrl: null, welcomeUrl: null, paisCidadeUrl: null, perfilUrl: null, publicadoEm: null,
};

export const aplicativoMobileService = {
  async get(): Promise<AplicativoMobileConfig> {
    const s = await settingsService.getAll();
    return readJson(s, KEY_APP, DEFAULT_APP);
  },
  async update(payload: Partial<AplicativoMobileConfig>): Promise<AplicativoMobileConfig> {
    const atual = await aplicativoMobileService.get();
    const novo = { ...atual, ...payload };
    await settingsService.update({ [KEY_APP]: JSON.stringify(novo) });
    return novo;
  },
  async publicar(): Promise<AplicativoMobileConfig> {
    return aplicativoMobileService.update({ publicadoEm: new Date().toISOString() });
  },
};

/* ─── WhatsApp ────────────────────────────────────────────────────────────── */

export const PROVEDORES_WHATSAPP = ["Evolution API", "Z-API", "Meta Cloud API", "Outro"] as const;

export type TipoIntegracaoWhatsApp = "API Key" | "QR Code";
export type StatusWhatsApp = "CONECTADO" | "DESCONECTADO" | "CONECTANDO" | "ERRO";

export interface ConfigWhatsApp {
  tipo: TipoIntegracaoWhatsApp;
  fornecedor: string;
  urlBase: string;
  apiKey: string;
  webhook: string;
  numero: string;
  instanceName: string;
  status: StatusWhatsApp;
  ultimaConexao: string | null;
}

const DEFAULT_WHATSAPP: ConfigWhatsApp = {
  tipo: "API Key", fornecedor: "", urlBase: "", apiKey: "", webhook: "", numero: "",
  instanceName: "", status: "DESCONECTADO", ultimaConexao: null,
};

export const whatsappService = {
  async get(): Promise<ConfigWhatsApp> {
    const s = await settingsService.getAll();
    return {
      tipo: (s.WHATSAPP_METHOD as TipoIntegracaoWhatsApp) || DEFAULT_WHATSAPP.tipo,
      fornecedor: s.WHATSAPP_PROVIDER || "",
      urlBase: s.WHATSAPP_BASE_URL || "",
      apiKey: s.WHATSAPP_API_KEY || "",
      webhook: s.WHATSAPP_WEBHOOK || "",
      numero: s.WHATSAPP_NUMBER || "",
      instanceName: s.WHATSAPP_INSTANCE_NAME || "",
      status: (s.WHATSAPP_STATUS as StatusWhatsApp) || "DESCONECTADO",
      ultimaConexao: s.WHATSAPP_LAST_CONNECTION_AT || null,
    };
  },
  async update(payload: Partial<ConfigWhatsApp>): Promise<ConfigWhatsApp> {
    const updates: Record<string, string> = {};
    if (payload.tipo !== undefined) updates.WHATSAPP_METHOD = payload.tipo;
    if (payload.fornecedor !== undefined) updates.WHATSAPP_PROVIDER = payload.fornecedor;
    if (payload.urlBase !== undefined) updates.WHATSAPP_BASE_URL = payload.urlBase;
    if (payload.apiKey !== undefined) updates.WHATSAPP_API_KEY = payload.apiKey;
    if (payload.webhook !== undefined) updates.WHATSAPP_WEBHOOK = payload.webhook;
    if (payload.numero !== undefined) updates.WHATSAPP_NUMBER = payload.numero;
    if (payload.instanceName !== undefined) updates.WHATSAPP_INSTANCE_NAME = payload.instanceName;
    await settingsService.update(updates);
    return whatsappService.get();
  },
  async testarConexao(): Promise<ConfigWhatsApp> {
    const atual = await whatsappService.get();
    const resultado = await testWhatsAppKey(atual.fornecedor, atual.urlBase, atual.apiKey);
    await settingsService.update({
      WHATSAPP_STATUS: resultado.valid ? "CONECTADO" : "ERRO",
      ...(resultado.valid ? { WHATSAPP_LAST_CONNECTION_AT: new Date().toISOString() } : {}),
    });
    return whatsappService.get();
  },
  async gerarQrCode(): Promise<{ config: ConfigWhatsApp; qrCodeBase64: string | null; message: string }> {
    const atual = await whatsappService.get();
    const instance = atual.instanceName || "techdriver";
    const resultado = await gerarWhatsAppQr(atual.fornecedor, atual.urlBase, atual.apiKey, instance);
    await settingsService.update({
      WHATSAPP_STATUS: resultado.available ? "CONECTANDO" : "ERRO",
      WHATSAPP_INSTANCE_NAME: instance,
    });
    const config = await whatsappService.get();
    return { config, qrCodeBase64: resultado.available ? resultado.qrCodeBase64 ?? null : null, message: resultado.message };
  },
  async consultarStatusQr(): Promise<{ connected: boolean; state: string }> {
    const atual = await whatsappService.get();
    const instance = atual.instanceName || "techdriver";
    const resultado = await statusWhatsAppQr(atual.fornecedor, atual.urlBase, atual.apiKey, instance);
    if (resultado.connected) {
      await settingsService.update({ WHATSAPP_STATUS: "CONECTADO", WHATSAPP_LAST_CONNECTION_AT: new Date().toISOString() });
    }
    return resultado;
  },
};

/* ─── Gateways de Pagamento ───────────────────────────────────────────────── */

export const PROVEDORES_GATEWAY = ["Asaas", "Mercado Pago", "Pagar.me", "Stripe", "PagSeguro", "Cielo", "Rede", "GetNet", "Iugu", "Outro"] as const;

export const SERVICOS_GATEWAY = ["PIX", "Cartão", "Boleto", "Assinatura", "Parcelamento", "Split", "Link de Pagamento"] as const;
export type ServicoGateway = typeof SERVICOS_GATEWAY[number];
export type StatusGateway = "ATIVO" | "INATIVO" | "ERRO";
export type AmbienteGateway = "Sandbox" | "Produção";

export interface Gateway {
  id: string;
  nome: string;
  fornecedor: string;
  ambiente: AmbienteGateway;
  publicKey: string;
  secretKey: string;
  webhook: string;
  descricao: string;
  servicos: ServicoGateway[];
  status: StatusGateway;
  ultimoTeste: string | null;
  criadoEm: string;
}

const KEY_GATEWAYS = "PLATFORM_PAYMENT_GATEWAYS";

async function readGateways(): Promise<Gateway[]> {
  return readJsonList<Gateway>(await settingsService.getAll(), KEY_GATEWAYS);
}
async function writeGateways(list: Gateway[]): Promise<void> {
  await settingsService.update({ [KEY_GATEWAYS]: JSON.stringify(list) });
}

export const gatewaysService = {
  async list(): Promise<Gateway[]> { return readGateways(); },
  async create(payload: Omit<Gateway, "id" | "criadoEm" | "ultimoTeste" | "status">): Promise<Gateway> {
    const novo: Gateway = { ...payload, id: genId("gw"), criadoEm: new Date().toISOString(), ultimoTeste: null, status: "INATIVO" };
    const all = await readGateways();
    all.push(novo);
    await writeGateways(all);
    return novo;
  },
  async update(id: string, payload: Partial<Gateway>): Promise<Gateway | null> {
    const all = await readGateways();
    const idx = all.findIndex((g) => g.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...payload };
    await writeGateways(all);
    return all[idx];
  },
  async testar(id: string): Promise<Gateway | null> {
    const all = await readGateways();
    const idx = all.findIndex((g) => g.id === id);
    if (idx === -1) return null;
    const g = all[idx];
    const resultado = await testGatewayKey(g.fornecedor, g.secretKey, g.ambiente);
    all[idx] = { ...g, status: resultado.valid ? "ATIVO" : "ERRO", ultimoTeste: new Date().toISOString() };
    await writeGateways(all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    const all = await readGateways();
    await writeGateways(all.filter((g) => g.id !== id));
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

const KEY_ROTEAMENTO = "PLATFORM_FINANCIAL_ROUTING";
const DEFAULT_ROTEAMENTO: RoteamentoFinanceiro = {
  cobrancaFranquias: null, assinaturasMotoristas: null, pix: null, cartaoCredito: null,
  parcelamento: null, boleto: null, diarias: null, pagamentosFuturos: null,
};

export const roteamentoFinanceiroService = {
  async get(): Promise<RoteamentoFinanceiro> {
    const s = await settingsService.getAll();
    return readJson(s, KEY_ROTEAMENTO, DEFAULT_ROTEAMENTO);
  },
  async update(payload: Partial<RoteamentoFinanceiro>): Promise<RoteamentoFinanceiro> {
    const atual = await roteamentoFinanceiroService.get();
    const novo = { ...atual, ...payload };
    await settingsService.update({ [KEY_ROTEAMENTO]: JSON.stringify(novo) });
    return novo;
  },
};

/* ─── Inteligência Artificial ─────────────────────────────────────────────── */

export const PROVEDORES_IA = ["OpenAI", "Anthropic", "Google Gemini", "OpenRouter", "Outro"] as const;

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

const KEY_IA = "PLATFORM_AI_INTEGRATIONS";

async function readIA(): Promise<IntegracaoIA[]> {
  return readJsonList<IntegracaoIA>(await settingsService.getAll(), KEY_IA);
}
async function writeIA(list: IntegracaoIA[]): Promise<void> {
  await settingsService.update({ [KEY_IA]: JSON.stringify(list) });
}

export const integracoesIaService = {
  async list(): Promise<IntegracaoIA[]> { return readIA(); },
  async create(payload: Omit<IntegracaoIA, "id" | "criadoEm" | "ultimoTeste" | "status">): Promise<IntegracaoIA> {
    const novo: IntegracaoIA = { ...payload, id: genId("ia"), criadoEm: new Date().toISOString(), ultimoTeste: null, status: "INATIVO" };
    const all = await readIA();
    all.push(novo);
    await writeIA(all);
    return novo;
  },
  async testar(id: string): Promise<IntegracaoIA | null> {
    const all = await readIA();
    const idx = all.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    const i = all[idx];
    const resultado = await testAIKey(i.fornecedor, i.apiKey);
    all[idx] = { ...i, status: resultado.valid ? "ATIVO" : "ERRO", ultimoTeste: new Date().toISOString() };
    await writeIA(all);
    return all[idx];
  },
  async remove(id: string): Promise<void> {
    const all = await readIA();
    await writeIA(all.filter((i) => i.id !== id));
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

const KEY_WHITE_LABEL = "PLATFORM_WHITE_LABEL";
const DEFAULT_WHITE_LABEL: WhiteLabelConfig = {
  logoPrincipalUrl: null, logoSecundariaUrl: null, faviconUrl: null,
  nomeComercial: "TechDriver", nomeAplicativo: "TechDriver", corPrimaria: "#0055FF", corSecundaria: "#111111",
};

export const whiteLabelService = {
  async get(): Promise<WhiteLabelConfig> {
    const s = await settingsService.getAll();
    return readJson(s, KEY_WHITE_LABEL, DEFAULT_WHITE_LABEL);
  },
  async update(payload: Partial<WhiteLabelConfig>): Promise<WhiteLabelConfig> {
    const atual = await whiteLabelService.get();
    const novo = { ...atual, ...payload };
    await settingsService.update({ [KEY_WHITE_LABEL]: JSON.stringify(novo) });
    return novo;
  },
};
