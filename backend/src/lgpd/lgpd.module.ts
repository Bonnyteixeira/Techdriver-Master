import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConsentRecord } from './entities/consent-record.entity';
import { LgpdRequest } from './entities/lgpd-request.entity';
import { AccountDeletionReason } from './entities/account-deletion-reason.entity';
import { LgpdService } from './lgpd.service';
import { LgpdController } from './lgpd.controller';
import { AccountDeletionDriverController } from './account-deletion-driver.controller';
import { AccountDeletionPassengerController } from './account-deletion-passenger.controller';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([ConsentRecord, LgpdRequest, AccountDeletionReason, Motorista, Passageiro])],
  controllers: [LgpdController, AccountDeletionDriverController, AccountDeletionPassengerController],
  providers: [LgpdService],
  exports: [LgpdService],
})
export class LgpdModule {}
