import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConsentRecord } from './entities/consent-record.entity';
import { LgpdRequest } from './entities/lgpd-request.entity';
import { LgpdService } from './lgpd.service';
import { LgpdController } from './lgpd.controller';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([ConsentRecord, LgpdRequest])],
  controllers: [LgpdController],
  providers: [LgpdService],
  exports: [LgpdService],
})
export class LgpdModule {}
