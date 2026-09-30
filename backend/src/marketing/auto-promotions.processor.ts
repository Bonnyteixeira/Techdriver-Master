import { ContextoDeRede } from '../common/rls/rls-context';
import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { MARKETING_AUTO_PROMOTIONS_QUEUE } from '../queue/queue.module';
import { MarketingService } from './marketing.service';

// Worker que de fato consome o job repetível agendado por
// AutoPromotionsSchedulerService.onModuleInit() — o BullMQ só entrega o job a
// UM worker por ocorrência, mesmo com várias réplicas do backend rodando.
@Processor(MARKETING_AUTO_PROMOTIONS_QUEUE)
export class AutoPromotionsProcessor extends WorkerHost {
  private readonly logger = new Logger(AutoPromotionsProcessor.name);

  constructor(private readonly marketingService: MarketingService) {
    super();
  }

  // RLS Fase C: job de rede — varre/consolida várias franquias (bypass declarado).
  @ContextoDeRede(`job:${MARKETING_AUTO_PROMOTIONS_QUEUE}`)
  async process(job: Job): Promise<void> {
    if (job.name !== 'run-daily') return;
    this.logger.log(`Processando scan diário de Promoções Automáticas (jobId=${job.id})`);
    const resultado = await this.marketingService.avaliarAutoPromocoesDiario();
    this.logger.log(`Scan concluído: ${resultado.promocoesAvaliadas} automação(ões) ativa(s) avaliada(s), ${resultado.disparos} disparo(s) novo(s).`);
  }
}
