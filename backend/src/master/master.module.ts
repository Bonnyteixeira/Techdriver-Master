import { Module } from '@nestjs/common';
import { MasterController } from './master.controller';
import { TenantsModule } from '../tenants/tenants.module';
import { CitiesModule } from '../cities/cities.module';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { CorridasModule } from '../corridas/corridas.module';
import { PaymentsModule } from '../payments/payments.module';

@Module({
  imports: [TenantsModule, CitiesModule, MotoristasModule, PassageirosModule, CorridasModule, PaymentsModule],
  controllers: [MasterController],
})
export class MasterModule {}
