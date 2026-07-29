import { PaymentProviderRegistry } from './payment-provider.registry';
import { AsaasAdapter } from './adapters/asaas.adapter';
import { MercadoPagoAdapter } from './adapters/mercado-pago.adapter';
import { PagarmeAdapter } from './adapters/pagarme.adapter';
import { StripeAdapter } from './adapters/stripe.adapter';
import { PagBankAdapter } from './adapters/pagbank.adapter';
import { EfiAdapter } from './adapters/efi.adapter';

describe('PaymentProviderRegistry', () => {
  it('resolve os 6 adapters oficiais por code e retorna undefined pros não implementados', () => {
    const registry = new PaymentProviderRegistry(new AsaasAdapter(), new MercadoPagoAdapter(), new PagarmeAdapter(), new StripeAdapter(), new PagBankAdapter(), new EfiAdapter());

    expect(registry.get('ASAAS')?.code).toBe('ASAAS');
    expect(registry.get('MERCADO_PAGO')?.code).toBe('MERCADO_PAGO');
    expect(registry.get('PAGARME')?.code).toBe('PAGARME');
    expect(registry.get('STRIPE')?.code).toBe('STRIPE');
    expect(registry.get('PAGBANK')?.code).toBe('PAGBANK');
    expect(registry.get('EFI')?.code).toBe('EFI');
    expect(registry.get('IUGU')).toBeUndefined();
    expect(registry.isImplementado('PAGBANK')).toBe(true);
    expect(registry.isImplementado('EFI')).toBe(true);
    expect(registry.isImplementado('IUGU')).toBe(false);
  });
});
