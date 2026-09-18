import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { PricingRulesModule } from '../pricing-rules/pricing-rules.module';
import { DynamicFaresModule } from '../dynamic-fares/dynamic-fares.module';
import { CategoryPricingEngine } from './category-pricing.engine';

// Motor único de tarifa (CAT-04). Reúne as três fontes — PricingRule,
// ServiceCategory e DynamicFare — mais a soma de serviços personalizados,
// num único ponto consumido por Corridas (estimativa/cards/fechamento) e por
// Service Categories (simuladores do painel).
@Module({
  imports: [
    TypeOrmModule.forFeature([CustomService, Tenant]),
    PricingRulesModule,
    DynamicFaresModule,
  ],
  providers: [CategoryPricingEngine],
  exports: [CategoryPricingEngine],
})
export class PricingEngineModule {}
