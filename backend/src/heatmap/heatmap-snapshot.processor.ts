import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { HEATMAP_SNAPSHOT_QUEUE } from '../queue/queue.module';
import { HeatmapSnapshotSchedulerService } from './heatmap-snapshot.scheduler';

// Gate Mapa de Calor Enterprise — consome o job repetível do snapshot.
// BullMQ entrega a UM worker por ocorrência, mesmo com várias réplicas.
@Processor(HEATMAP_SNAPSHOT_QUEUE)
export class HeatmapSnapshotProcessor extends WorkerHost {
  private readonly logger = new Logger('HeatmapSnapshotProcessor');

  constructor(private readonly scheduler: HeatmapSnapshotSchedulerService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${HEATMAP_SNAPSHOT_QUEUE}`)
  async process(job: Job): Promise<void> {
    if (job.name === 'run-daily') {
      this.logger.log(`Processando snapshot diário do Mapa de Calor (jobId=${job.id})`);
      await this.scheduler.runDaily();
      return;
    }
    if (job.name === 'backfill') {
      this.logger.log(`Processando backfill do Mapa de Calor (jobId=${job.id})`);
      await this.scheduler.runBackfill(job.data ?? {});
      return;
    }
    if (job.name === 'refresh-hoje') {
      await this.scheduler.runRefreshHoje();
      return;
    }
  }
}
