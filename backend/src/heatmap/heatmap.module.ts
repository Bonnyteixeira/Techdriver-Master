import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HeatmapSnapshot } from './entities/heatmap-snapshot.entity';
import { HeatmapDailyUniques } from './entities/heatmap-daily-uniques.entity';
import { HeatmapWindowUniques } from './entities/heatmap-window-uniques.entity';
import { HeatmapNetworkSnapshot } from './entities/heatmap-network-snapshot.entity';
import { HeatmapService } from './heatmap.service';
import { HeatmapController } from './heatmap.controller';
import { HeatmapCacheService } from './heatmap-cache.service';
import { HeatmapSnapshotEngine } from './heatmap-snapshot.engine';
import { HeatmapSnapshotSchedulerService } from './heatmap-snapshot.scheduler';
import { HeatmapSnapshotProcessor } from './heatmap-snapshot.processor';
import { TrackingModule } from '../tracking/tracking.module';

// Gate Mapa de Calor Enterprise — arquitetura de snapshots agregados.
// TenantsModule/ObservabilityModule são @Global (TenantsService/MetricsService
// injetáveis sem import). TrackingModule fornece as posições reais dos
// motoristas para a camada 2 (não importa CorridasModule → sem ciclo).
@Module({
  imports: [
    TypeOrmModule.forFeature([HeatmapSnapshot, HeatmapDailyUniques, HeatmapWindowUniques, HeatmapNetworkSnapshot]),
    TrackingModule,
  ],
  controllers: [HeatmapController],
  providers: [
    HeatmapService,
    HeatmapCacheService,
    HeatmapSnapshotEngine,
    HeatmapSnapshotSchedulerService,
    HeatmapSnapshotProcessor,
  ],
  exports: [HeatmapService, HeatmapSnapshotEngine],
})
export class HeatmapModule {}
