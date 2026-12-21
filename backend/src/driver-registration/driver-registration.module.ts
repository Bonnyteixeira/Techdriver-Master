import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ReferralsModule } from '../referrals/referrals.module';
import { StorageModule } from '../storage/storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DriverRegistrationService } from './driver-registration.service';
import { DriverRegistrationController, DriverRegistrationExistingAccountController } from './driver-registration.controller';

// Sem TypeOrmModule.forFeature: DriverRegistrationService lê/escreve via
// DataSource.getRepository()/dataSource.transaction() direto (mesmo padrão de
// MasterService.onboardFranchise()) — as entities já são descobertas
// globalmente pelo glob em TypeOrmModule.forRootAsync (app.module.ts).
@Module({
  imports: [AuthModule, ReferralsModule, StorageModule, NotificationsModule],
  controllers: [DriverRegistrationController, DriverRegistrationExistingAccountController],
  providers: [DriverRegistrationService],
})
export class DriverRegistrationModule {}
