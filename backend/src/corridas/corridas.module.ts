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
import { CorridasAgendadasProcessor } from './corridas-agendadas.processor';
import { OcorrenciasService } from './ocorrencias.service';
import { OcorrenciasController } from './ocorrencias.controller';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { PricingRulesModule } from '../pricing-rules/pricing-rules.module';
import { BillingPlansModule } from '../billing-plans/billing-plans.module';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { DispatchModule } from '../dispatch/dispatch.module';
import { DynamicFaresModule } from '../dynamic-fares/dynamic-fares.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Corrida, Motorista, Passageiro, CorridaAgendada, Ocorrencia]),
    PricingRulesModule,
    BillingPlansModule,
    MotoristasModule,
    PassageirosModule,
    DispatchModule,
    DynamicFaresModule,
  ],
  controllers: [CorridasController, CorridasAgendadasController, OcorrenciasController],
  providers: [CorridasService, CorridasAgendadasService, CorridasAgendadasSchedulerService, CorridasAgendadasProcessor, OcorrenciasService],
  exports: [CorridasService],
})
export class CorridasModule {}
