import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConsentRecord } from './entities/consent-record.entity';
import { LgpdRequest } from './entities/lgpd-request.entity';
import { LgpdService } from './lgpd.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([ConsentRecord, LgpdRequest])],
  providers: [LgpdService],
  exports: [LgpdService],
})
export class LgpdModule {}
