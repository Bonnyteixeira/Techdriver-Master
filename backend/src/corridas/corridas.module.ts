import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Corrida } from './entities/corrida.entity';
import { CorridasService } from './corridas.service';
import { CorridasController } from './corridas.controller';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { PricingRulesModule } from '../pricing-rules/pricing-rules.module';
import { BillingPlansModule } from '../billing-plans/billing-plans.module';

@Module({
  imports: [TypeOrmModule.forFeature([Corrida, Motorista]), PricingRulesModule, BillingPlansModule],
  controllers: [CorridasController],
  providers: [CorridasService],
  exports: [CorridasService],
})
export class CorridasModule {}
