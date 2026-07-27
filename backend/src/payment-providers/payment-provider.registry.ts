import { Injectable } from '@nestjs/common';
import { IPaymentProvider } from './interfaces/payment-provider.interface';
import { AsaasAdapter } from './adapters/asaas.adapter';
import { MercadoPagoAdapter } from './adapters/mercado-pago.adapter';

// Ponto único de registro de adapters — adicionar um provedor novo com
// cobrança real é registrar a classe aqui, nada mais (PaymentRouterService e
// PaymentsService nunca importam um adapter concreto diretamente).
@Injectable()
export class PaymentProviderRegistry {
  private readonly adapters = new Map<string, IPaymentProvider>();

  constructor(asaas: AsaasAdapter, mercadoPago: MercadoPagoAdapter) {
    this.adapters.set(asaas.code, asaas);
    this.adapters.set(mercadoPago.code, mercadoPago);
  }

  get(code: string): IPaymentProvider | undefined {
    return this.adapters.get(code);
  }

  isImplementado(code: string): boolean {
    return this.adapters.has(code);
  }
}
