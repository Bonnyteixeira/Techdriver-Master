import { AsaasAdapter } from './asaas.adapter';

describe('AsaasAdapter', () => {
  let adapter: AsaasAdapter;
  const semCredencial = { ambiente: 'Sandbox' as const };

  beforeEach(() => {
    adapter = new AsaasAdapter();
    jest.restoreAllMocks();
  });

  it('createPix em dry-run (sem secretKey) não chama fetch e retorna dado fictício sinalizado', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await adapter.createPix(semCredencial, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.externalId).toMatch(/^dry_/);
    expect(result.pixQrCode).toBeDefined();
  });

  it('createPix com secretKey chama a API real da Asaas (customer + payment + qrCode)', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'cus_1' }) } as any)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'pay_1', status: 'PENDING' }) } as any)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ encodedImage: 'img', payload: 'copia-cola' }) } as any);

    const result = await adapter.createPix({ ambiente: 'Sandbox', secretKey: 'chave-real' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ externalId: 'pay_1', status: 'PENDING', pixQrCode: 'img', pixPayload: 'copia-cola' });
  });

  it('createBoleto retorna boletoUrl/boletoLinhaDigitavel', async () => {
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'cus_1' }) } as any)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'pay_2', status: 'PENDING', bankSlipUrl: 'https://x/boleto', identificationField: '000' }) } as any);

    const result = await adapter.createBoleto({ ambiente: 'Sandbox', secretKey: 'chave-real' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });

    expect(result.boletoUrl).toBe('https://x/boleto');
    expect(result.boletoLinhaDigitavel).toBe('000');
  });

  it('lança erro quando a API responde com status de erro', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 401, text: async () => 'unauthorized' } as any);
    await expect(adapter.createPix({ ambiente: 'Sandbox', secretKey: 'chave-invalida' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' })).rejects.toThrow(/401/);
  });

  describe('validateWebhook', () => {
    it('compara o token direto com o webhookSecret salvo', () => {
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'segredo' }, 'segredo')).toBe(true);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'segredo' }, 'errado')).toBe(false);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox' }, 'qualquer')).toBe(false);
    });
  });

  describe('processWebhook', () => {
    it('mapeia CONFIRMED/RECEIVED pra APROVADO', () => {
      expect(adapter.processWebhook({ payment: { id: 'p1', status: 'CONFIRMED', externalReference: 'pay-1' } })).toEqual({ externalId: 'p1', externalReference: 'pay-1', status: 'APROVADO' });
    });
    it('retorna null quando não há payload.payment', () => {
      expect(adapter.processWebhook({})).toBeNull();
    });
    it('retorna null pra status desconhecido', () => {
      expect(adapter.processWebhook({ payment: { id: 'p1', status: 'ALGO_NOVO' } })).toBeNull();
    });
  });
});
