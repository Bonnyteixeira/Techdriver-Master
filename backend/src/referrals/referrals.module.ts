import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriverReferral } from './entities/driver-referral.entity';
import { PassengerReferral } from './entities/passenger-referral.entity';
import { TenantReferral } from './entities/tenant-referral.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { User } from '../users/entities/user.entity';
import { MarketingReferralProgram } from '../marketing/entities/referral-program.entity';
import { ReferralsService } from './referrals.service';
import { ReferralsController } from './referrals.controller';
import { WalletsModule } from '../wallets/wallets.module';
import { NotificationsModule } from '../notifications/notifications.module';

// AuditLogsModule não é importado — é @Global (ver audit-logs.module.ts).
// Tenant/User entram só via TypeOrmModule.forFeature (metadado de repositório,
// não importa TenantsModule/UsersModule) — TenantsModule é @Global() e resolve
// ReferralsService via ModuleRef em runtime (ver TenantsService), não por
// import estático, exatamente pra evitar o ciclo TenantsModule→ReferralsModule
// →UsersModule→TenantsModule que um import de UsersModule aqui criaria.
@Module({
  imports: [
    TypeOrmModule.forFeature([DriverReferral, PassengerReferral, TenantReferral, Motorista, Passageiro, Tenant, User, MarketingReferralProgram]),
    WalletsModule,
    NotificationsModule,
  ],
  controllers: [ReferralsController],
  providers: [ReferralsService],
  exports: [ReferralsService],
})
export class ReferralsModule {}
