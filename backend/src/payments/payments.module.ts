import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { Payment } from './entities/payment.entity';
import { PassengerCardToken } from '../security/entities/passenger-card-token.entity';
// Só o repositório (nunca CorridasModule inteiro) — CorridasModule já importa
// PaymentsModule, então importar CorridasModule aqui criaria dependência
// circular. Usado só pra validar integridade referencial de rideId em
// PaymentsService.create() (RN — ver comentário no service).
import { Corrida } from '../corridas/entities/corrida.entity';
import { BillingPlansModule } from '../billing-plans/billing-plans.module';
import { SiemModule } from '../siem/siem.module';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { WalletsModule } from '../wallets/wallets.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, PassengerCardToken, Corrida]), BillingPlansModule, SiemModule, PaymentProvidersModule, PassageirosModule, WalletsModule, AuthModule],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
