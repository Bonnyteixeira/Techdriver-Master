import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CuponsService } from './cupons.service';
import { CuponsController } from './cupons.controller';
import { Cupom } from './entities/cupom.entity';
import { CupomUso } from './entities/cupom-uso.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Cupom, CupomUso, Passageiro])],
  controllers: [CuponsController],
  providers: [CuponsService],
  exports: [CuponsService],
})
export class CuponsModule {}
