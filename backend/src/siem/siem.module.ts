import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SiemService } from './siem.service';
import { SiemController } from './siem.controller';
import { SiemEvent } from './entities/siem-event.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SiemEvent])],
  controllers: [SiemController],
  providers: [SiemService],
  exports: [SiemService],  // exportado para auth, payments, etc. emitirem eventos
})
export class SiemModule {}
