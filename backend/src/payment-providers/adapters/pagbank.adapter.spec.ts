import { createHash } from 'crypto';
import { PagBankAdapter } from './pagbank.adapter';

describe('PagBankAdapter', () => {
  let adapter: PagBankAdapter;
  const semCredencial = { ambiente: 'Sandbox' as const };

  beforeEach(() => {
    adapter = new PagBankAdapter();
    jest.restoreAllMocks();
  });

  it('createPix em dry-run (sem token) não chama fetch e retorna dado fictício sinalizado', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await adapter.createPix(semCredencial, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.externalId).toMatch(/^dry_/);
    expect(result.pixPayload).toBeDefined();
  });

  it('createPix com token chama a Orders API real e extrai o qr_code', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'ORDE_1',
        qr_codes: [{ id: 'QRCO_1', text: 'copia-cola', links: [{ rel: 'QRCODE.PNG', href: 'https://x/qr.png' }] }],
      }),
    } as any);

    const result = await adapter.createPix({ ambiente: 'Sandbox', secretKey: 'token-real' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, options] = fetchSpy.mock.calls[0];
    expect((options as any).headers.Authorization).toBe('Bearer token-real');
    expect(result).toEqual({ externalId: 'ORDE_1', status: 'WAITING', pixQrCode: 'https://x/qr.png', pixPayload: 'copia-cola' });
  });

  it('createBoleto retorna boletoUrl/boletoLinhaDigitavel', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'ORDE_2',
        charges: [{
          id: 'CHAR_1', status: 'WAITING',
          payment_method: { boleto: { formatted_barcode: '000' } },
          links: [{ rel: 'SELF', media: 'application/pdf', href: 'https://boleto.pagseguro.com.br/x.pdf' }],
        }],
      }),
    } as any);

    const result = await adapter.createBoleto({ ambiente: 'Sandbox', secretKey: 'token-real' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João', customerDocument: '12345678900' });

    expect(result.boletoUrl).toBe('https://boleto.pagseguro.com.br/x.pdf');
    expect(result.boletoLinhaDigitavel).toBe('000');
  });

  it('createCreditCard/createDebitCard lançam erro honesto (sem tokenização client-side)', async () => {
    await expect(adapter.createCreditCard()).rejects.toThrow(/encriptação client-side/);
    await expect(adapter.createDebitCard()).rejects.toThrow(/encriptação client-side/);
  });

  it('createSubscription lança erro honesto (exige plano pré-cadastrado, produto separado)', async () => {
    await expect(adapter.createSubscription()).rejects.toThrow(/plano pré-cadastrado/);
  });

  it('lança erro quando a API responde com status de erro', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 401, text: async () => 'unauthorized' } as any);
    await expect(adapter.createPix({ ambiente: 'Sandbox', secretKey: 'chave-invalida' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' })).rejects.toThrow(/401/);
  });

  describe('validateWebhook', () => {
    it('valida SHA-256("token-rawBody") com o secretKey', () => {
      const rawBody = '{"id":"CHAR_1"}';
      const hash = createHash('sha256').update(`segredo-${rawBody}`).digest('hex');
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', secretKey: 'segredo' }, `${hash}|${rawBody}`)).toBe(true);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', secretKey: 'segredo' }, `errado|${rawBody}`)).toBe(false);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox' }, `${hash}|${rawBody}`)).toBe(false);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', secretKey: 'segredo' }, undefined)).toBe(false);
    });
  });

  describe('processWebhook', () => {
    it('mapeia PAID pra APROVADO (charge isolado)', () => {
      expect(adapter.processWebhook({ id: 'CHAR_1', status: 'PAID', reference_id: 'pay-1' })).toEqual({ externalId: 'CHAR_1', externalReference: 'pay-1', status: 'APROVADO', eventId: 'CHAR_1:PAID' });
    });
    it('mapeia a partir de order.charges[0]', () => {
      expect(adapter.processWebhook({ charges: [{ id: 'CHAR_1', status: 'PAID', reference_id: 'pay-1' }] })).toEqual({ externalId: 'CHAR_1', externalReference: 'pay-1', status: 'APROVADO', eventId: 'CHAR_1:PAID' });
    });
    it('retorna null quando não há id', () => {
      expect(adapter.processWebhook({})).toBeNull();
    });
    it('retorna null pra status desconhecido', () => {
      expect(adapter.processWebhook({ id: 'CHAR_1', status: 'ALGO_NOVO' })).toBeNull();
    });
  });
});
