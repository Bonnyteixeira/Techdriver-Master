import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CorporateCompany } from './entities/corporate-company.entity';
import { CorporateContract } from './entities/corporate-contract.entity';
import { CorporateCostCenter } from './entities/corporate-cost-center.entity';
import { CorporateEmployee } from './entities/corporate-employee.entity';
import { CorporateUsageRule } from './entities/corporate-usage-rule.entity';
import { CorporateRideRequest } from './entities/corporate-ride-request.entity';
import { CorporateRide } from './entities/corporate-ride.entity';
import { CorporateInvoice } from './entities/corporate-invoice.entity';
import { CorporateService } from './corporate.service';
import { CorporateController } from './corporate.controller';

@Module({
  imports: [TypeOrmModule.forFeature([
    CorporateCompany, CorporateContract, CorporateCostCenter, CorporateEmployee,
    CorporateUsageRule, CorporateRideRequest, CorporateRide, CorporateInvoice,
  ])],
  controllers: [CorporateController],
  providers: [CorporateService],
  exports: [CorporateService],
})
export class CorporateModule {}
