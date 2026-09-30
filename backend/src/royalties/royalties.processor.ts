import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ROYALTIES_QUEUE } from '../queue/queue.module';
import { RoyaltiesSchedulerService } from './royalties-scheduler.service';

// P10 (hardening): worker que de fato consome o job repetível agendado por
// RoyaltiesSchedulerService.onModuleInit() — o BullMQ só entrega o job a UM
// worker por ocorrência, mesmo com várias réplicas do backend rodando.
@Processor(ROYALTIES_QUEUE)
export class RoyaltiesProcessor extends WorkerHost {
  private readonly logger = new Logger(RoyaltiesProcessor.name);

  constructor(private readonly royaltiesSchedulerService: RoyaltiesSchedulerService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${ROYALTIES_QUEUE}`)
  async process(job: Job): Promise<void> {
    if (job.name !== 'run-monthly') return;
    this.logger.log(`Processando job de royalties mensais (jobId=${job.id})`);
    await this.royaltiesSchedulerService.runMonthlyCalculation();
  }
}
