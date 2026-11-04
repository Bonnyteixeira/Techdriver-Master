import { createHmac } from 'crypto';
import { StripeAdapter } from './stripe.adapter';
import {
  GatewayConfiguracaoError, PagamentoIncertoError, PagamentoRecusadoError, permiteFailover,
} from '../interfaces/payment-provider.interface';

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

    it('CAP-08 — amount_capturable_updated = AUTORIZADO, com id do evento', () => {
      expect(adapter.processWebhook({ id: 'evt_1', type: 'payment_intent.amount_capturable_updated', data: { object: { id: 'pi_1' } } }))
        .toEqual({ externalId: 'pi_1', externalReference: undefined, status: 'AUTORIZADO', eventId: 'evt_1' });
    });

    it('CAP-08 — charge.refunded parcial × total', () => {
      const parcial = adapter.processWebhook({ id: 'evt_2', type: 'charge.refunded', data: { object: { id: 'ch_1', payment_intent: 'pi_1', amount_captured: 1000, amount_refunded: 300, refunded: false } } });
      expect(parcial).toMatchObject({ externalId: 'pi_1', status: 'ESTORNADO_PARCIAL', valorEstornado: 3 });
      const total = adapter.processWebhook({ id: 'evt_3', type: 'charge.refunded', data: { object: { id: 'ch_1', payment_intent: 'pi_1', amount_captured: 1000, amount_refunded: 1000, refunded: true } } });
      expect(total).toMatchObject({ externalId: 'pi_1', status: 'ESTORNADO', valorEstornado: 10 });
    });

    it('CAP-08 — disputa NÃO é estorno (IGNORAR)', () => {
      expect(adapter.processWebhook({ id: 'evt_4', type: 'charge.dispute.created', data: { object: { id: 'dp_1', payment_intent: 'pi_1' } } }))
        .toMatchObject({ status: 'IGNORAR' });
    });
  });

  describe('Etapa 2 — cartão pelo SDK (CAP-03/CAP-04/CAP-05)', () => {
    const real = { ambiente: 'Produção' as const, secretKey: 'sk_live_x', publicKey: 'pk_live_x' };
    const ok = (body: unknown) => ({ ok: true, json: async () => body }) as any;
    const form = (call: any[]) => new URLSearchParams((call[1] as any).body);

    it('CAP-01 — Stripe declara cartão completo', () => {
      expect(adapter.capacidades()).toMatchObject({ tokenizacaoCliente: true, cartaoSalvo: true, preAutorizacao: true, capturaParcial: true, estornoParcial: true, webhookAssinado: true, idempotencia: true });
    });

    it('CAP-03 — prepararCadastroCartao cria Customer + SetupIntent e devolve só chave pública + client_secret', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch')
        .mockResolvedValueOnce(ok({ id: 'cus_1' }))
        .mockResolvedValueOnce(ok({ id: 'seti_1', client_secret: 'seti_1_secret_abc' }));
      const r = await adapter.prepararCadastroCartao(real, { customerName: 'Ana', externalReference: 'pass-1', idempotencyKey: 'k' });
      expect(r).toEqual({ clienteExternoId: 'cus_1', setupId: 'seti_1', clientSecret: 'seti_1_secret_abc', chavePublica: 'pk_live_x' });
      expect(JSON.stringify(r)).not.toContain('sk_live');
      expect(form(fetchSpy.mock.calls[1]).get('usage')).toBe('off_session');
      expect((fetchSpy.mock.calls[1][1] as any).headers['Idempotency-Key']).toBe('k:setup');
    });

    it('CAP-03 — sem chave pública recusa como configuração', async () => {
      await expect(adapter.prepararCadastroCartao({ ambiente: 'Produção', secretKey: 'sk' }, { customerName: 'A', externalReference: 'p' }))
        .rejects.toBeInstanceOf(GatewayConfiguracaoError);
    });

    it('CAP-03 — confirmarCadastroCartao guarda só pm/últimos 4/bandeira', async () => {
      jest.spyOn(global, 'fetch')
        .mockResolvedValueOnce(ok({ id: 'seti_1', status: 'succeeded', payment_method: 'pm_1', customer: 'cus_1', metadata: { external_reference: 'pass-1' } }))
        .mockResolvedValueOnce(ok({ id: 'pm_1', card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2030, funding: 'credit' }, billing_details: { name: 'Ana' } }));
      expect(await adapter.confirmarCadastroCartao(real, 'seti_1')).toEqual({
        clienteExternoId: 'cus_1', tokenCartao: 'pm_1', bandeira: 'visa', ultimos4: '4242', expMes: 12, expAno: 2030, funcao: 'credit', titular: 'Ana', externalReference: 'pass-1',
      });
    });

    it('CAP-04 — autorizar usa capture_method=manual, off_session e Idempotency-Key', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce(ok({ id: 'pi_1', status: 'requires_capture', amount: 2550, amount_capturable: 2550 }));
      const r = await adapter.autorizar(real, { clienteExternoId: 'cus_1', tokenCartao: 'pm_1', value: 25.5, externalReference: 'pay-1', idempotencyKey: 'pay-1:autorizar:0' });
      expect(r).toEqual({ externalId: 'pi_1', situacao: 'AUTORIZADO', status: 'requires_capture', valorAutorizado: 25.5 });
      const body = form(fetchSpy.mock.calls[0]);
      expect(body.get('capture_method')).toBe('manual');
      expect(body.get('off_session')).toBe('true');
      expect(body.get('amount')).toBe('2550');
      expect((fetchSpy.mock.calls[0][1] as any).headers['Idempotency-Key']).toBe('pay-1:autorizar:0');
    });

    it('RN-047 — cartão recusado (402 card_error) vira PagamentoRecusadoError, sem failover', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 402, text: async () => JSON.stringify({ error: { type: 'card_error', message: 'Your card was declined.', decline_code: 'insufficient_funds' } }) } as any);
      const err = await adapter.autorizar(real, { clienteExternoId: 'c', tokenCartao: 'pm', value: 10, externalReference: 'p' }).catch((e) => e);
      expect(err).toBeInstanceOf(PagamentoRecusadoError);
      expect(err.codigo).toBe('insufficient_funds');
      expect(permiteFailover(err)).toBe(false);
    });

    it('RN-047 — 500 do Stripe é incerto (conciliação)', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'erro' } as any);
      await expect(adapter.autorizar(real, { clienteExternoId: 'c', tokenCartao: 'pm', value: 10, externalReference: 'p' }))
        .rejects.toBeInstanceOf(PagamentoIncertoError);
    });

    it('CAP-04 — capturar valor menor que o autorizado (amount_to_capture)', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce(ok({ id: 'pi_1', status: 'succeeded', amount_received: 2000 }));
      expect(await adapter.capturar(real, 'pi_1', 20, 'k')).toEqual({ status: 'succeeded', valorCapturado: 20 });
      expect(form(fetchSpy.mock.calls[0]).get('amount_to_capture')).toBe('2000');
    });

    it('CAP-05 — estorno parcial manda amount em centavos', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce(ok({ status: 'succeeded' }));
      await adapter.refund(real, 'pi_1', { valor: 3.1, idempotencyKey: 'pay-1:estorno:1' });
      const body = form(fetchSpy.mock.calls[0]);
      expect(body.get('amount')).toBe('310');
      expect(body.get('payment_intent')).toBe('pi_1');
      expect((fetchSpy.mock.calls[0][1] as any).headers['Idempotency-Key']).toBe('pay-1:estorno:1');
    });

    it('P0-02 — sem secretKey em produção não devolve id fictício', async () => {
      const env = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        await expect(adapter.createPix(semCredencial, { externalReference: 'p', value: 1, dueDate: '2026-01-01', customerName: 'J' }))
          .rejects.toBeInstanceOf(GatewayConfiguracaoError);
      } finally { process.env.NODE_ENV = env; }
    });
  });
});
