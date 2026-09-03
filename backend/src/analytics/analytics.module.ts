import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { AnalyticsRollupDiario } from './entities/analytics-rollup-diario.entity';
import { AnalyticsLiveSnapshot } from './entities/analytics-live-snapshot.entity';
import { AnalyticsHistConsolidado } from './entities/analytics-hist-consolidado.entity';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsLiveSnapshotService } from './analytics-live-snapshot.service';
import { AnalyticsCacheService } from './analytics-cache.service';
import { ReadReplicaService } from '../common/database/read-replica.service';
import { AnalyticsRollupSchedulerService } from './analytics-rollup-scheduler.service';
import { AnalyticsRollupProcessor } from './analytics-rollup.processor';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { TrackingModule } from '../tracking/tracking.module';
import { ControladoriaModule } from '../controladoria/controladoria.module';

@Module({
  // Gate 10 (G10-03): Analytics Financeiro consome a DRE OFICIAL da Controladoria.
  // Gate 11: Analytics Rollup Engine — leitura do histórico via analytics_rollup_diario.
  // Gate 12.1: analytics_live_snapshot (dia corrente + contadores, job 30s) +
  //   controladoria_snapshot (DRE materializada, job 5min) + cache Redis.
  //   Os 5 dashboards críticos = rollup + live_snapshot (+ ctb_snapshot), 0 fan-out.
  imports: [
    TypeOrmModule.forFeature([Corrida, AnalyticsRollupDiario, AnalyticsLiveSnapshot, AnalyticsHistConsolidado]),
    MotoristasModule, PassageirosModule, TrackingModule, ControladoriaModule,
  ],
  controllers: [AnalyticsController],
  providers: [
    AnalyticsService, AnalyticsRollupService, AnalyticsLiveSnapshotService,
    AnalyticsCacheService, ReadReplicaService, AnalyticsRollupSchedulerService, AnalyticsRollupProcessor,
  ],
  exports: [AnalyticsRollupService, AnalyticsLiveSnapshotService, AnalyticsCacheService, ReadReplicaService],
})
export class AnalyticsModule {}
