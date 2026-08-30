import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Passageiro } from './entities/passageiro.entity';
import { PassengerDisciplinaryAction } from './entities/passenger-disciplinary-action.entity';
import { CupomVinculado } from './entities/cupom-vinculado.entity';
// Só o repositório de Corrida é importado aqui (TypeOrmModule.forFeature),
// nunca CorridasModule/CorridasService — evitaria dependência circular
// (mesmo cuidado já documentado em TrackingModule). Rating/Tenant seguem o
// mesmo cuidado — só o repositório, pra "Minha Jornada"/"Sua Avaliação"
// (getMyStats), nunca RatingsModule/TenantsModule inteiros.
import { Corrida } from '../corridas/entities/corrida.entity';
import { Rating } from '../ratings/entities/rating.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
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
  imports: [TypeOrmModule.forFeature([Passageiro, PassengerDisciplinaryAction, CupomVinculado, Corrida, Rating, Tenant]), CuponsModule, TrackingModule],
  // Hardening P-07: os sub-controllers de path mais específico
  // (passageiros/disciplina, passageiros/cupons-vinculados) precisam vir ANTES
  // de PassageirosController — que tem @Get(':id') com ParseUUIDPipe. O Express
  // casa rotas sobrepostas na ORDEM DE REGISTRO, não pela mais específica: com
  // PassageirosController primeiro, GET /passageiros/disciplina casava
  // 'passageiros/:id' com id="disciplina" → 400 "uuid is expected". Mesmo
  // achado real já corrigido no MotoristasModule.
  // PassengerProfileController usa prefixo distinto (passengers/me) — não colide.
  controllers: [PassengerDisciplinaryController, CuponsVinculadosController, PassengerProfileController, PassageirosController],
  providers: [PassageirosService, PassengerDisciplinaryService, CuponsVinculadosService],
  exports: [PassageirosService],
})
export class PassageirosModule {}
