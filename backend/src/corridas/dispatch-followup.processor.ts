import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { DISPATCH_FOLLOWUP_QUEUE } from '../queue/queue.module';
import { CorridasService } from './corridas.service';

// Gate Enterprise Central de Despacho — worker que de fato executa cada onda
// de expansão progressiva de raio (e o cancelamento automático ao expirar)
// de UMA corrida específica. Mesmo padrão de CorridasAgendadasProcessor
// (BullMQ coordenado via Redis — sobrevive a restart do backend e não
// duplica processamento entre réplicas), mas aqui cada corrida tem sua
// própria cadeia de jobs com `delay` (não um tick repetível global): o
// próprio job se reagenda (ou não) a cada execução, ver
// CorridasService.processarDispatchFollowUp.
@Processor(DISPATCH_FOLLOWUP_QUEUE)
export class DispatchFollowUpProcessor extends WorkerHost {
  private readonly logger = new Logger(DispatchFollowUpProcessor.name);

  constructor(private readonly corridasService: CorridasService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${DISPATCH_FOLLOWUP_QUEUE}`)
  async process(job: Job<{ corridaId: string }>): Promise<void> {
    if (job.name !== 'follow-up') return;
    try {
      await this.corridasService.processarDispatchFollowUp(job.data.corridaId);
    } catch (err) {
      this.logger.error(`Falha ao processar follow-up de despacho da corrida ${job.data.corridaId}: ${(err as Error).message}`);
    }
  }
}
