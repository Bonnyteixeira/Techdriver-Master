import { Injectable } from '@nestjs/common';
import { Agent } from 'undici';
import { assertPublicUrl, ResolvedAddress, SsrfBlockedError } from '../common/utils/ssrf-guard.util';

// A URL Base do WhatsApp precisa ser um endereço PÚBLICO (proteção anti-SSRF):
// servidor em localhost/rede local (192.168.x, 10.x, nome de container Docker)
// é recusado de propósito — diz isso com todas as letras em vez de "fora do ar".
function mensagemBloqueio(e: SsrfBlockedError): string {
  return /não permitido/i.test(e.message)
    ? `${e.message} A URL Base precisa ser um endereço público (ex.: https://evolution.seudominio.com.br) — servidores em localhost ou na rede local são bloqueados por segurança.`
    : e.message;
}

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

export interface WhatsAppSendResult {
  sent: boolean;
  status?: number;
  message: string;
}

const META_GRAPH_VERSION = 'v19.0';

// Fechamento pra produção (2026-09-22) — fecha o TOCTOU de DNS rebinding:
// `assertPublicUrl` resolve e valida o(s) IP(s) uma vez, e este dispatcher
// customizado do undici força a conexão TCP/TLS real a usar EXATAMENTE esse
// IP (via `connect.lookup`), sem deixar o Node resolver o hostname de novo
// entre a validação e a conexão. O hostname original continua sendo usado
// pro Host header e pro SNI/certificado TLS (o `lookup` só troca o endereço
// de rede, nunca o hostname lógico) — domínios como api.stripe.com
// continuam validando o certificado normalmente.
function pinnedDispatcher(addresses: ResolvedAddress[]): Agent {
  return new Agent({
    connect: {
      lookup: (_hostname, _options, callback) => {
        callback(null, addresses.map((a) => ({ address: a.address, family: a.family })));
      },
    },
  });
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  // SSRF (pentest — certificação nacional): valida antes de qualquer fetch —
  // ver ssrf-guard.util.ts. Domínios fixos (Google/Meta) nunca resolvem pra IP
  // privado, então isso não quebra nenhum caso de uso legítimo existente; só
  // fecha a rota usada pelos providers de WhatsApp self-hosted (urlBase
  // informado pelo usuário) pra apontar o backend pra rede interna.
  const addresses = await assertPublicUrl(url);
  const dispatcher = pinnedDispatcher(addresses);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal, dispatcher } as RequestInit);
  } finally {
    clearTimeout(timer);
    void dispatcher.close();
  }
}

export interface GoogleMapsApiCheckResult {
  name: string;
  status: 'ok' | 'error' | 'not_applicable';
  message: string;
}

// APIs do Google Maps Platform que não têm nenhum jeito honesto de ser
// validadas por uma chamada HTTP do backend com só a API key — ou são
// SDKs nativos/client-side restritos por domínio/pacote/bundle (não por
// algo que o servidor possa reproduzir), ou exigem OAuth2/conta de serviço
// em vez de API key. Reportadas como "not_applicable", nunca como sucesso
// simulado (mesmo princípio de "sem simulação" já usado no resto do
// backend/integrations — ver testGateway/testAiProvider).
const GOOGLE_MAPS_NOT_APPLICABLE: { name: string; message: string }[] = [
  { name: 'Maps JavaScript API', message: 'Carregada no navegador via <script> — a restrição de chave é por domínio (HTTP referrer), não validável a partir do backend.' },
  { name: 'Maps Embed API', message: 'Retorna um iframe HTML, sem resposta que indique validade da chave — sem teste de conectividade aplicável.' },
  { name: 'Maps SDK for Android', message: 'SDK nativo, restrito por nome do pacote + assinatura SHA-1 do app — não é chamável a partir do backend.' },
  { name: 'Maps SDK for iOS', message: 'SDK nativo, restrito por Bundle ID do app — não é chamável a partir do backend.' },
  { name: 'Navigation SDK', message: 'SDK nativo de navegação embarcada (Android/iOS) — mesmo caso do Maps SDK, não testável pelo backend.' },
  { name: 'Maps Platform Datasets API', message: 'Exige autenticação OAuth 2.0/conta de serviço — não é validável apenas com a API key.' },
  { name: 'Route Optimization API', message: 'Exige autenticação OAuth 2.0/conta de serviço (Fleet Routing) — não é validável apenas com a API key.' },
];

const GOOGLE_MAPS_TESTABLE_NAMES = [
  'Geocoding API', 'Places API', 'Places API (New)', 'Directions API', 'Distance Matrix API',
  'Time Zone API', 'Roads API', 'Address Validation API', 'Geolocation API', 'Maps Static API', 'Routes API',
];

// Testa credenciais de integração contra a API real do provedor (Google Maps, gateways
// de pagamento, provedores de IA, WhatsApp) e faz o pareamento por QR Code para os
// provedores de WhatsApp self-hosted que suportam (Evolution API, Z-API). Usado pelo
// wizard de cadastro de franquia — nenhuma dessas checagens é simulada/mockada.
@Injectable()
export class IntegrationsService {
  // Testa a mesma chave contra cada API do Google Maps Platform que pode ser
  // habilitada num projeto (as 18 listadas na Library do Google Cloud) — no
  // Google Cloud é UMA chave com várias APIs habilitadas, então o teste
  // correto é por API, não por "chave separada por API". As que só têm
  // resposta JSON simples com campo `status` (Geocoding/Places legado/
  // Directions/Distance Matrix/Time Zone) usam o mesmo padrão de checagem;
  // as demais têm formato de resposta próprio (ver cada helper abaixo).
  async testGoogleMapsApis(apiKey: string): Promise<GoogleMapsApiCheckResult[]> {
    const key = (apiKey ?? '').trim();
    const notApplicable: GoogleMapsApiCheckResult[] = GOOGLE_MAPS_NOT_APPLICABLE.map((x) => ({
      name: x.name, status: 'not_applicable', message: x.message,
    }));

    if (key.length < 10) {
      return [
        ...GOOGLE_MAPS_TESTABLE_NAMES.map((name) => ({ name, status: 'error' as const, message: 'Chave vazia ou muito curta.' })),
        ...notApplicable,
      ];
    }

    const legacyChecks: { name: string; url: string }[] = [
      { name: 'Geocoding API', url: `https://maps.googleapis.com/maps/api/geocode/json?address=Sao+Paulo&key=${encodeURIComponent(key)}` },
      { name: 'Places API', url: `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=Sao+Paulo&inputtype=textquery&key=${encodeURIComponent(key)}` },
      { name: 'Directions API', url: `https://maps.googleapis.com/maps/api/directions/json?origin=Sao+Paulo&destination=Campinas&key=${encodeURIComponent(key)}` },
      { name: 'Distance Matrix API', url: `https://maps.googleapis.com/maps/api/distancematrix/json?origins=Sao+Paulo&destinations=Campinas&key=${encodeURIComponent(key)}` },
      { name: 'Time Zone API', url: `https://maps.googleapis.com/maps/api/timezone/json?location=-23.5505,-46.6333&timestamp=1331161200&key=${encodeURIComponent(key)}` },
    ];

    const legacyResults = Promise.all(legacyChecks.map(async ({ name, url }): Promise<GoogleMapsApiCheckResult> => {
      try {
        const res = await fetchWithTimeout(url);
        const body: any = await res.json();
        const ok = body.status === 'OK' || body.status === 'ZERO_RESULTS';
        return { name, status: ok ? 'ok' : 'error', message: ok ? 'Habilitada e respondendo.' : `${body.status}${body.error_message ? ' — ' + body.error_message : ''}` };
      } catch {
        return { name, status: 'error', message: 'Não foi possível contatar o Google.' };
      }
    }));

    // Roads: sucesso é `{ snappedPoints: [...] }` (mesmo sem nenhum ponto no
    // caminho de teste); falha vem em `{ error: { status, message } }`.
    const roadsResult: Promise<GoogleMapsApiCheckResult> = (async () => {
      const name = 'Roads API';
      try {
        const url = `https://roads.googleapis.com/v1/snapToRoads?path=-23.5505,-46.6333&key=${encodeURIComponent(key)}`;
        const res = await fetchWithTimeout(url);
        const body: any = await res.json();
        const ok = !body.error;
        return { name, status: ok ? 'ok' : 'error', message: ok ? 'Habilitada e respondendo.' : (body.error?.message ?? `HTTP ${res.status}`) };
      } catch {
        return { name, status: 'error', message: 'Não foi possível contatar o Google.' };
      }
    })();

    // Static Maps devolve a imagem direto (sem JSON) quando habilitada;
    // key/API desabilitada vem como 403 com corpo de erro.
    const staticMapsResult: Promise<GoogleMapsApiCheckResult> = (async () => {
      const name = 'Maps Static API';
      try {
        const url = `https://maps.googleapis.com/maps/api/staticmap?center=Sao+Paulo&zoom=11&size=200x200&key=${encodeURIComponent(key)}`;
        const res = await fetchWithTimeout(url);
        const contentType = res.headers.get('content-type') ?? '';
        const ok = res.ok && contentType.startsWith('image/');
        return { name, status: ok ? 'ok' : 'error', message: ok ? 'Habilitada e respondendo.' : `HTTP ${res.status}${contentType ? ' — ' + contentType : ''}` };
      } catch {
        return { name, status: 'error', message: 'Não foi possível contatar o Google.' };
      }
    })();

    // Places API (New)/Routes API/Address Validation/Geolocation usam o
    // padrão novo do Google: POST + corpo JSON, sucesso é HTTP 2xx.
    const postJsonCheck = async (name: string, url: string, init: RequestInit): Promise<GoogleMapsApiCheckResult> => {
      try {
        const res = await fetchWithTimeout(url, init);
        const ok = res.ok;
        const body: any = await res.json().catch(() => ({}));
        return { name, status: ok ? 'ok' : 'error', message: ok ? 'Habilitada e respondendo.' : (body?.error?.message ?? `HTTP ${res.status}`) };
      } catch {
        return { name, status: 'error', message: 'Não foi possível contatar o Google.' };
      }
    };

    const placesNewResult = postJsonCheck('Places API (New)', 'https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'places.id' },
      body: JSON.stringify({ textQuery: 'restaurantes em Sao Paulo' }),
    });

    const addressValidationResult = postJsonCheck('Address Validation API', `https://addressvalidation.googleapis.com/v1:validateAddress?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: { addressLines: ['Avenida Paulista 1000, Sao Paulo'] } }),
    });

    const geolocationResult = postJsonCheck('Geolocation API', `https://www.googleapis.com/geolocation/v1/geolocate?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ considerIp: true }),
    });

    const routesResult = postJsonCheck('Routes API', 'https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters' },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: -23.5505, longitude: -46.6333 } } },
        destination: { location: { latLng: { latitude: -22.9068, longitude: -43.1729 } } },
        travelMode: 'DRIVE',
      }),
    });

    const [legacy, roads, staticMaps, placesNew, addressValidation, geolocation, routes] = await Promise.all([
      legacyResults, roadsResult, staticMapsResult, placesNewResult, addressValidationResult, geolocationResult, routesResult,
    ]);

    return [...legacy, roads, staticMaps, placesNew, addressValidation, geolocation, routes, ...notApplicable];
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

  // Clima (WEATHER_API_KEY, Plataforma & Integrações → Clima) — consumido pelo
  // WeatherService da Central de Inteligência Urbana. Uma chamada real
  // disposable ao Current Weather da OpenWeatherMap (coordenadas de São Paulo,
  // mesmo padrão de testGoogleMaps acima).
  async testWeather(apiKey: string): Promise<TestResult> {
    const key = (apiKey ?? '').trim();
    if (key.length < 8) return { valid: false, message: 'Chave vazia ou muito curta.' };
    try {
      const url = `https://api.openweathermap.org/data/2.5/weather?lat=-23.5505&lon=-46.6333&appid=${encodeURIComponent(key)}&units=metric&lang=pt_br`;
      const res = await fetchWithTimeout(url);
      const body: any = await res.json();
      const valid = res.ok && typeof body.main?.temp === 'number';
      return {
        valid,
        message: valid
          ? `Chave válida — OpenWeatherMap respondeu (${body.main.temp}°C em São Paulo).`
          : `OpenWeatherMap respondeu: ${body.message ?? `HTTP ${res.status}`}`,
      };
    } catch {
      return { valid: false, message: 'Não foi possível contatar a API da OpenWeatherMap (verifique a conexão do servidor).' };
    }
  }

  // O grid multi-gateway (Plataforma & Integrações → Gateways) grava
  // `fornecedor` = payment_providers.code ('STRIPE', 'MERCADO_PAGO', ...),
  // enquanto o wizard de franquia (campo único) manda o rótulo de exibição
  // ('Stripe', 'Mercado Pago'). Sem esta normalização o teste de conectividade
  // do grid caía sempre no default ("provedor não identificado") mesmo com
  // chave válida. Aceita as duas formas, sem depender de maiúsculas.
  private normalizeGatewayProvider(provider: string): string {
    const p = (provider ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '');
    const map: Record<string, string> = {
      asaas: 'Asaas',
      mercadopago: 'Mercado Pago',
      pagarme: 'Pagar.me',
      stripe: 'Stripe',
    };
    return map[p] ?? provider;
  }

  async testGateway(provider: string, apiKey: string, ambiente: string): Promise<TestResult> {
    const key = (apiKey ?? '').trim();
    if (key.length < 6) return { valid: false, message: 'Informe uma chave de API para testar.' };
    try {
      switch (this.normalizeGatewayProvider(provider)) {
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
    } catch (e) {
      if (e instanceof SsrfBlockedError) return { valid: false, message: mensagemBloqueio(e) };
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
        // `integration` é OBRIGATÓRIO na Evolution API v2 (sem ele o create
        // responde 400 "Invalid integration", a instância nunca nasce e o
        // connect abaixo dá 404 — o QR nunca aparecia). A v1 ignora o campo.
        const criada = await fetchWithTimeout(`${base}/instance/create`, {
          method: 'POST',
          headers: { apikey: key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ instanceName: instance, qrcode: true, integration: 'WHATSAPP-BAILEYS' }),
        }).catch(() => null);
        if (criada && (criada.status === 401 || criada.status === 403)) {
          return { available: false, message: `Evolution API recusou a apikey (HTTP ${criada.status}) — confira a API Key global do servidor.` };
        }

        const res = await fetchWithTimeout(`${base}/instance/connect/${encodeURIComponent(instance)}`, { headers: { apikey: key } });
        if (res.status !== 200) {
          return {
            available: false,
            message: res.status === 404
              ? `Evolution API não encontrou a instância "${instance}" (HTTP 404) — confira a URL Base e a API Key.`
              : `Evolution API respondeu ${res.status} ao solicitar o QR Code.`,
          };
        }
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
    } catch (e) {
      if (e instanceof SsrfBlockedError) return { available: false, message: mensagemBloqueio(e) };
      return { available: false, message: 'Não foi possível contatar o servidor informado para gerar o QR Code.' };
    }
  }

  // RN-038 / B-03 — envio de mensagem de texto pela instância WhatsApp já
  // cadastrada no painel (Evolution API / Z-API). `destino` = só dígitos com
  // DDI (5511999999999). Nunca devolve o texto (que carrega o código OTP) no
  // `detalhe` — o chamador loga o resultado.
  async sendWhatsAppText(
    provider: string, urlBase: string, apiKey: string, instanceName: string, destino: string, texto: string,
  ): Promise<WhatsAppSendResult> {
    const key = (apiKey ?? '').trim();
    const base = (urlBase ?? '').trim().replace(/\/+$/, '');
    const instance = (instanceName ?? 'techdriver').trim() || 'techdriver';
    if (!key || !base) return { sent: false, message: 'Integração WhatsApp sem URL base ou API Key.' };
    try {
      if (provider === 'Evolution API') {
        // `text` é o formato da v2; `textMessage.text` o da v1 — cada versão
        // ignora o campo da outra, então uma única chamada serve às duas.
        const res = await fetchWithTimeout(`${base}/message/sendText/${encodeURIComponent(instance)}`, {
          method: 'POST',
          headers: { apikey: key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ number: destino, text: texto, textMessage: { text: texto } }),
        });
        return res.status === 200 || res.status === 201
          ? { sent: true, status: res.status, message: 'Evolution API aceitou a mensagem.' }
          : { sent: false, status: res.status, message: `Evolution API respondeu ${res.status} ao enviar a mensagem.` };
      }
      if (provider === 'Z-API') {
        const res = await fetchWithTimeout(`${base}/send-text`, {
          method: 'POST',
          headers: { 'Client-Token': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: destino, message: texto }),
        });
        return res.status === 200 || res.status === 201
          ? { sent: true, status: res.status, message: 'Z-API aceitou a mensagem.' }
          : { sent: false, status: res.status, message: `Z-API respondeu ${res.status} ao enviar a mensagem.` };
      }
      return { sent: false, message: `Envio de texto livre não suportado pelo provedor "${provider}".` };
    } catch {
      return { sent: false, message: 'Não foi possível contatar o servidor do WhatsApp.' };
    }
  }

  // RN-038 / B-03 — Meta Cloud API não aceita texto livre para quem não abriu
  // conversa nas últimas 24 h: o OTP sai por TEMPLATE aprovado (categoria
  // AUTENTICAÇÃO) no WhatsApp Manager. O template de autenticação da Meta tem
  // o código como parâmetro do corpo e, se tiver botão "copiar código", o
  // mesmo código como parâmetro do botão (index 0).
  async sendWhatsAppMetaTemplate(params: {
    phoneNumberId: string; accessToken: string; destino: string;
    template: string; idioma: string; parametros: string[]; botaoCodigo?: string | null;
  }): Promise<WhatsAppSendResult> {
    const token = (params.accessToken ?? '').trim();
    const phoneNumberId = (params.phoneNumberId ?? '').trim();
    if (!token || !/^\d+$/.test(phoneNumberId) || !params.template) {
      return { sent: false, message: 'Meta Cloud API sem access token, Phone Number ID ou template configurado.' };
    }
    const components: unknown[] = [
      { type: 'body', parameters: params.parametros.map((text) => ({ type: 'text', text })) },
    ];
    if (params.botaoCodigo) {
      components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: params.botaoCodigo }] });
    }
    try {
      const res = await fetchWithTimeout(`https://graph.facebook.com/${META_GRAPH_VERSION}/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: params.destino,
          type: 'template',
          template: { name: params.template, language: { code: params.idioma || 'pt_BR' }, components },
        }),
      });
      if (res.status === 200) return { sent: true, status: 200, message: 'Meta Cloud API aceitou a mensagem.' };
      const body: any = await res.json().catch(() => ({}));
      const erro = body?.error?.message ? ` — ${String(body.error.message).slice(0, 200)}` : '';
      return { sent: false, status: res.status, message: `Meta Cloud API respondeu ${res.status}${erro}.` };
    } catch {
      return { sent: false, message: 'Não foi possível contatar a Meta Graph API.' };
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
