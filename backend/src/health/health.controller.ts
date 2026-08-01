import { Controller, Get, HttpCode, HttpStatus, Inject } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { HEALTH_REDIS_CLIENT } from './health.constants';
import { ROYALTIES_QUEUE, NOTIFICATION_CAMPAIGNS_QUEUE, CORRIDAS_AGENDADAS_QUEUE } from '../queue/queue.module';
import { sendAlert } from '../common/observability/alert-webhook';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  // Pendência P1 (certificação nacional): estado em memória só pra detectar
  // TRANSIÇÃO de status (ok→error / error→ok) — sem isso, cada poll externo
  // do /health (a cada poucos segundos, tipicamente) dispararia um alerta
  // novo pra cada checagem enquanto o problema persiste, inundando o canal.
  private ultimoStatus: Record<'database' | 'redis' | 'bullmq', 'ok' | 'error' | 'degraded'> = {
    database: 'ok',
    redis: 'ok',
    bullmq: 'ok',
  };

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject(HEALTH_REDIS_CLIENT)
    private readonly redis: Redis,
    @InjectQueue(ROYALTIES_QUEUE) private readonly royaltiesQueue: Queue,
    @InjectQueue(NOTIFICATION_CAMPAIGNS_QUEUE) private readonly notificationQueue: Queue,
    @InjectQueue(CORRIDAS_AGENDADAS_QUEUE) private readonly corridasAgendadasQueue: Queue,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Health check — verifica status da API, do banco e do Redis' })
  async check() {
    let dbStatus: 'ok' | 'error' = 'ok';
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      dbStatus = 'error';
    }

    // P7 (hardening — certificação nacional): health check só cobria DB —
    // Redis é dependência crítica de cache/BullMQ/WebSocket (ver
    // redis-io.adapter.ts) e uma queda dele não derrubava o status "ok".
    // Cliente efêmero com timeout curto — não reaproveita conexão persistente
    // nenhuma, só pra não travar o health check se o Redis estiver fora.
    const redisStatus = await this.pingRedis();

    // Fase 2 (observabilidade de produção): Redis "ok" só prova que a conexão
    // está de pé — não prova que os workers estão de fato consumindo os jobs
    // agendados (royalties mensais, campanhas de notificação, corridas
    // agendadas). `failed`/jobs presos em `active` sem progresso é exatamente
    // o cenário "job travado" que passava despercebido antes desta checagem.
    const bullmqStatus = await this.checkBullMq();

    const status = dbStatus === 'ok' && redisStatus === 'ok' && bullmqStatus.status === 'ok' ? 'ok' : 'degraded';

    this.alertarSeMudou('database', dbStatus, 'PostgreSQL');
    this.alertarSeMudou('redis', redisStatus, 'Redis');
    this.alertarSeMudou('bullmq', bullmqStatus.status, 'Filas BullMQ (job falho ou fila inacessível)');

    return {
      status,
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
      services: {
        api: 'ok',
        database: dbStatus,
        redis: redisStatus,
        bullmq: bullmqStatus,
      },
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
    };
  }

  private async checkBullMq() {
    const queues = {
      royalties: this.royaltiesQueue,
      notificationCampaigns: this.notificationQueue,
      corridasAgendadas: this.corridasAgendadasQueue,
    };
    const counts: Record<string, { failed: number; active: number; waiting: number } | 'error'> = {};
    let anyFailed = false;
    for (const [nome, queue] of Object.entries(queues)) {
      try {
        const jobCounts = await Promise.race([
          queue.getJobCounts('failed', 'active', 'waiting'),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
        ]);
        counts[nome] = { failed: jobCounts.failed ?? 0, active: jobCounts.active ?? 0, waiting: jobCounts.waiting ?? 0 };
        if ((jobCounts.failed ?? 0) > 0) anyFailed = true;
      } catch {
        counts[nome] = 'error';
        anyFailed = true;
      }
    }
    return { status: (anyFailed ? 'degraded' : 'ok') as 'ok' | 'degraded', queues: counts };
  }

  private alertarSeMudou(servico: 'database' | 'redis' | 'bullmq', novoStatus: 'ok' | 'error' | 'degraded', descricao: string): void {
    const anterior = this.ultimoStatus[servico];
    if (anterior === novoStatus) return;
    this.ultimoStatus[servico] = novoStatus;
    if (novoStatus !== 'ok') {
      void sendAlert(`${descricao} está indisponível/degradado.`, 'critical');
    } else if (anterior !== 'ok') {
      void sendAlert(`${descricao} voltou ao normal.`, 'info');
    }
  }

  private async pingRedis(): Promise<'ok' | 'error'> {
    try {
      const pong = await Promise.race([
        this.redis.ping(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
      ]);
      return pong === 'PONG' ? 'ok' : 'error';
    } catch {
      return 'error';
    }
  }
}
