import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LgpdExportChallenge } from './entities/lgpd-export-challenge.entity';
import { LgpdSelfExportService } from './lgpd-self-export.service';
import { LgpdSelfExportController } from './lgpd-self-export.controller';
import { User } from '../users/entities/user.entity';
import { AuthModule } from '../auth/auth.module';

// Separado do LgpdModule (@Global) porque precisa do AuthModule (MfaService,
// LoginThrottleService) — importá-lo no LgpdModule global criaria ciclo com
// módulos que o AuthModule já importa.
@Module({
  imports: [TypeOrmModule.forFeature([LgpdExportChallenge, User]), AuthModule],
  controllers: [LgpdSelfExportController],
  providers: [LgpdSelfExportService],
})
export class LgpdSelfServiceModule {}
