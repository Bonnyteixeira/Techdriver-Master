import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { AnalyticsRollupDiario } from './entities/analytics-rollup-diario.entity';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsRollupSchedulerService } from './analytics-rollup-scheduler.service';
import { AnalyticsRollupProcessor } from './analytics-rollup.processor';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { TrackingModule } from '../tracking/tracking.module';
import { ControladoriaModule } from '../controladoria/controladoria.module';

@Module({
  // Gate 10 (G10-03): Analytics Financeiro consome a DRE OFICIAL da Controladoria.
  // Gate 11: Analytics Rollup Engine — leitura do histórico via analytics_rollup_diario
  //          (O(dias × tenants), não O(corridas)); dia corrente sempre ao vivo.
  imports: [
    TypeOrmModule.forFeature([Corrida, AnalyticsRollupDiario]),
    MotoristasModule, PassageirosModule, TrackingModule, ControladoriaModule,
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, AnalyticsRollupService, AnalyticsRollupSchedulerService, AnalyticsRollupProcessor],
  exports: [AnalyticsRollupService],
})
export class AnalyticsModule {}
