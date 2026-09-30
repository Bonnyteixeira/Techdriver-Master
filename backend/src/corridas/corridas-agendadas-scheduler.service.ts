import { ContextoDeRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { CORRIDAS_AGENDADAS_QUEUE } from '../queue/queue.module';

// P10 (hardening) — antes agendado via `setInterval` dentro do próprio
// processo (verificação a cada minuto) — a flag `rodando` só evitava
// sobreposição DENTRO de uma instância; com mais de uma réplica do backend,
// cada uma tinha seu próprio timer e sua própria checagem, então uma corrida
// agendada podia ser disparada 2x, 3x... (uma vez por réplica). Agora o
// "tick" em si é um job repetível no BullMQ (a cada 1 minuto, coordenado via
// Redis) — só uma réplica processa cada ocorrência. Mesmo padrão de
// NotificationCampaignsSchedulerService/RoyaltiesSchedulerService.
@Injectable()
export class CorridasAgendadasSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(CorridasAgendadasSchedulerService.name);
  static readonly JOB_ID = 'corridas-agendadas-tick';
  static readonly EVERY_MS = 60 * 1000;

  constructor(
    private readonly svc: CorridasAgendadasService,
    @InjectQueue(CORRIDAS_AGENDADAS_QUEUE) private readonly queue: Queue,
  ) {}

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:corridas-agendadas-scheduler.service')
  async onModuleInit(): Promise<void> {
    await this.queue.add(
      'check-due',
      {},
      { jobId: CorridasAgendadasSchedulerService.JOB_ID, repeat: { every: CorridasAgendadasSchedulerService.EVERY_MS } },
    );
    this.logger.log('Job repetível de corridas agendadas registrado no BullMQ (a cada 1 minuto — coordenado via Redis, seguro para múltiplas réplicas).');
  }

  // Chamado pelo CorridasAgendadasProcessor a cada ocorrência do job.
  async checkAndRun(): Promise<void> {
    const vencidos = await this.svc.findVencidos();
    for (const agendada of vencidos) {
      try {
        await this.svc.dispatch(agendada);
        this.logger.log(`Corrida agendada ${agendada.id} disparada`);
      } catch (err) {
        this.logger.error(`Erro ao disparar agendamento ${agendada.id}: ${(err as Error).message}`);
      }
    }
  }
}
