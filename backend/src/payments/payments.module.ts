import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { Payment } from './entities/payment.entity';
import { AsaasService } from './asaas.service';
import { BillingPlansModule } from '../billing-plans/billing-plans.module';
import { SiemModule } from '../siem/siem.module';

@Module({
  imports: [TypeOrmModule.forFeature([Payment]), BillingPlansModule, SiemModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, AsaasService],
  exports: [PaymentsService, AsaasService],
})
export class PaymentsModule {}
