import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentProvider } from './entities/payment-provider.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { PaymentRoutingRule } from './entities/payment-routing-rule.entity';
import { AsaasAdapter } from './adapters/asaas.adapter';
import { MercadoPagoAdapter } from './adapters/mercado-pago.adapter';
import { PaymentProviderRegistry } from './payment-provider.registry';
import { PaymentRouterService } from './payment-router.service';
import { TenantPaymentProvidersService } from './tenant-payment-providers.service';
import { TenantPaymentProvidersController } from './tenant-payment-providers.controller';
import { PaymentRoutingRulesService } from './payment-routing-rules.service';
import { PaymentRoutingRulesController } from './payment-routing-rules.controller';
import { PaymentProvidersCatalogController } from './payment-providers-catalog.controller';
import { IntegrationsModule } from '../integrations/integrations.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentProvider, TenantPaymentProvider, PaymentRoutingRule]),
    IntegrationsModule,
  ],
  controllers: [TenantPaymentProvidersController, PaymentRoutingRulesController, PaymentProvidersCatalogController],
  providers: [AsaasAdapter, MercadoPagoAdapter, PaymentProviderRegistry, PaymentRouterService, TenantPaymentProvidersService, PaymentRoutingRulesService],
  exports: [PaymentRouterService, PaymentProviderRegistry, AsaasAdapter],
})
export class PaymentProvidersModule {}
