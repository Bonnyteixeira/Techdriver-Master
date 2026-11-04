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

describe('AsaasAdapter — Etapa 2', () => {
  const adapter = new AsaasAdapter();

  it('GAP-01 / CAP-01 — declara cartão e pré-autorização ausentes e webhook não assinado', () => {
    expect(adapter.capacidades()).toMatchObject({ tokenizacaoCliente: false, cartaoSalvo: false, preAutorizacao: false, webhookAssinado: false, pix: true, boleto: true });
  });

  it('P0-01 — não existe mais tokenização com PAN no backend', () => {
    expect((adapter as any).tokenizeCard).toBeUndefined();
    expect((adapter as any).chargeWithToken).toBeUndefined();
  });

  it('CAP-05 — estorno parcial manda value', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'REFUNDED' }) } as any);
    await adapter.refund({ ambiente: 'Produção', secretKey: 'k' }, 'pay_1', { valor: 7.25 });
    expect(JSON.parse((fetchSpy.mock.calls[0][1] as any).body)).toEqual({ value: 7.25 });
    fetchSpy.mockRestore();
  });

  it('CAP-12 — getStatus normaliza CONFIRMED como APROVADO', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'CONFIRMED', value: 10 }) } as any);
    expect(await adapter.getStatus({ ambiente: 'Produção', secretKey: 'k' }, 'pay_1')).toEqual({ status: 'CONFIRMED', value: 10, situacao: 'APROVADO' });
    fetchSpy.mockRestore();
  });
});
