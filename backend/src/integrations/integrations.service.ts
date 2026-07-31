import { Injectable } from '@nestjs/common';
import { assertPublicUrl } from '../common/utils/ssrf-guard.util';

export interface TestResult {
  valid: boolean;
  message: string;
}

export interface QrResult {
  available: boolean;
  qrCodeBase64?: string;
  message: string;
}

export interface WhatsAppStatusResult {
  connected: boolean;
  state: string;
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  // SSRF (pentest — certificação nacional): valida antes de qualquer fetch —
  // ver ssrf-guard.util.ts. Domínios fixos (Google/Meta) nunca resolvem pra IP
  // privado, então isso não quebra nenhum caso de uso legítimo existente; só
  // fecha a rota usada pelos providers de WhatsApp self-hosted (urlBase
  // informado pelo usuário) pra apontar o backend pra rede interna.
  await assertPublicUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Testa credenciais de integração contra a API real do provedor (Google Maps, gateways
// de pagamento, provedores de IA, WhatsApp) e faz o pareamento por QR Code para os
// provedores de WhatsApp self-hosted que suportam (Evolution API, Z-API). Usado pelo
// wizard de cadastro de franquia — nenhuma dessas checagens é simulada/mockada.
@Injectable()
export class IntegrationsService {
  // Testa a mesma chave contra cada API do Google que o painel realmente usa
  // (Geocoding para cálculo de rotas/distância, Places para autocomplete de endereço,
  // Directions para o traçado de rota) — no Google Cloud é UMA chave com várias APIs
  // habilitadas, então o teste correto é por API, não por "chave separada por API".
  async testGoogleMapsApis(apiKey: string): Promise<{ name: string; valid: boolean; message: string }[]> {
    const key = (apiKey ?? '').trim();
    if (key.length < 10) {
      return ['Geocoding API', 'Places API', 'Directions API'].map((name) => ({
        name, valid: false, message: 'Chave vazia ou muito curta.',
      }));
    }

    const checks: { name: string; url: string }[] = [
      { name: 'Geocoding API', url: `https://maps.googleapis.com/maps/api/geocode/json?address=Sao+Paulo&key=${encodeURIComponent(key)}` },
      { name: 'Places API', url: `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=Sao+Paulo&inputtype=textquery&key=${encodeURIComponent(key)}` },
      { name: 'Directions API', url: `https://maps.googleapis.com/maps/api/directions/json?origin=Sao+Paulo&destination=Campinas&key=${encodeURIComponent(key)}` },
    ];

    return Promise.all(checks.map(async ({ name, url }) => {
      try {
        const res = await fetchWithTimeout(url);
        const body: any = await res.json();
        const valid = body.status === 'OK' || body.status === 'ZERO_RESULTS';
        return {
          name,
          valid,
          message: valid ? 'Habilitada e respondendo.' : `${body.status}${body.error_message ? ' — ' + body.error_message : ''}`,
        };
      } catch {
        return { name, valid: false, message: 'Não foi possível contatar o Google.' };
      }
    }));
  }

  async testGoogleMaps(apiKey: string): Promise<TestResult> {
    const key = (apiKey ?? '').trim();
    if (key.length < 10) return { valid: false, message: 'Chave vazia ou muito curta.' };
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=Sao+Paulo&key=${encodeURIComponent(key)}`;
      const res = await fetchWithTimeout(url);
      const body: any = await res.json();
      const valid = body.status === 'OK';
      return {
        valid,
        message: valid
          ? 'Chave válida — Geocoding API respondeu com sucesso.'
          : `Google respondeu: ${body.status}${body.error_message ? ' — ' + body.error_message : ''}`,
      };
    } catch {
      return { valid: false, message: 'Não foi possível contatar a API do Google (verifique a conexão do servidor).' };
    }
  }

  async testGateway(provider: string, apiKey: string, ambiente: string): Promise<TestResult> {
    const key = (apiKey ?? '').trim();
    if (key.length < 6) return { valid: false, message: 'Informe uma chave de API para testar.' };
    try {
      switch (provider) {
        case 'Asaas': {
          const base = ambiente === 'Produção' ? 'https://api.asaas.com/v3' : 'https://sandbox.asaas.com/api/v3';
          const res = await fetchWithTimeout(`${base}/finance/balance`, { headers: { access_token: key } });
          if (res.status === 200) return { valid: true, message: 'Chave válida — Asaas respondeu com sucesso.' };
          const body: any = await res.json().catch(() => ({}));
          return { valid: false, message: `Asaas respondeu ${res.status}${body?.errors?.[0]?.description ? ' — ' + body.errors[0].description : ''}.` };
        }
        case 'Mercado Pago': {
          const res = await fetchWithTimeout('https://api.mercadopago.com/users/me', { headers: { Authorization: `Bearer ${key}` } });
          return res.status === 200
            ? { valid: true, message: 'Access token válido — Mercado Pago respondeu com sucesso.' }
            : { valid: false, message: `Mercado Pago respondeu ${res.status} — verifique o access token.` };
        }
        case 'Pagar.me': {
          const auth = Buffer.from(`${key}:`).toString('base64');
          const res = await fetchWithTimeout('https://api.pagar.me/core/v5/balance', { headers: { Authorization: `Basic ${auth}` } });
          return res.status === 200
            ? { valid: true, message: 'Chave válida — Pagar.me respondeu com sucesso.' }
            : { valid: false, message: `Pagar.me respondeu ${res.status} — verifique a secret key.` };
        }
        case 'Stripe': {
          const res = await fetchWithTimeout('https://api.stripe.com/v1/balance', { headers: { Authorization: `Bearer ${key}` } });
          return res.status === 200
            ? { valid: true, message: 'Chave válida — Stripe respondeu com sucesso.' }
            : { valid: false, message: `Stripe respondeu ${res.status} — verifique a secret key.` };
        }
        default:
          return { valid: false, message: 'Provedor não identificado ("Outro") — não há uma API padrão para validar automaticamente. A chave será salva sem teste de conectividade.' };
      }
    } catch {
      return { valid: false, message: 'Não foi possível contatar o gateway (rede indisponível ou provedor fora do ar).' };
    }
  }

  async testAI(provider: string, apiKey: string): Promise<TestResult> {
    const key = (apiKey ?? '').trim();
    if (key.length < 6) return { valid: false, message: 'Informe uma chave de API para testar.' };
    try {
      switch (provider) {
        case 'OpenAI': {
          const res = await fetchWithTimeout('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
          return res.status === 200
            ? { valid: true, message: 'Chave válida — OpenAI respondeu com sucesso.' }
            : { valid: false, message: `OpenAI respondeu ${res.status} — verifique a chave.` };
        }
        case 'Anthropic': {
          const res = await fetchWithTimeout('https://api.anthropic.com/v1/models', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } });
          return res.status === 200
            ? { valid: true, message: 'Chave válida — Anthropic respondeu com sucesso.' }
            : { valid: false, message: `Anthropic respondeu ${res.status} — verifique a chave.` };
        }
        case 'Google Gemini': {
          const res = await fetchWithTimeout(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
          return res.status === 200
            ? { valid: true, message: 'Chave válida — Gemini respondeu com sucesso.' }
            : { valid: false, message: `Gemini respondeu ${res.status} — verifique a chave.` };
        }
        case 'OpenRouter': {
          const res = await fetchWithTimeout('https://openrouter.ai/api/v1/auth/key', { headers: { Authorization: `Bearer ${key}` } });
          return res.status === 200
            ? { valid: true, message: 'Chave válida — OpenRouter respondeu com sucesso.' }
            : { valid: false, message: `OpenRouter respondeu ${res.status} — verifique a chave.` };
        }
        default:
          return { valid: false, message: 'Provedor não identificado ("Outro") — não há uma API padrão para validar automaticamente. A chave será salva sem teste de conectividade.' };
      }
    } catch {
      return { valid: false, message: 'Não foi possível contatar o provedor de IA (rede indisponível ou fora do ar).' };
    }
  }

  async testWhatsApp(provider: string, urlBase: string, apiKey: string): Promise<TestResult> {
    const key = (apiKey ?? '').trim();
    const base = (urlBase ?? '').trim().replace(/\/+$/, '');
    if (key.length < 4) return { valid: false, message: 'Informe uma API Key para testar.' };
    try {
      switch (provider) {
        case 'Evolution API': {
          if (!base) return { valid: false, message: 'Informe a URL Base da sua instância Evolution API.' };
          const res = await fetchWithTimeout(`${base}/instance/fetchInstances`, { headers: { apikey: key } });
          return res.status === 200
            ? { valid: true, message: 'Evolution API respondeu com sucesso — apikey válida.' }
            : { valid: false, message: `Evolution API respondeu ${res.status} — verifique URL base e apikey.` };
        }
        case 'Z-API': {
          if (!base) return { valid: false, message: 'Informe a URL Base (com instância/token) da Z-API.' };
          const res = await fetchWithTimeout(`${base}/status`, { headers: { 'Client-Token': key } });
          return res.status === 200
            ? { valid: true, message: 'Z-API respondeu com sucesso.' }
            : { valid: false, message: `Z-API respondeu ${res.status} — verifique URL base e Client-Token.` };
        }
        case 'Meta Cloud API': {
          const res = await fetchWithTimeout(`https://graph.facebook.com/v19.0/me?access_token=${encodeURIComponent(key)}`);
          return res.status === 200
            ? { valid: true, message: 'Token válido — Meta Graph API respondeu com sucesso.' }
            : { valid: false, message: `Meta Graph API respondeu ${res.status} — verifique o access token.` };
        }
        default: {
          if (!base) return { valid: false, message: 'Provedor não identificado e nenhuma URL base informada — não é possível testar.' };
          const res = await fetchWithTimeout(base, { method: 'GET' });
          return {
            valid: res.status < 500,
            message: `Endpoint respondeu HTTP ${res.status} (checagem de conectividade apenas — este provedor não tem validação de credenciais automática).`,
          };
        }
      }
    } catch {
      return { valid: false, message: 'Não foi possível contatar o servidor informado (URL inválida, offline, ou bloqueio de rede).' };
    }
  }

  async createWhatsAppQr(provider: string, urlBase: string, apiKey: string, instanceName: string): Promise<QrResult> {
    const key = (apiKey ?? '').trim();
    const base = (urlBase ?? '').trim().replace(/\/+$/, '');
    const instance = (instanceName ?? 'techdriver').trim() || 'techdriver';
    if (!base) return { available: false, message: 'Informe a URL Base do servidor antes de gerar o QR Code.' };

    try {
      if (provider === 'Evolution API') {
        // Cria a instância (idempotente — se já existir, a Evolution API retorna erro que é ignorado) e conecta.
        await fetchWithTimeout(`${base}/instance/create`, {
          method: 'POST',
          headers: { apikey: key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ instanceName: instance, qrcode: true }),
        }).catch(() => null);

        const res = await fetchWithTimeout(`${base}/instance/connect/${encodeURIComponent(instance)}`, { headers: { apikey: key } });
        if (res.status !== 200) return { available: false, message: `Evolution API respondeu ${res.status} ao solicitar o QR Code.` };
        const body: any = await res.json();
        const qr = body?.base64 || body?.qrcode?.base64;
        if (!qr) return { available: false, message: 'Evolution API não retornou um QR Code (a instância já pode estar conectada).' };
        return { available: true, qrCodeBase64: qr, message: 'QR Code gerado — escaneie pelo WhatsApp da franquia.' };
      }

      if (provider === 'Z-API') {
        const res = await fetchWithTimeout(`${base}/qr-code/image`, { headers: { 'Client-Token': key } });
        if (res.status !== 200) return { available: false, message: `Z-API respondeu ${res.status} ao solicitar o QR Code.` };
        const body: any = await res.json().catch(() => null);
        const qr = body?.value || body?.qrcode;
        if (!qr) return { available: false, message: 'Z-API não retornou um QR Code (a instância já pode estar conectada).' };
        return { available: true, qrCodeBase64: qr, message: 'QR Code gerado — escaneie pelo WhatsApp da franquia.' };
      }

      return { available: false, message: `Pareamento por QR Code não é suportado pelo provedor "${provider}" — utilize o método API Key.` };
    } catch {
      return { available: false, message: 'Não foi possível contatar o servidor informado para gerar o QR Code.' };
    }
  }

  async getWhatsAppStatus(provider: string, urlBase: string, apiKey: string, instanceName: string): Promise<WhatsAppStatusResult> {
    const key = (apiKey ?? '').trim();
    const base = (urlBase ?? '').trim().replace(/\/+$/, '');
    const instance = (instanceName ?? 'techdriver').trim() || 'techdriver';
    try {
      if (provider === 'Evolution API') {
        const res = await fetchWithTimeout(`${base}/instance/connectionState/${encodeURIComponent(instance)}`, { headers: { apikey: key } });
        const body: any = await res.json().catch(() => ({}));
        const state = body?.instance?.state || body?.state || 'unknown';
        return { connected: state === 'open', state };
      }
      if (provider === 'Z-API') {
        const res = await fetchWithTimeout(`${base}/status`, { headers: { 'Client-Token': key } });
        const body: any = await res.json().catch(() => ({}));
        const connected = !!body?.connected;
        return { connected, state: connected ? 'open' : 'closed' };
      }
      return { connected: false, state: 'unsupported' };
    } catch {
      return { connected: false, state: 'error' };
    }
  }
}
