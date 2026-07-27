import { createHmac } from 'crypto';
import { MercadoPagoAdapter } from './mercado-pago.adapter';

describe('MercadoPagoAdapter', () => {
  let adapter: MercadoPagoAdapter;
  const semCredencial = { ambiente: 'Sandbox' as const };

  beforeEach(() => {
    adapter = new MercadoPagoAdapter();
    jest.restoreAllMocks();
  });

  it('createPix em dry-run (sem accessToken) não chama fetch', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await adapter.createPix(semCredencial, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.externalId).toMatch(/^dry_/);
  });

  it('createPix com accessToken chama a Payments API real', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true, json: async () => ({ id: 123, status: 'pending', point_of_interaction: { transaction_data: { qr_code_base64: 'img', qr_code: 'copia-cola' } } }),
    } as any);

    const result = await adapter.createPix({ ambiente: 'Produção', accessToken: 'tok' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });

    expect(fetchSpy).toHaveBeenCalledWith('https://api.mercadopago.com/v1/payments', expect.objectContaining({ method: 'POST' }));
    expect(result).toEqual({ externalId: '123', status: 'pending', pixQrCode: 'img', pixPayload: 'copia-cola' });
  });

  it('createCreditCard/createDebitCard lançam erro claro (sem tokenização de cartão neste fluxo)', async () => {
    await expect(adapter.createCreditCard()).rejects.toThrow(/token gerado pelo SDK/);
    await expect(adapter.createDebitCard()).rejects.toThrow(/token gerado pelo SDK/);
  });

  describe('validateWebhook', () => {
    it('valida a assinatura HMAC-SHA256 no formato documentado do Mercado Pago', () => {
      const secret = 'segredo-mp';
      const ts = '1700000000';
      const dataId = 'mp-123';
      const requestId = 'req-1';
      const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
      const hash = createHmac('sha256', secret).update(manifest).digest('hex');
      const xSignature = `ts=${ts},v1=${hash}`;

      const signature = `${xSignature}|${requestId}|${dataId}`;
      expect(adapter.validateWebhook({ ambiente: 'Produção', webhookSecret: secret }, signature)).toBe(true);
    });

    it('rejeita assinatura com hash incorreto', () => {
      const signature = 'ts=1700000000,v1=hashinvalido|req-1|mp-123';
      expect(adapter.validateWebhook({ ambiente: 'Produção', webhookSecret: 'segredo-mp' }, signature)).toBe(false);
    });

    it('rejeita sem webhookSecret configurado', () => {
      expect(adapter.validateWebhook({ ambiente: 'Produção' }, 'ts=1,v1=x|req|id')).toBe(false);
    });
  });

  describe('processWebhook', () => {
    it('mapeia status approved pra APROVADO (payload já enriquecido pelo WebhooksService)', () => {
      const result = adapter.processWebhook({ type: 'payment', data: { id: 'mp-1' }, status: 'approved', external_reference: 'pay-1' });
      expect(result).toEqual({ externalId: 'mp-1', externalReference: 'pay-1', status: 'APROVADO' });
    });
    it('retorna null quando não é notificação de payment', () => {
      expect(adapter.processWebhook({ type: 'merchant_order' })).toBeNull();
    });
  });
});
