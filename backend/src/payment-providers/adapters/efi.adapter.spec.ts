import * as https from 'https';
import { EfiAdapter } from './efi.adapter';

jest.mock('https');

function mockHttpsOnce(statusCode: number, body: unknown) {
  (https.request as unknown as jest.Mock).mockImplementationOnce((_options: unknown, callback: (res: unknown) => void) => {
    const handlers: Record<string, (...args: unknown[]) => void> = {};
    const res = { statusCode, on: (ev: string, fn: (...args: unknown[]) => void) => { handlers[ev] = fn; return res; } };
    callback(res);
    process.nextTick(() => {
      handlers['data']?.(JSON.stringify(body));
      handlers['end']?.();
    });
    return { on: jest.fn(), write: jest.fn(), end: jest.fn() };
  });
}

describe('EfiAdapter', () => {
  let adapter: EfiAdapter;
  const credenciaisPix = {
    ambiente: 'Sandbox' as const, publicKey: 'client-id', secretKey: 'client-secret',
    certificado: Buffer.from('cert-fake').toString('base64'), chavePix: 'chave-pix-123',
  };

  beforeEach(() => {
    adapter = new EfiAdapter();
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  describe('createPix (API Pix — mTLS)', () => {
    it('dry-run (credenciais incompletas) não chama https e retorna dado fictício sinalizado', async () => {
      const result = await adapter.createPix({ ambiente: 'Sandbox' }, { externalReference: 'pay-1-uuid', value: 100, dueDate: '2026-01-01', customerName: 'João' });
      expect(https.request).not.toHaveBeenCalled();
      expect(result.externalId).toMatch(/^dry_/);
    });

    it('com credenciais completas obtém token OAuth2 (mTLS) e cria a cobrança PIX', async () => {
      mockHttpsOnce(200, { access_token: 'token-abc' });
      mockHttpsOnce(200, { txid: 'txid123', status: 'ATIVA', pixCopiaECola: 'copia-cola', loc: { location: 'pix.example.com/qr/1' } });

      const result = await adapter.createPix(credenciaisPix, { externalReference: 'pay-1-uuid', value: 100, dueDate: '2026-01-01', customerName: 'João', customerDocument: '12345678900' });

      expect(https.request).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ externalId: 'txid123', status: 'ATIVA', pixQrCode: 'https://pix.example.com/qr/1', pixPayload: 'copia-cola' });
    });

    it('lança erro quando a API responde com status de erro', async () => {
      mockHttpsOnce(200, { access_token: 'token-abc' });
      mockHttpsOnce(400, { nome: 'cobranca.invalida' });

      await expect(adapter.createPix(credenciaisPix, { externalReference: 'pay-1-uuid', value: 100, dueDate: '2026-01-01', customerName: 'João' })).rejects.toThrow(/400/);
    });
  });

  it('createCreditCard/createDebitCard lançam erro honesto (sem tokenização client-side)', async () => {
    await expect(adapter.createCreditCard()).rejects.toThrow(/tokenização client-side/);
    await expect(adapter.createDebitCard()).rejects.toThrow(/tokenização client-side/);
  });

  it('createSubscription lança erro honesto (Pix Automático exige adesão contratual separada)', async () => {
    await expect(adapter.createSubscription()).rejects.toThrow(/adesão contratual/);
  });

  describe('createBoleto (API Cobranças — sem mTLS)', () => {
    it('dry-run (sem client_id/client_secret) não chama fetch', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch');
      const result = await adapter.createBoleto({ ambiente: 'Sandbox' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(result.externalId).toMatch(/^dry_/);
    });

    it('autentica via /v1/authorize e cria a cobrança one-step', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch')
        .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { access_token: 'tok' } }) } as any)
        .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { charge_id: 123, status: 'waiting', barcode: '000', link: 'https://x' } }) } as any);

      const result = await adapter.createBoleto({ ambiente: 'Sandbox', publicKey: 'cid', secretKey: 'csecret' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João', customerDocument: '12345678900' });

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ externalId: '123', status: 'waiting', boletoUrl: 'https://x', boletoLinhaDigitavel: '000' });
    });
  });

  describe('refund (API Pix — resolve endToEndId antes de devolver)', () => {
    it('busca a cobrança, extrai o endToEndId e devolve o valor', async () => {
      mockHttpsOnce(200, { access_token: 'token-abc' }); // oauth pra GET cob
      mockHttpsOnce(200, { valor: { original: '100.00' }, pix: [{ endToEndId: 'E12345', valor: '100.00' }] }); // GET cob
      mockHttpsOnce(200, { access_token: 'token-abc' }); // oauth pra PUT devolucao
      mockHttpsOnce(200, { status: 'EM_PROCESSAMENTO' }); // PUT devolucao

      const result = await adapter.refund(credenciaisPix, 'txid123');

      expect(https.request).toHaveBeenCalledTimes(4);
      expect(result).toEqual({ status: 'EM_PROCESSAMENTO' });
    });

    it('lança erro quando a cobrança ainda não tem endToEndId (não paga)', async () => {
      mockHttpsOnce(200, { access_token: 'token-abc' });
      mockHttpsOnce(200, { valor: { original: '100.00' } });

      await expect(adapter.refund(credenciaisPix, 'txid123')).rejects.toThrow(/endToEndId/);
    });
  });

  describe('validateWebhook', () => {
    it('compara o hmac da query string direto com o webhookSecret salvo', () => {
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'hmac-registrado' }, 'hmac-registrado')).toBe(true);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'hmac-registrado' }, 'hmac-errado')).toBe(false);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox' }, 'qualquer')).toBe(false);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'hmac-registrado' }, undefined)).toBe(false);
    });
  });

  describe('processWebhook', () => {
    it('webhook de Pix só notifica recebimento confirmado — sempre APROVADO', () => {
      expect(adapter.processWebhook({ pix: [{ txid: 'txid123', valor: '100.00', endToEndId: 'E1' }] })).toEqual({ externalId: 'txid123', status: 'APROVADO', eventId: 'E1' });
    });
    it('retorna null quando não há pix[]', () => {
      expect(adapter.processWebhook({})).toBeNull();
    });
  });
});
