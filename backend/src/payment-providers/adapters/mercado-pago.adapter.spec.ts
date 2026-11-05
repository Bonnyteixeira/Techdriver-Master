import { createHmac } from 'crypto';
import { MercadoPagoAdapter } from './mercado-pago.adapter';
import { GatewayConfiguracaoError, PagamentoIncertoError, permiteFailover } from '../interfaces/payment-provider.interface';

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
      const ts = String(Math.floor(Date.now() / 1000));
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

    it('CAP-12 — rejeita assinatura válida com ts fora da janela (replay)', () => {
      const secret = 'segredo-mp';
      const ts = String(Math.floor(Date.now() / 1000) - 3600);
      const manifest = `id:mp-123;request-id:req-1;ts:${ts};`;
      const hash = createHmac('sha256', secret).update(manifest).digest('hex');
      expect(adapter.validateWebhook({ ambiente: 'Produção', webhookSecret: secret }, `ts=${ts},v1=${hash}|req-1|mp-123`)).toBe(false);
    });

    it('rejeita sem webhookSecret configurado', () => {
      expect(adapter.validateWebhook({ ambiente: 'Produção' }, 'ts=1,v1=x|req|id')).toBe(false);
    });
  });

  describe('Etapa 2 — capacidades, idempotência, expiração e erros tipados', () => {
    const real = { ambiente: 'Produção' as const, accessToken: 'tok' };
    const pix = { externalReference: 'p', value: 1, dueDate: '2026-01-01', customerName: 'J' };

    it('CAP-01 — declara Pix assinado e cartão ausente (GAP-03)', () => {
      expect(adapter.capacidades()).toMatchObject({
        pix: true, webhookAssinado: true, idempotencia: true, expiracaoPixMinutos: true, cartaoSalvo: false, preAutorizacao: false,
      });
    });

    it('CAP-06/CAP-14 — envia X-Idempotency-Key e expiração em minutos', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true, json: async () => ({ id: 1, status: 'pending' }) } as any);
      const antes = Date.now();
      await adapter.createPix(real, { ...pix, expiraEmMinutos: 15, idempotencyKey: 'pay-1:pix:1' });
      const init = fetchSpy.mock.calls[0][1] as any;
      expect(init.headers['X-Idempotency-Key']).toBe('pay-1:pix:1');
      const exp = new Date(JSON.parse(init.body).date_of_expiration).getTime();
      expect(exp - antes).toBeGreaterThanOrEqual(15 * 60_000 - 1000);
      expect(exp - antes).toBeLessThan(16 * 60_000);
    });

    it('P0-02 — com credencial real, resposta sem QR não inventa QR', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true, json: async () => ({ id: 9, status: 'pending' }) } as any);
      const r = await adapter.createPix(real, pix);
      expect(r.pixQrCode).toBeUndefined();
      expect(r.pixPayload).toBeUndefined();
    });

    it('P0-02 — sem credencial em produção recusa (dry-run proibido)', async () => {
      const env = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        await expect(adapter.createPix(semCredencial, pix)).rejects.toThrow(/dry-run é proibido em produção/);
      } finally { process.env.NODE_ENV = env; }
    });

    it('RN-047 — 5xx vira PagamentoIncertoError; 4xx vira GatewayConfiguracaoError', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 502, text: async () => 'bad gateway' } as any);
      await expect(adapter.createPix(real, pix)).rejects.toBeInstanceOf(PagamentoIncertoError);
      jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 400, text: async () => 'invalid' } as any);
      await expect(adapter.createPix(real, pix)).rejects.toBeInstanceOf(GatewayConfiguracaoError);
    });

    it('F3-12 — timeout/rede vira PagamentoIncertoError (nunca failover)', async () => {
      jest.spyOn(global, 'fetch').mockRejectedValueOnce(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
      const err = await adapter.createPix(real, pix).catch((x) => x);
      expect(err).toBeInstanceOf(PagamentoIncertoError);
      expect(permiteFailover(err)).toBe(false);
    });

    it('CAP-05 — estorno parcial manda amount e a chave de idempotência', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'approved' }) } as any);
      await adapter.refund(real, '123', { valor: 4.5, idempotencyKey: 'k' });
      const init = fetchSpy.mock.calls[0][1] as any;
      expect(JSON.parse(init.body)).toEqual({ amount: 4.5 });
      expect(init.headers['X-Idempotency-Key']).toBe('k');
    });

    it('CAP-12 — getStatus normaliza a situação (approved com devolução = ESTORNADO_PARCIAL)', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValueOnce({
        ok: true, json: async () => ({ status: 'approved', transaction_amount: 10, transaction_amount_refunded: 2 }),
      } as any);
      expect(await adapter.getStatus(real, '1')).toEqual({ status: 'approved', value: 10, situacao: 'ESTORNADO_PARCIAL' });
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
