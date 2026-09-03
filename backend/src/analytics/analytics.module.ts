import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { TrackingModule } from '../tracking/tracking.module';
import { ControladoriaModule } from '../controladoria/controladoria.module';

@Module({
  // Gate 10 (G10-03): Analytics Financeiro consome a DRE OFICIAL da Controladoria
  // (ControladoriaAggregationService), não mais despesas mock + soma no browser.
  imports: [TypeOrmModule.forFeature([Corrida]), MotoristasModule, PassageirosModule, TrackingModule, ControladoriaModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
