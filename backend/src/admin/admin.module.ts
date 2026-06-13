import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { CorridasModule } from '../corridas/corridas.module';
import { PaymentsModule } from '../payments/payments.module';
import { LeadsModule } from '../leads/leads.module';

@Module({
  imports: [MotoristasModule, PassageirosModule, CorridasModule, PaymentsModule, LeadsModule],
  controllers: [AdminController],
})
export class AdminModule {}
