import { IntegrationsService } from './integrations.service';
import { assertPublicUrl, SsrfBlockedError } from '../common/utils/ssrf-guard.util';

// Pareamento do WhatsApp por QR Code (Plataforma & Integrações → WhatsApp).
// O guard de SSRF é simulado aqui: resolver DNS de verdade não é o foco.
jest.mock('../common/utils/ssrf-guard.util', () => {
  const real = jest.requireActual('../common/utils/ssrf-guard.util');
  return { ...real, assertPublicUrl: jest.fn() };
});

const BASE = 'https://evolution.exemplo.com.br';
const resp = (status: number, body: unknown = {}) => ({ status, ok: status < 300, json: async () => body }) as any;

describe('IntegrationsService.createWhatsAppQr', () => {
  let service: IntegrationsService;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    service = new IntegrationsService();
    (assertPublicUrl as jest.Mock).mockResolvedValue([{ address: '203.0.113.10', family: 4 }]);
    fetchSpy = jest.spyOn(global, 'fetch' as any);
  });

  afterEach(() => jest.restoreAllMocks());

  it('Evolution API: cria a instância com integration WHATSAPP-BAILEYS (obrigatório na v2) e devolve o QR', async () => {
    fetchSpy
      .mockResolvedValueOnce(resp(201))
      .mockResolvedValueOnce(resp(200, { base64: 'data:image/png;base64,AAAA' }));

    const r = await service.createWhatsAppQr('Evolution API', BASE, 'chave', 'techdriver');

    expect(r).toEqual(expect.objectContaining({ available: true, qrCodeBase64: 'data:image/png;base64,AAAA' }));
    const [urlCreate, optsCreate] = fetchSpy.mock.calls[0];
    expect(urlCreate).toBe(`${BASE}/instance/create`);
    expect(JSON.parse(optsCreate.body)).toEqual({ instanceName: 'techdriver', qrcode: true, integration: 'WHATSAPP-BAILEYS' });
    expect(fetchSpy.mock.calls[1][0]).toBe(`${BASE}/instance/connect/techdriver`);
  });

  it('Evolution API: apikey recusada no create vira mensagem clara (não tenta o connect)', async () => {
    fetchSpy.mockResolvedValueOnce(resp(401));
    const r = await service.createWhatsAppQr('Evolution API', BASE, 'errada', 'techdriver');
    expect(r.available).toBe(false);
    expect(r.message).toMatch(/recusou a apikey/);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('Evolution API: instância inexistente (404) explica o que conferir', async () => {
    fetchSpy.mockResolvedValueOnce(resp(400)).mockResolvedValueOnce(resp(404));
    const r = await service.createWhatsAppQr('Evolution API', BASE, 'chave', 'techdriver');
    expect(r.available).toBe(false);
    expect(r.message).toMatch(/não encontrou a instância "techdriver"/);
  });

  it('URL Base em rede interna/localhost: diz que foi bloqueado por segurança (não "fora do ar")', async () => {
    (assertPublicUrl as jest.Mock).mockRejectedValue(new SsrfBlockedError('Endereço não permitido (rede interna/reservada).'));
    const r = await service.createWhatsAppQr('Evolution API', 'http://192.168.0.50:8080', 'chave', 'techdriver');
    expect(r.available).toBe(false);
    expect(r.message).toMatch(/precisa ser um endereço público/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('servidor fora do ar continua com a mensagem de contato', async () => {
    fetchSpy.mockRejectedValue(new Error('ECONNREFUSED'));
    const r = await service.createWhatsAppQr('Z-API', BASE, 'token', 'techdriver');
    expect(r).toEqual({ available: false, message: 'Não foi possível contatar o servidor informado para gerar o QR Code.' });
  });
});

describe('IntegrationsService.testWhatsApp — bloqueio de SSRF com mensagem clara', () => {
  afterEach(() => jest.restoreAllMocks());

  it('URL Base local é recusada explicando o motivo', async () => {
    (assertPublicUrl as jest.Mock).mockRejectedValue(new SsrfBlockedError('Endereço não permitido (rede interna).'));
    const r = await new IntegrationsService().testWhatsApp('Evolution API', 'http://localhost:8080', 'chave');
    expect(r.valid).toBe(false);
    expect(r.message).toMatch(/servidores em localhost ou na rede local são bloqueados/);
  });
});
