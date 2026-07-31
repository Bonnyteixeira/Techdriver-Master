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

  constructor(app: INestApplicationContext) {
    super(app);
  }

  async connectToRedis(): Promise<void> {
    const host = process.env.REDIS_HOST || 'localhost';
    const port = Number(process.env.REDIS_PORT) || 6379;
    const password = process.env.REDIS_PASSWORD || undefined;

    const pubClient = new Redis({ host, port, password });
    const subClient = pubClient.duplicate();
    this.adapterConstructor = createAdapter(pubClient, subClient);
    this.logger.log(`Redis adapter conectado (${host}:${port}) — eventos WebSocket agora se propagam entre múltiplas instâncias do backend.`);
  }

  createIOServer(port: number, options?: ServerOptions): any {
    const server = super.createIOServer(port, options);
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }
}
