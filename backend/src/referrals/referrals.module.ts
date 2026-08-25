import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriverReferral } from './entities/driver-referral.entity';
import { PassengerReferral } from './entities/passenger-referral.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { MarketingReferralProgram } from '../marketing/entities/referral-program.entity';
import { ReferralsService } from './referrals.service';
import { ReferralsController } from './referrals.controller';
import { WalletsModule } from '../wallets/wallets.module';
import { NotificationsModule } from '../notifications/notifications.module';

// AuditLogsModule não é importado — é @Global (ver audit-logs.module.ts).
@Module({
  imports: [
    TypeOrmModule.forFeature([DriverReferral, PassengerReferral, Motorista, Passageiro, MarketingReferralProgram]),
    WalletsModule,
    NotificationsModule,
  ],
  controllers: [ReferralsController],
  providers: [ReferralsService],
  exports: [ReferralsService],
})
export class ReferralsModule {}
