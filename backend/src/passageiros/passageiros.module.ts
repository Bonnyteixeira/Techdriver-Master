import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Passageiro } from './entities/passageiro.entity';
import { PassengerDisciplinaryAction } from './entities/passenger-disciplinary-action.entity';
import { CupomVinculado } from './entities/cupom-vinculado.entity';
// Só o repositório de Corrida é importado aqui (TypeOrmModule.forFeature),
// nunca CorridasModule/CorridasService — evitaria dependência circular
// (mesmo cuidado já documentado em TrackingModule).
import { Corrida } from '../corridas/entities/corrida.entity';
import { PassageirosService } from './passageiros.service';
import { PassageirosController } from './passageiros.controller';
import { PassengerDisciplinaryService } from './passenger-disciplinary.service';
import { PassengerDisciplinaryController } from './passenger-disciplinary.controller';
import { CuponsVinculadosService } from './cupons-vinculados.service';
import { CuponsVinculadosController } from './cupons-vinculados.controller';
import { CuponsModule } from '../cupons/cupons.module';
import { TrackingModule } from '../tracking/tracking.module';
import { PassengerProfileController } from './passenger-profile.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Passageiro, PassengerDisciplinaryAction, CupomVinculado, Corrida]), CuponsModule, TrackingModule],
  // PassengerProfileController (rota de um segmento, passengers/me) —
  // igual ao cuidado já documentado em MotoristasModule: nenhum conflito
  // aqui porque este prefixo (passengers/me) é distinto do passageiros/
  // usado pelo CRUD administrativo abaixo.
  controllers: [PassageirosController, PassengerDisciplinaryController, CuponsVinculadosController, PassengerProfileController],
  providers: [PassageirosService, PassengerDisciplinaryService, CuponsVinculadosService],
  exports: [PassageirosService],
})
export class PassageirosModule {}
