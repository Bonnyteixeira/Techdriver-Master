import { IntegrationsService } from './integrations.service';

// Foco: o grid multi-gateway grava `fornecedor` = payment_providers.code
// ('STRIPE', 'MERCADO_PAGO', ...). O teste de conectividade precisa aceitar
// tanto o code quanto o rótulo de exibição ('Stripe', 'Mercado Pago').
describe('IntegrationsService.testGateway — normalização de provedor', () => {
  let service: IntegrationsService;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    service = new IntegrationsService();
    fetchSpy = jest.spyOn(global, 'fetch' as any).mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({}),
    } as any);
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['STRIPE', 'https://api.stripe.com/v1/balance'],
    ['Stripe', 'https://api.stripe.com/v1/balance'],
    ['stripe', 'https://api.stripe.com/v1/balance'],
  ])('reconhece o provedor "%s" e chama a API correta', async (provider, expectedUrl) => {
    const res = await service.testGateway(provider, 'sk_test_123456', 'Produção');
    expect(res.valid).toBe(true);
    expect(fetchSpy).toHaveBeenCalledWith(expectedUrl, expect.anything());
  });

  it('reconhece o code "MERCADO_PAGO" do catálogo', async () => {
    const res = await service.testGateway('MERCADO_PAGO', 'APP_USR-123456', 'Produção');
    expect(res.valid).toBe(true);
    expect(fetchSpy).toHaveBeenCalledWith('https://api.mercadopago.com/users/me', expect.anything());
  });

  it('reconhece o code "PAGARME" do catálogo', async () => {
    const res = await service.testGateway('PAGARME', 'sk_test_123456', 'Produção');
    expect(res.valid).toBe(true);
    expect(fetchSpy).toHaveBeenCalledWith('https://api.pagar.me/core/v5/balance', expect.anything());
  });

  it('provedor realmente desconhecido continua caindo no default (sem teste)', async () => {
    const res = await service.testGateway('Cielo', 'chave-qualquer-123', 'Produção');
    expect(res.valid).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
