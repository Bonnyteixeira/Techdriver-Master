import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { CORRIDAS_AGENDADAS_QUEUE } from '../queue/queue.module';
import { CorridasAgendadasSchedulerService } from './corridas-agendadas-scheduler.service';

// P10 (hardening): worker que de fato executa a checagem de corridas
// agendadas vencidas a cada ocorrência do job — o BullMQ garante que só uma
// réplica processa cada "tick", eliminando o disparo duplicado que o
// setInterval antigo permitia com mais de uma instância do backend.
@Processor(CORRIDAS_AGENDADAS_QUEUE)
export class CorridasAgendadasProcessor extends WorkerHost {
  private readonly logger = new Logger(CorridasAgendadasProcessor.name);

  constructor(private readonly schedulerService: CorridasAgendadasSchedulerService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${CORRIDAS_AGENDADAS_QUEUE}`)
  async process(job: Job): Promise<void> {
    if (job.name !== 'check-due') return;
    await this.schedulerService.checkAndRun();
  }
}
