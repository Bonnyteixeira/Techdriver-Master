import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CuponsService } from './cupons.service';
import { CuponsController } from './cupons.controller';
import { Cupom } from './entities/cupom.entity';
import { CupomUso } from './entities/cupom-uso.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Cupom, CupomUso])],
  controllers: [CuponsController],
  providers: [CuponsService],
  exports: [CuponsService],
})
export class CuponsModule {}
