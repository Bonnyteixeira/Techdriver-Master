import { INestApplicationContext, Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ServerOptions } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';

// P7 (hardening — certificação nacional): sem isso, eventos WebSocket
// (tracking, notificações em tempo real via EventsGateway/MessagingGateway)
// só chegavam a clientes conectados na MESMA instância do backend que os
// emitiu — com >1 réplica atrás de um load balancer (requisito de escala
// nacional), um evento emitido pela instância A nunca alcançava um cliente
// conectado na instância B. O adapter Redis usa pub/sub pra propagar todo
// evento entre todas as instâncias, tornando o realtime de fato
// horizontalmente escalável. Reaproveita as mesmas REDIS_HOST/PORT/PASSWORD
// já usadas por cache/filas (BullMQ) — nenhuma infraestrutura nova.
export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;

  constructor(app: INestApplicationContext) {
    super(app);
  }

  async connectToRedis(): Promise<void> {
    const host = process.env.REDIS_HOST || 'localhost';
    const port = Number(process.env.REDIS_PORT) || 6379;
    const password = process.env.REDIS_PASSWORD || undefined;

    // P7 (hardening — certificação nacional): achado real por teste de
    // failover — sem connectTimeout/retryStrategy limitados, uma queda de
    // Redis fazia estes clientes tentar reconectar repetidamente até o
    // timeout TCP padrão do SO (bem mais que 10s), e com múltiplos clientes
    // ioredis na mesma instância (este + as filas BullMQ) fazendo isso ao
    // mesmo tempo, requisições HTTP completamente alheias ao Redis (ex.: GET
    // /corridas) chegaram a levar ~40s. connectTimeout curto + backoff
    // limitado fazem cada tentativa falhar rápido e não competir por
    // recursos do processo.
    this.pubClient = new Redis({ host, port, password, connectTimeout: 3000, retryStrategy: (times) => Math.min(times * 500, 5000) });
    this.subClient = this.pubClient.duplicate();
    this.adapterConstructor = createAdapter(this.pubClient, this.subClient);
    this.logger.log(`Redis adapter conectado (${host}:${port}) — eventos WebSocket agora se propagam entre múltiplas instâncias do backend.`);
  }

  // Certificação de produção (Gestão Operacional — 3ª passada, achado real —
  // Seção 21 "Graceful Shutdown", provado ao vivo: `docker stop` no
  // container real terminou com exit code 137/SIGKILL, mesmo depois de
  // `app.enableShutdownHooks()` já estar ativo em main.ts). Causa raiz:
  // este adapter é instanciado com `new` direto em main.ts, FORA do
  // container de DI do Nest — os hooks onModuleDestroy() que
  // enableShutdownHooks() dispara em cascata só alcançam providers
  // gerenciados pelo Nest, nunca este objeto. Os 2 clientes ioredis
  // (pub+sub) ficavam presos com timers de retry ativos, segurando o
  // processo vivo além do prazo de graça do Docker. main.ts agora chama
  // este método explicitamente no handler de SIGTERM/SIGINT.
  async close(): Promise<void> {
    await Promise.allSettled([this.pubClient?.quit(), this.subClient?.quit()]);
  }

  createIOServer(port: number, options?: ServerOptions): any {
    const server = super.createIOServer(port, options);
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }
}
