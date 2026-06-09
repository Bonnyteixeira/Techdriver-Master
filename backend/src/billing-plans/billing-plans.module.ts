import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriverBillingPlan } from './entities/driver-billing-plan.entity';
import { DriverSubscription } from './entities/driver-subscription.entity';
import { BillingPlansService } from './billing-plans.service';

@Module({
  imports: [TypeOrmModule.forFeature([DriverBillingPlan, DriverSubscription])],
  providers: [BillingPlansService],
  exports: [BillingPlansService],
})
export class BillingPlansModule {}
