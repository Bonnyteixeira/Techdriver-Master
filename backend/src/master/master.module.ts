import { Module } from '@nestjs/common';
import { MasterController } from './master.controller';
import { MasterService } from './master.service';
import { TenantsModule } from '../tenants/tenants.module';
import { CitiesModule } from '../cities/cities.module';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { CorridasModule } from '../corridas/corridas.module';
import { PaymentsModule } from '../payments/payments.module';
import { SettingsModule } from '../settings/settings.module';
import { BrandingModule } from '../branding/branding.module';
import { ReferralsModule } from '../referrals/referrals.module';

@Module({
  imports: [TenantsModule, CitiesModule, MotoristasModule, PassageirosModule, CorridasModule, PaymentsModule, SettingsModule, BrandingModule, ReferralsModule],
  controllers: [MasterController],
  providers: [MasterService],
})
export class MasterModule {}
