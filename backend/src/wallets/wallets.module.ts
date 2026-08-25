import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WalletsService } from './wallets.service';
import { WalletsController } from './wallets.controller';
import { PassengerWalletController } from './passenger-wallet.controller';
import { Wallet } from './entities/wallet.entity';
import { WalletTransaction } from './entities/wallet-transaction.entity';
import { WalletTopup } from './entities/wallet-topup.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { AuthModule } from '../auth/auth.module';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CuponsModule } from '../cupons/cupons.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Wallet, WalletTransaction, WalletTopup, Motorista, DriverPixKey, Passageiro]),
    AuthModule,
    PaymentProvidersModule,
    NotificationsModule,
    CuponsModule,
  ],
  controllers: [WalletsController, PassengerWalletController],
  providers: [WalletsService],
  exports: [WalletsService],
})
export class WalletsModule {}
