import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Passageiro } from './entities/passageiro.entity';
import { PassengerDisciplinaryAction } from './entities/passenger-disciplinary-action.entity';
import { CupomVinculado } from './entities/cupom-vinculado.entity';
import { PassageirosService } from './passageiros.service';
import { PassageirosController } from './passageiros.controller';
import { PassengerDisciplinaryService } from './passenger-disciplinary.service';
import { PassengerDisciplinaryController } from './passenger-disciplinary.controller';
import { CuponsVinculadosService } from './cupons-vinculados.service';
import { CuponsVinculadosController } from './cupons-vinculados.controller';
import { CuponsModule } from '../cupons/cupons.module';

@Module({
  imports: [TypeOrmModule.forFeature([Passageiro, PassengerDisciplinaryAction, CupomVinculado]), CuponsModule],
  controllers: [PassageirosController, PassengerDisciplinaryController, CuponsVinculadosController],
  providers: [PassageirosService, PassengerDisciplinaryService, CuponsVinculadosService],
  exports: [PassageirosService],
})
export class PassageirosModule {}
