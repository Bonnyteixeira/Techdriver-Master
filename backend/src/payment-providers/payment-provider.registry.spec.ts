import { PaymentProviderRegistry } from './payment-provider.registry';
import { AsaasAdapter } from './adapters/asaas.adapter';
import { MercadoPagoAdapter } from './adapters/mercado-pago.adapter';

describe('PaymentProviderRegistry', () => {
  it('resolve adapters registrados por code e retorna undefined pros não implementados', () => {
    const registry = new PaymentProviderRegistry(new AsaasAdapter(), new MercadoPagoAdapter());

    expect(registry.get('ASAAS')?.code).toBe('ASAAS');
    expect(registry.get('MERCADO_PAGO')?.code).toBe('MERCADO_PAGO');
    expect(registry.get('STRIPE')).toBeUndefined();
    expect(registry.isImplementado('ASAAS')).toBe(true);
    expect(registry.isImplementado('PAGARME')).toBe(false);
  });
});
