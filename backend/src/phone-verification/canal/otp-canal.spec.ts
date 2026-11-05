jest.mock('../../common/utils/ssrf-guard.util', () => ({
  assertPublicUrl: jest.fn().mockResolvedValue([{ address: '93.184.216.34', family: 4 }]),
}));

import { IntegrationsService } from '../../integrations/integrations.service';
import { OtpEnvioFalhouError } from '../sms/sms-provider';
import { OtpCanalService, modoOtp } from './otp-canal.service';
import { WhatsAppOtpProvider, lerConfigWhatsApp } from './whatsapp-otp-provider';

// RN-038 / B-03 — OTP por WhatsApp pela integração já cadastrada no painel.
// D4 revisada (2026-11-01): WhatsApp é o canal padrão; SMS só por opção.
// HTTP sempre mockado (fetch global) — nenhum provedor real é chamado.
const TENANT = '11111111-1111-1111-1111-111111111111';
const FONE = '+5511999999999';
const CODIGO = '424242';
const MSG = `TechDriver: seu código de verificação é ${CODIGO}. Válido por 10 minutos.`;

const EVOLUTION = { WHATSAPP_PROVIDER: 'Evolution API', WHATSAPP_BASE_URL: 'https://evo.exemplo.com/', WHATSAPP_API_KEY: 'evo-key', WHATSAPP_INSTANCE_NAME: 'franquia-a' };
const ZAPI = { WHATSAPP_PROVIDER: 'Z-API', WHATSAPP_BASE_URL: 'https://api.z-api.io/instances/ABC/token/DEF', WHATSAPP_API_KEY: 'client-token' };
const META = {
  WHATSAPP_PROVIDER: 'Meta Cloud API', WHATSAPP_API_KEY: 'EAAG-token', WHATSAPP_META_PHONE_NUMBER_ID: '123456789012345',
  WHATSAPP_OTP_TEMPLATE: 'techdriver_codigo',
};

function resposta(status: number, body: unknown = {}) {
  return { status, ok: status < 300, json: async () => body } as any;
}

function corpo(spy: jest.SpyInstance, i = 0) {
  return JSON.parse(spy.mock.calls[i][1].body);
}

describe('WhatsAppOtpProvider — envio por provedor (HTTP mockado)', () => {
  let fetchSpy: jest.SpyInstance;
  const integrations = new IntegrationsService();

  beforeEach(() => { fetchSpy = jest.spyOn(global, 'fetch' as any).mockResolvedValue(resposta(201)); });
  afterEach(() => jest.restoreAllMocks());

  it('Evolution API: POST /message/sendText/{instância} com apikey e o número só em dígitos', async () => {
    const p = new WhatsAppOtpProvider(lerConfigWhatsApp(EVOLUTION, 'TENANT')!, integrations);
    await p.enviar(FONE, MSG, { codigo: CODIGO });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://evo.exemplo.com/message/sendText/franquia-a');
    expect(init.method).toBe('POST');
    expect(init.headers.apikey).toBe('evo-key');
    expect(corpo(fetchSpy)).toEqual({ number: '5511999999999', text: MSG, textMessage: { text: MSG } });
  });

  it('Z-API: POST /send-text com Client-Token', async () => {
    fetchSpy.mockResolvedValue(resposta(200, { zaapId: 'z1' }));
    const p = new WhatsAppOtpProvider(lerConfigWhatsApp(ZAPI, 'MATRIZ')!, integrations);
    await p.enviar(FONE, MSG, { codigo: CODIGO });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://api.z-api.io/instances/ABC/token/DEF/send-text');
    expect(init.headers['Client-Token']).toBe('client-token');
    expect(corpo(fetchSpy)).toEqual({ phone: '5511999999999', message: MSG });
  });

  it('Meta Cloud API: template de autenticação com o código no corpo e no botão "copiar código"', async () => {
    fetchSpy.mockResolvedValue(resposta(200, { messages: [{ id: 'wamid' }] }));
    const p = new WhatsAppOtpProvider(lerConfigWhatsApp(META, 'TENANT')!, integrations);
    await p.enviar(FONE, MSG, { codigo: CODIGO });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v19.0/123456789012345/messages');
    expect(init.headers.Authorization).toBe('Bearer EAAG-token');
    expect(corpo(fetchSpy)).toEqual({
      messaging_product: 'whatsapp', to: '5511999999999', type: 'template',
      template: {
        name: 'techdriver_codigo', language: { code: 'pt_BR' },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: CODIGO }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: CODIGO }] },
        ],
      },
    });
  });

  it('Meta Cloud API: idioma configurável e template sem botão (WHATSAPP_OTP_TEMPLATE_BUTTON=false)', async () => {
    fetchSpy.mockResolvedValue(resposta(200));
    const cfg = lerConfigWhatsApp({ ...META, WHATSAPP_OTP_TEMPLATE_LANG: 'en_US', WHATSAPP_OTP_TEMPLATE_BUTTON: 'false' }, 'TENANT')!;
    await new WhatsAppOtpProvider(cfg, integrations).enviar(FONE, MSG, { codigo: CODIGO });
    const t = corpo(fetchSpy).template;
    expect(t.language).toEqual({ code: 'en_US' });
    expect(t.components).toHaveLength(1);
  });

  it.each([
    ['Evolution API', EVOLUTION, 401],
    ['Z-API', ZAPI, 500],
    ['Meta Cloud API', META, 400],
  ])('%s: resposta != 2xx → OtpEnvioFalhouError, sem o código no log', async (_n, settings, status) => {
    fetchSpy.mockResolvedValue(resposta(status, { error: { message: `parametro invalido: ${CODIGO}` } }));
    const p = new WhatsAppOtpProvider(lerConfigWhatsApp(settings, 'TENANT')!, integrations);
    const warn = jest.spyOn((p as any).logger, 'warn').mockImplementation(() => undefined);
    const erro = await p.enviar(FONE, MSG, { codigo: CODIGO }).catch((e) => e);
    expect(erro).toBeInstanceOf(OtpEnvioFalhouError);
    expect(erro.message).not.toContain(CODIGO);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(CODIGO);
  });

  it('sucesso registra só o telefone mascarado (nunca o código)', async () => {
    const p = new WhatsAppOtpProvider(lerConfigWhatsApp(EVOLUTION, 'TENANT')!, integrations);
    const log = jest.spyOn((p as any).logger, 'log').mockImplementation(() => undefined);
    await p.enviar(FONE, MSG, { codigo: CODIGO });
    expect(JSON.stringify(log.mock.calls)).not.toContain(CODIGO);
    expect(JSON.stringify(log.mock.calls)).not.toContain('5511999999999');
  });

  it('rede fora do ar → OtpEnvioFalhouError', async () => {
    fetchSpy.mockRejectedValue(new Error('ECONNREFUSED'));
    const p = new WhatsAppOtpProvider(lerConfigWhatsApp(ZAPI, 'TENANT')!, integrations);
    jest.spyOn((p as any).logger, 'warn').mockImplementation(() => undefined);
    await expect(p.enviar(FONE, MSG, { codigo: CODIGO })).rejects.toBeInstanceOf(OtpEnvioFalhouError);
  });
});

describe('lerConfigWhatsApp — só escopo completo serve', () => {
  it.each([
    ['sem provedor', {}],
    ['provedor "Outro" (sem API padrão de envio)', { ...EVOLUTION, WHATSAPP_PROVIDER: 'Outro' }],
    ['sem API Key', { ...EVOLUTION, WHATSAPP_API_KEY: '' }],
    ['Evolution/Z-API sem URL base', { ...ZAPI, WHATSAPP_BASE_URL: '' }],
    ['Meta sem template', { ...META, WHATSAPP_OTP_TEMPLATE: '' }],
    ['Meta sem Phone Number ID', { ...META, WHATSAPP_META_PHONE_NUMBER_ID: '' }],
  ])('%s → null', (_n, s) => {
    expect(lerConfigWhatsApp(s as Record<string, string>, 'TENANT')).toBeNull();
  });

  it('Evolution sem nome de instância usa "techdriver" (mesmo padrão do pareamento por QR)', () => {
    const { WHATSAPP_INSTANCE_NAME: _omit, ...semInstancia } = EVOLUTION;
    expect(lerConfigWhatsApp(semInstancia, 'TENANT')?.instancia).toBe('techdriver');
  });
});

describe('OtpCanalService — seleção do canal (D4 revisada)', () => {
  const integrations = new IntegrationsService();
  function servico(porEscopo: Record<string, Record<string, string>>, env: Record<string, string>) {
    const settings = { findOwn: jest.fn(async (t: string | null) => porEscopo[t ?? 'GLOBAL'] ?? {}) };
    return { svc: new OtpCanalService(settings as any, integrations, env), settings };
  }

  it('OTP_CHANNEL vazio = WhatsApp (canal padrão)', () => {
    expect(modoOtp({})).toBe('whatsapp');
    expect(modoOtp({ OTP_CHANNEL: 'whatsapp' })).toBe('whatsapp');
    expect(modoOtp({ OTP_CHANNEL: 'qualquer' })).toBe('whatsapp');
    expect(modoOtp({ OTP_CHANNEL: 'SMS' })).toBe('sms');
  });

  it('integração completa da franquia tem prioridade', async () => {
    const { svc } = servico({ [TENANT]: EVOLUTION, GLOBAL: ZAPI }, { NODE_ENV: 'production' });
    const p = await svc.resolver(TENANT) as WhatsAppOtpProvider;
    expect(p.nome).toBe('whatsapp:Evolution API');
    expect(p.escopo).toBe('TENANT');
    expect(p.canal).toBe('WHATSAPP');
  });

  it('franquia sem integração (ou incompleta) cai na da Matriz — nunca mistura os escopos', async () => {
    const { svc, settings } = servico({ [TENANT]: { WHATSAPP_PROVIDER: 'Z-API', WHATSAPP_API_KEY: 'so-chave' }, GLOBAL: META }, { NODE_ENV: 'production' });
    const p = await svc.resolver(TENANT) as WhatsAppOtpProvider;
    expect(p.nome).toBe('whatsapp:Meta Cloud API');
    expect(p.escopo).toBe('MATRIZ');
    expect(settings.findOwn).toHaveBeenCalledWith(TENANT);
    expect(settings.findOwn).toHaveBeenCalledWith(null);
  });

  it('produção sem WhatsApp em lugar nenhum → null (503 OTP_CHANNEL_NOT_CONFIGURED), mesmo com SMS_PROVIDER=log', async () => {
    const { svc } = servico({}, { NODE_ENV: 'production', SMS_PROVIDER: 'log' });
    await expect(svc.resolver(TENANT)).resolves.toBeNull();
    expect(svc.canal).toBe('WHATSAPP');
    expect(svc.codigoIndisponivel).toBe('OTP_CHANNEL_NOT_CONFIGURED');
  });

  it('fora de produção sem WhatsApp → adapter de log simulando WhatsApp', async () => {
    const { svc } = servico({}, { NODE_ENV: 'development' });
    const p = await svc.resolver(TENANT);
    expect(p?.nome).toBe('log');
    expect(p?.canal).toBe('WHATSAPP');
  });

  it('OTP_CHANNEL=sms: ignora o WhatsApp e mantém o comportamento da Etapa 1', async () => {
    const prod = servico({ [TENANT]: EVOLUTION }, { NODE_ENV: 'production', OTP_CHANNEL: 'sms' });
    await expect(prod.svc.resolver(TENANT)).resolves.toBeNull();
    expect(prod.svc.codigoIndisponivel).toBe('SMS_PROVIDER_NOT_CONFIGURED');
    expect(prod.svc.canal).toBe('SMS');
    expect(prod.settings.findOwn).not.toHaveBeenCalled();
    const dev = servico({}, { NODE_ENV: 'development', OTP_CHANNEL: 'sms' });
    expect((await dev.svc.resolver(TENANT))?.canal).toBe('SMS');
  });
});
