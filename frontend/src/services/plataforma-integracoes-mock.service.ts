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
  testWhatsAppKey, gerarWhatsAppQr, statusWhatsAppQr,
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
  // RN-038 / B-03 — só Meta Cloud API: o OTP do cadastro sai por template de
  // autenticação aprovado no WhatsApp Manager (texto livre é recusado).
  metaPhoneNumberId: string;
  otpTemplate: string;
  otpTemplateIdioma: string;
  otpTemplateBotao: boolean;
  status: StatusWhatsApp;
  ultimaConexao: string | null;
}

const DEFAULT_WHATSAPP: ConfigWhatsApp = {
  tipo: "API Key", fornecedor: "", urlBase: "", apiKey: "", webhook: "", numero: "",
  instanceName: "", metaPhoneNumberId: "", otpTemplate: "", otpTemplateIdioma: "pt_BR", otpTemplateBotao: true,
  status: "DESCONECTADO", ultimaConexao: null,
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
      metaPhoneNumberId: s.WHATSAPP_META_PHONE_NUMBER_ID || "",
      otpTemplate: s.WHATSAPP_OTP_TEMPLATE || "",
      otpTemplateIdioma: s.WHATSAPP_OTP_TEMPLATE_LANG || DEFAULT_WHATSAPP.otpTemplateIdioma,
      otpTemplateBotao: s.WHATSAPP_OTP_TEMPLATE_BUTTON !== "false",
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
    if (payload.metaPhoneNumberId !== undefined) updates.WHATSAPP_META_PHONE_NUMBER_ID = payload.metaPhoneNumberId.trim();
    if (payload.otpTemplate !== undefined) updates.WHATSAPP_OTP_TEMPLATE = payload.otpTemplate.trim();
    if (payload.otpTemplateIdioma !== undefined) updates.WHATSAPP_OTP_TEMPLATE_LANG = payload.otpTemplateIdioma.trim();
    if (payload.otpTemplateBotao !== undefined) updates.WHATSAPP_OTP_TEMPLATE_BUTTON = payload.otpTemplateBotao ? "true" : "false";
    await settingsService.update(updates);
    return whatsappService.get();
  },
  // `form` = o que está digitado na tela agora. Antes estes três métodos
  // reliam SEMPRE a config salva no servidor — quem preenchia provedor/URL/
  // API Key e clicava em "Gerar QR Code"/"Testar Conexão" antes de "Salvar"
  // (que pede senha) mandava tudo vazio e nunca via o QR ("Informe a URL
  // Base…"), mesmo com o botão habilitado pelos campos da tela.
  async testarConexao(form?: ConfigWhatsApp): Promise<ConfigWhatsApp> {
    const atual = form ?? await whatsappService.get();
    const resultado = await testWhatsAppKey(atual.fornecedor, atual.urlBase, atual.apiKey);
    await settingsService.update({
      WHATSAPP_STATUS: resultado.valid ? "CONECTADO" : "ERRO",
      ...(resultado.valid ? { WHATSAPP_LAST_CONNECTION_AT: new Date().toISOString() } : {}),
    });
    return whatsappService.get();
  },
  async gerarQrCode(form?: ConfigWhatsApp): Promise<{ config: ConfigWhatsApp; qrCodeBase64: string | null; message: string }> {
    const atual = form ?? await whatsappService.get();
    const instance = atual.instanceName || "techdriver";
    const resultado = await gerarWhatsAppQr(atual.fornecedor, atual.urlBase, atual.apiKey, instance);
    await settingsService.update({
      WHATSAPP_STATUS: resultado.available ? "CONECTANDO" : "ERRO",
      WHATSAPP_INSTANCE_NAME: instance,
    });
    const config = await whatsappService.get();
    return { config, qrCodeBase64: resultado.available ? resultado.qrCodeBase64 ?? null : null, message: resultado.message };
  },
  async consultarStatusQr(form?: ConfigWhatsApp): Promise<{ connected: boolean; state: string }> {
    const atual = form ?? await whatsappService.get();
    const instance = atual.instanceName || "techdriver";
    const resultado = await statusWhatsAppQr(atual.fornecedor, atual.urlBase, atual.apiKey, instance);
    if (resultado.connected) {
      await settingsService.update({ WHATSAPP_STATUS: "CONECTADO", WHATSAPP_LAST_CONNECTION_AT: new Date().toISOString() });
    }
    return resultado;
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

// Achado real de concorrência (Auditoria Enterprise Platinum): create/
// testar/remove eram um read-modify-write feito AQUI no cliente (GET da
// lista inteira → muta localmente → PUT da lista inteira de volta) — 2
// cadastros concorrentes podiam apagar um ao outro silenciosamente (o
// segundo PUT sobrescrevia a lista a partir de um snapshot desatualizado).
// Agora só list() lê o blob diretamente (leitura não tem corrida); toda
// escrita vai pros endpoints dedicados que fazem a mutação atomicamente no
// backend (SettingsService.mutateJsonList) — mesmo motivo que já tirou
// Gateways/Roteamento Financeiro desse padrão antes.
export const integracoesIaService = {
  async list(): Promise<IntegracaoIA[]> {
    return readJsonList<IntegracaoIA>(await settingsService.getAll(), KEY_IA);
  },
  async create(payload: Omit<IntegracaoIA, "id" | "criadoEm" | "ultimoTeste" | "status">): Promise<IntegracaoIA> {
    return settingsService.createIaIntegration(payload);
  },
  async testar(id: string): Promise<IntegracaoIA | null> {
    return settingsService.testarIaIntegration(id);
  },
  async remove(id: string): Promise<void> {
    await settingsService.removeIaIntegration(id);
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
