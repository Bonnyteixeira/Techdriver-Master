import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Payment } from '../payments/entities/payment.entity';
import { OperationalDashboardService } from './operational-dashboard.service';
import { OperationalDashboardController } from './operational-dashboard.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Payment])],
  controllers: [OperationalDashboardController],
  providers: [OperationalDashboardService],
})
export class OperationalDashboardModule {}
