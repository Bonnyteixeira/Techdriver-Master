import { PagarmeAdapter } from './pagarme.adapter';

describe('PagarmeAdapter', () => {
  let adapter: PagarmeAdapter;
  const semCredencial = { ambiente: 'Sandbox' as const };

  beforeEach(() => {
    adapter = new PagarmeAdapter();
    jest.restoreAllMocks();
  });

  it('createPix em dry-run (sem secretKey) não chama fetch e retorna dado fictício sinalizado', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const result = await adapter.createPix(semCredencial, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.externalId).toMatch(/^dry_/);
    expect(result.pixQrCode).toBeDefined();
  });

  it('createPix com secretKey chama a Orders API real (order + charge + qr code)', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'or_1',
        status: 'pending',
        charges: [{ id: 'ch_1', status: 'pending', last_transaction: { qr_code_url: 'img', qr_code: 'copia-cola' } }],
      }),
    } as any);

    const result = await adapter.createPix({ ambiente: 'Sandbox', secretKey: 'chave-real' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ externalId: 'ch_1', status: 'pending', pixQrCode: 'img', pixPayload: 'copia-cola' });
  });

  it('createBoleto retorna boletoUrl/boletoLinhaDigitavel', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'or_2',
        status: 'pending',
        charges: [{ id: 'ch_2', status: 'pending', last_transaction: { url: 'https://x/boleto', line: '000' } }],
      }),
    } as any);

    const result = await adapter.createBoleto({ ambiente: 'Sandbox', secretKey: 'chave-real' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' });

    expect(result.boletoUrl).toBe('https://x/boleto');
    expect(result.boletoLinhaDigitavel).toBe('000');
  });

  it('createCreditCard/createDebitCard lançam erro honesto (sem tokenização client-side)', async () => {
    await expect(adapter.createCreditCard()).rejects.toThrow(/token gerado pelo SDK client-side/);
    await expect(adapter.createDebitCard()).rejects.toThrow(/token gerado pelo SDK client-side/);
  });

  it('lança erro quando a API responde com status de erro', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 401, text: async () => 'unauthorized' } as any);
    await expect(adapter.createPix({ ambiente: 'Sandbox', secretKey: 'chave-invalida' }, { externalReference: 'pay-1', value: 100, dueDate: '2026-01-01', customerName: 'João' })).rejects.toThrow(/401/);
  });

  describe('validateWebhook', () => {
    // Pagar.me v5 não documenta assinatura de payload pra webhooks (levantamento
    // em docs.pagar.me — ver comentário no adapter). A segurança real é a URL de
    // callback por tenant (UUID imprevisível), não um header aqui — por isso
    // sempre aceita, em vez de fingir uma checagem criptográfica que rejeitaria
    // todo webhook real pra sempre.
    it('sempre aceita — Pagar.me não tem esquema de assinatura documentado, a segurança é a URL por tenant', () => {
      expect(adapter.validateWebhook({ ambiente: 'Sandbox', webhookSecret: 'segredo' }, 'qualquer-coisa')).toBe(true);
      expect(adapter.validateWebhook({ ambiente: 'Sandbox' }, undefined)).toBe(true);
    });
  });

  describe('processWebhook', () => {
    it('mapeia charge.paid pra APROVADO', () => {
      expect(adapter.processWebhook({ type: 'charge.paid', data: { id: 'ch_1', status: 'paid', code: 'pay-1' } })).toEqual({ externalId: 'ch_1', externalReference: 'pay-1', status: 'APROVADO' });
    });
    it('retorna null quando não há data.id', () => {
      expect(adapter.processWebhook({})).toBeNull();
    });
    it('retorna null pra status desconhecido', () => {
      expect(adapter.processWebhook({ data: { id: 'ch_1', status: 'algo_novo' } })).toBeNull();
    });
  });
});
