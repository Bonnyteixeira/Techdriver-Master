import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WithdrawalRequest } from './entities/withdrawal-request.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { WalletTransaction } from '../wallets/entities/wallet-transaction.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { DriverBankAccount } from '../motoristas/entities/driver-bank-account.entity';
import { DriverDocument } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { DriverDailyPayment } from '../billing-plans/entities/driver-daily-payment.entity';
import { DriverSubscription } from '../billing-plans/entities/driver-subscription.entity';
import { WithdrawalsService } from './withdrawals.service';
import { SaqueAutomaticoService } from './saque-automatico.service';
import { SaqueConciliacaoWorkerService } from './saque-conciliacao-worker.service';
import { WithdrawalsController } from './withdrawals.controller';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OperationalRulesModule } from '../operational-rules/operational-rules.module';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WithdrawalRequest, Wallet, WalletTransaction, Motorista, DriverPixKey, DriverBankAccount,
      DriverDocument, DriverDocumentType, DriverDailyPayment, DriverSubscription,
    ]),
    AuthModule, NotificationsModule, OperationalRulesModule, PaymentProvidersModule,
  ],
  controllers: [WithdrawalsController],
  providers: [WithdrawalsService, SaqueAutomaticoService, SaqueConciliacaoWorkerService],
  exports: [WithdrawalsService, SaqueAutomaticoService],
})
export class WithdrawalsModule {}
