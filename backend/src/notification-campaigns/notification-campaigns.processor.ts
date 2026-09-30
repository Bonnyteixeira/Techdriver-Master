import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { NOTIFICATION_CAMPAIGNS_QUEUE } from '../queue/queue.module';
import { NotificationCampaignsSchedulerService } from './notification-campaigns-scheduler.service';

// P10 (hardening): worker que de fato executa a checagem de campanhas
// vencidas a cada ocorrência do job — o BullMQ garante que só uma réplica
// processa cada "tick", eliminando o disparo duplicado que o setInterval
// antigo permitia com mais de uma instância do backend.
@Processor(NOTIFICATION_CAMPAIGNS_QUEUE)
export class NotificationCampaignsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationCampaignsProcessor.name);

  constructor(private readonly schedulerService: NotificationCampaignsSchedulerService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${NOTIFICATION_CAMPAIGNS_QUEUE}`)
  async process(job: Job): Promise<void> {
    if (job.name !== 'check-due') return;
    await this.schedulerService.checkAndRun();
  }
}
