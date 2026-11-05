import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentProvider } from './entities/payment-provider.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { PaymentRoutingRule } from './entities/payment-routing-rule.entity';
import { AsaasAdapter } from './adapters/asaas.adapter';
import { MercadoPagoAdapter } from './adapters/mercado-pago.adapter';
import { PagarmeAdapter } from './adapters/pagarme.adapter';
import { StripeAdapter } from './adapters/stripe.adapter';
import { PagBankAdapter } from './adapters/pagbank.adapter';
import { EfiAdapter } from './adapters/efi.adapter';
import { PaymentProviderRegistry } from './payment-provider.registry';
import { PaymentRouterService } from './payment-router.service';
import { MetodosCorridaService } from './metodos-corrida.service';
import { CobrancaGatewayService } from './cobranca-gateway.service';
import { Tenant } from '../tenants/entities/tenant.entity';
import { TenantPaymentProvidersService } from './tenant-payment-providers.service';
import { TenantPaymentProvidersController } from './tenant-payment-providers.controller';
import { PaymentRoutingRulesService } from './payment-routing-rules.service';
import { PaymentRoutingRulesController } from './payment-routing-rules.controller';
import { PaymentProvidersCatalogController } from './payment-providers-catalog.controller';
import { IntegrationsModule } from '../integrations/integrations.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentProvider, TenantPaymentProvider, PaymentRoutingRule, Tenant]),
    IntegrationsModule,
    AuthModule,
  ],
  controllers: [TenantPaymentProvidersController, PaymentRoutingRulesController, PaymentProvidersCatalogController],
  providers: [AsaasAdapter, MercadoPagoAdapter, PagarmeAdapter, StripeAdapter, PagBankAdapter, EfiAdapter, PaymentProviderRegistry, PaymentRouterService, TenantPaymentProvidersService, PaymentRoutingRulesService, MetodosCorridaService, CobrancaGatewayService],
  exports: [PaymentRouterService, PaymentProviderRegistry, AsaasAdapter, MetodosCorridaService, CobrancaGatewayService],
})
export class PaymentProvidersModule {}
