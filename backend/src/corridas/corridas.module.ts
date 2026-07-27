import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Corrida } from './entities/corrida.entity';
import { CorridaAgendada } from './entities/corrida-agendada.entity';
import { Ocorrencia } from './entities/ocorrencia.entity';
import { CorridasService } from './corridas.service';
import { CorridasController } from './corridas.controller';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { CorridasAgendadasController } from './corridas-agendadas.controller';
import { CorridasAgendadasSchedulerService } from './corridas-agendadas-scheduler.service';
import { OcorrenciasService } from './ocorrencias.service';
import { OcorrenciasController } from './ocorrencias.controller';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { PricingRulesModule } from '../pricing-rules/pricing-rules.module';
import { BillingPlansModule } from '../billing-plans/billing-plans.module';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Corrida, Motorista, Passageiro, CorridaAgendada, Ocorrencia]),
    PricingRulesModule,
    BillingPlansModule,
    MotoristasModule,
    PassageirosModule,
  ],
  controllers: [CorridasController, CorridasAgendadasController, OcorrenciasController],
  providers: [CorridasService, CorridasAgendadasService, CorridasAgendadasSchedulerService, OcorrenciasService],
  exports: [CorridasService],
})
export class CorridasModule {}
