import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Controller, Get, HttpCode, HttpException, HttpStatus, Inject } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { HEALTH_REDIS_CLIENT } from './health.constants';
import { ROYALTIES_QUEUE, NOTIFICATION_CAMPAIGNS_QUEUE, CORRIDAS_AGENDADAS_QUEUE, DISPATCH_FOLLOWUP_QUEUE } from '../queue/queue.module';
import { sendAlert } from '../common/observability/alert-webhook';

@ApiTags('Health')
@Controller('health')
@ContextoRlsDaRota('rede', 'liveness e readiness: SELECT 1')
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
    @InjectQueue(DISPATCH_FOLLOWUP_QUEUE) private readonly dispatchFollowUpQueue: Queue,
  ) {}

  // GATE 6 (F-12) — probes separados para Kubernetes.
  // /health/live  = o processo está vivo e o event loop responde. NÃO toca
  //                 dependências — se o banco cair, o pod NÃO deve ser morto
  //                 e reiniciado (isso piora o incidente), só sair do balanceador.
  // /health/ready = pode receber tráfego? Depende do banco (crítico). Redis
  //                 fora = "degraded" mas AINDA ready (rotas sem Redis servem).
  // /health       = diagnóstico rico (mantido) para dashboards / alertas.
  @Get('live')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Liveness probe (K8s) — só confirma que o processo responde' })
  live() {
    return { status: 'ok', uptime: Math.floor(process.uptime()) };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe (K8s) — 200 se pode servir tráfego, 503 se não' })
  async ready() {
    let db: 'ok' | 'error' = 'ok';
    try {
      await Promise.race([
        this.dataSource.query('SELECT 1'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
      ]);
    } catch {
      db = 'error';
    }
    const redis = await this.pingRedis();
    const ready = db === 'ok'; // banco é a única dependência dura da prontidão
    const body = { status: ready ? (redis === 'ok' ? 'ready' : 'degraded') : 'not_ready', database: db, redis };
    if (!ready) throw new HttpException(body, HttpStatus.SERVICE_UNAVAILABLE);
    return body;
  }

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
    //
    // Certificação de produção (Gestão Operacional — 4ª passada, achado real
    // confirmado ao vivo — Redis derrubado de verdade no docker-compose):
    // pingRedis() e checkBullMq() (que por sua vez checava as 3 filas em
    // série, cada uma com timeout de 2s) rodavam em SEQUÊNCIA — com Redis
    // fora, o /health real levou 8s pra responder (medido: 8.02s), perigosamente
    // perto do `timeout: 10s` do healthcheck do Docker (docker-compose.yml).
    // Sob qualquer jitter adicional, isso faria o Docker marcar o container
    // como unhealthy só pelo tempo do PRÓPRIO health check, mesmo com a API
    // servindo tráfego normalmente em modo degradado. Promise.all roda tudo
    // em paralelo — o pior caso agora é ~2s (o maior timeout individual), não
    // a soma de todos.
    const [redisStatus, bullmqStatus] = await Promise.all([
      this.pingRedis(),
      this.checkBullMq(),
    ]);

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
      // Gate Enterprise Central de Despacho — fila de acompanhamento por
      // corrida (expansão de raio / cancelamento automático) passa a ser
      // monitorada como as outras 3 filas já eram.
      dispatchFollowUp: this.dispatchFollowUpQueue,
    };
    // Certificação de produção (Gestão Operacional — 4ª passada, achado
    // real): as 3 filas eram checadas em SÉRIE (for...of com await) — com
    // Redis fora, cada uma esgotava seu próprio timeout de 2s antes da
    // próxima começar, somando até 6s só nesta função (+ mais 2s de
    // pingRedis fora dela). Promise.all roda as 3 em paralelo — pior caso
    // ~2s pra função inteira, não 6s.
    //
    // Achado real (2026-09-24): "failed > 0 → degraded" deixava o health
    // degradado PARA SEMPRE depois de qualquer incidente — 1.100 jobs
    // `check-due` falhados num incidente de 23/09 (PgBouncer "server login
    // has been failing", já resolvido) mantinham tudo `degraded`, o que
    // mascarava falhas novas. Agora só conta falha RECENTE (a última dentro
    // de HEALTH_BULLMQ_FAILED_WINDOW_MS, padrão 1h). O total acumulado
    // continua exposto, com o horário da última falha, para investigação.
    const janelaMs = Number(process.env.HEALTH_BULLMQ_FAILED_WINDOW_MS) || 60 * 60 * 1000;
    const comTimeout = <T>(p: Promise<T>) => Promise.race([
      p,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
    ]);
    const entradas = await Promise.all(
      Object.entries(queues).map(async ([nome, queue]) => {
        try {
          const jobCounts = await comTimeout(queue.getJobCounts('failed', 'active', 'waiting'));
          const base = { failed: jobCounts.failed ?? 0, active: jobCounts.active ?? 0, waiting: jobCounts.waiting ?? 0 };
          if (base.failed === 0) return [nome, base] as const;
          // getFailed devolve do mais novo para o mais antigo (score = finishedOn).
          const [ultimo] = await comTimeout(queue.getFailed(0, 0));
          const ts = ultimo?.finishedOn ?? ultimo?.timestamp;
          return [nome, { ...base, lastFailedAt: ts ? new Date(ts).toISOString() : null }] as const;
        } catch {
          return [nome, 'error'] as const;
        }
      }),
    );
    const counts: Record<string, { failed: number; active: number; waiting: number; lastFailedAt?: string | null } | 'error'> =
      Object.fromEntries(entradas);
    const agora = Date.now();
    const falhaRecente = Object.values(counts).some((v) =>
      v === 'error' ||
      (v.failed > 0 && (v.lastFailedAt == null || agora - Date.parse(v.lastFailedAt) < janelaMs)),
    );
    return { status: (falhaRecente ? 'degraded' : 'ok') as 'ok' | 'degraded', queues: counts };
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
