import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountingService } from './accounting.service';
import { AccountingController } from './accounting.controller';
import { AccountingFirm } from './entities/accounting-firm.entity';
import { AccountingUser } from './entities/accounting-user.entity';
import { AccountingDocument } from './entities/accounting-document.entity';
import { FiscalObligation } from './entities/fiscal-obligation.entity';
import { PayrollEntry } from './entities/payroll-entry.entity';
import { HrEmployee } from '../hr/entities/hr-employee.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AccountingFirm, AccountingUser, AccountingDocument, FiscalObligation, PayrollEntry, HrEmployee])],
  controllers: [AccountingController],
  providers: [AccountingService],
  exports: [AccountingService],
})
export class AccountingModule {}
