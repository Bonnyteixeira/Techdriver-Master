import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountingService } from './accounting.service';
import { AccountingPortalService } from './accounting-portal.service';
import { AccountingController } from './accounting.controller';
import { AccountingPortalController } from './accounting-portal.controller';
import { AccountingFirm } from './entities/accounting-firm.entity';
import { AccountingUser } from './entities/accounting-user.entity';
import { AccountingFirmTenant } from './entities/accounting-firm-tenant.entity';
import { AccountingUserGrant } from './entities/accounting-user-grant.entity';
import { AccountingDocument } from './entities/accounting-document.entity';
import { FiscalObligation } from './entities/fiscal-obligation.entity';
import { PayrollEntry } from './entities/payroll-entry.entity';
import { HrEmployee } from '../hr/entities/hr-employee.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { ControladoriaModule } from '../controladoria/controladoria.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AccountingFirm, AccountingUser, AccountingFirmTenant, AccountingUserGrant,
      AccountingDocument, FiscalObligation, PayrollEntry, HrEmployee, Tenant,
    ]),
    ControladoriaModule, // GATE 7.1 — Portal consome a Controladoria oficial (não recalcula)
  ],
  controllers: [AccountingController, AccountingPortalController],
  providers: [AccountingService, AccountingPortalService],
  exports: [AccountingService],
})
export class AccountingModule {}
