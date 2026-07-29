import { createHmac } from 'crypto';
import { StripeAdapter } from './stripe.adapter';

describe('StripeAdapter', () => {
  let adapter: StripeAdapter;
  const semCredencial = { ambiente: 'Sandbox' as const };

  beforeEach(() => {
    adapter = new StripeAdapter();
    jest.restoreAllMocks();
  });

  it('createPix em dry-run (sem secretKey) não chama fetch e retorna dado fictício sinalizado', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await adapter.createPix(semCredencial, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.externalId).toMatch(/^dry_/);
    expect(result.pixQrCode).toBeDefined();
  });

  it('createPix com secretKey chama o PaymentIntents (form-urlencoded) e extrai o QR code', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'pi_1',
        status: 'requires_action',
        next_action: { pix_display_qr_code: { image_url_png: 'img', data: 'copia-cola' } },
      }),
    } as any);

    const result = await adapter.createPix({ ambiente: 'Sandbox', secretKey: 'chave-real' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, options] = fetchSpy.mock.calls[0];
    expect((options as any).headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(result).toEqual({ externalId: 'pi_1', status: 'requires_action', pixQrCode: 'img', pixPayload: 'copia-cola' });
  });

  it('createBoleto retorna boletoUrl/boletoLinhaDigitavel', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'pi_2',
        status: 'requires_action',
        next_action: { boleto_display_details: { hosted_voucher_url: 'https://x/boleto', number: '000' } },
      }),
    } as any);

    const result = await adapter.createBoleto({ ambiente: 'Sandbox', secretKey: 'chave-real' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João', customerDocument: '12345678900' });

    expect(result.boletoUrl).toBe('https://x/boleto');
    expect(result.boletoLinhaDigitavel).toBe('000');
  });

  it('createCreditCard/createDebitCard lançam erro honesto (sem tokenização client-side)', async () => {
    await expect(adapter.createCreditCard()).rejects.toThrow(/Stripe\.js/);
    await expect(adapter.createDebitCard()).rejects.toThrow(/Stripe\.js/);
  });

  it('createSubscription cria customer + subscription com collection_method=send_invoice', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'cus_1' }) } as any)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'sub_1', status: 'active' }) } as any);

    const result = await adapter.createSubscription({ ambiente: 'Sandbox', secretKey: 'chave-real' }, { externalReference: 'sub-1', value: 100, dueDate: '2026-01-01', customerName: 'João', cycle: 'MONTHLY' });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ externalId: 'sub_1', status: 'active' });
  });

  it('lança erro quando a API responde com status de erro', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 401, text: async () => 'unauthorized' } as any);
    await expect(adapter.createPix({ ambiente: 'Sandbox', secretKey: 'chave-invalida' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' })).rejects.toThrow(/401/);
  });

  describe('validateWebhook', () => {
    it('valida HMAC-SHA256 sobre "timestamp.rawBody" com o webhookSecret', () => {
      const rawBody = '{"type":"payment_intent.succeeded"}';
      const ts = String(Math.floor(Date.now() / 1000));
      const hash = createHmac('sha256', 'segredo').update(`${ts}.${rawBody}`).digest('hex');
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'segredo' }, `t=${ts},v1=${hash}|${rawBody}`)).toBe(true);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'segredo' }, `t=${ts},v1=errado|${rawBody}`)).toBe(false);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox' }, `t=${ts},v1=${hash}|${rawBody}`)).toBe(false);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'segredo' }, undefined)).toBe(false);
    });

    it('rejeita timestamp fora da tolerância de 5min (proteção contra replay)', () => {
      const rawBody = '{"type":"payment_intent.succeeded"}';
      const tsAntigo = String(Math.floor(Date.now() / 1000) - 3600);
      const hash = createHmac('sha256', 'segredo').update(`${tsAntigo}.${rawBody}`).digest('hex');
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'segredo' }, `t=${tsAntigo},v1=${hash}|${rawBody}`)).toBe(false);
    });
  });

  describe('processWebhook', () => {
    it('mapeia payment_intent.succeeded pra APROVADO', () => {
      expect(adapter.processWebhook({ type: 'payment_intent.succeeded', data: { object: { id: 'pi_1', metadata: { external_reference: 'pay-1' } } } })).toEqual({ externalId: 'pi_1', externalReference: 'pay-1', status: 'APROVADO' });
    });
    it('retorna null quando não há data.object.id', () => {
      expect(adapter.processWebhook({})).toBeNull();
    });
    it('retorna null pra tipo de evento desconhecido', () => {
      expect(adapter.processWebhook({ type: 'customer.created', data: { object: { id: 'pi_1' } } })).toBeNull();
    });
  });
});
