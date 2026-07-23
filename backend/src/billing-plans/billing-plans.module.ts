import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriverBillingPlan } from './entities/driver-billing-plan.entity';
import { DriverSubscription } from './entities/driver-subscription.entity';
import { DriverDailyPayment } from './entities/driver-daily-payment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { BillingPlansService } from './billing-plans.service';
import { BillingPlansController } from './billing-plans.controller';

@Module({
  imports: [TypeOrmModule.forFeature([DriverBillingPlan, DriverSubscription, DriverDailyPayment, Motorista])],
  controllers: [BillingPlansController],
  providers: [BillingPlansService],
  exports: [BillingPlansService],
})
export class BillingPlansModule {}
