import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LgpdModule } from '../lgpd/lgpd.module';
import { ReferralsModule } from '../referrals/referrals.module';
import { StorageModule } from '../storage/storage.module';
import { PassengerRegistrationService } from './passenger-registration.service';
import { PassengerRegistrationController, PassengerCompletarCadastroController } from './passenger-registration.controller';

// Sem TypeOrmModule.forFeature: PassengerRegistrationService lê/escreve via
// DataSource.getRepository()/dataSource.transaction() direto — mesmo padrão
// de DriverRegistrationModule (driver-registration/driver-registration.module.ts).
@Module({
  imports: [AuthModule, LgpdModule, ReferralsModule, StorageModule],
  controllers: [PassengerRegistrationController, PassengerCompletarCadastroController],
  providers: [PassengerRegistrationService],
})
export class PassengerRegistrationModule {}
