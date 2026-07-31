import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HEALTH_REDIS_CLIENT } from './health.constants';
import Redis from 'ioredis';

@Module({
  controllers: [HealthController],
  providers: [
    // Cliente dedicado ao health check (não compartilhado com cache/filas) —
    // maxRetriesPerRequest baixo pra um Redis fora do ar não deixar UMA
    // requisição de health check pendurada esperando retry.
    //
    // P7 (hardening — certificação nacional): achado real por teste de
    // failover — `retryStrategy: () => null` fazia o cliente desistir de vez
    // após a PRIMEIRA falha de conexão (não é por request, é a conexão
    // inteira). Resultado: um blip transitório de Redis deixava o health
    // check reportando "degraded" pra sempre, mesmo com o Redis saudável de
    // novo minutos depois — só um restart do processo destravava. Com
    // backoff limitado em vez de `null`, o cliente continua tentando
    // reconectar sozinho em segundo plano (não bloqueia nenhuma requisição —
    // maxRetriesPerRequest:1 já garante isso) e o health check volta a
    // reportar "ok" assim que o Redis volta, sem precisar reiniciar nada.
    {
      provide: HEALTH_REDIS_CLIENT,
      useFactory: () =>
        new Redis({
          host: process.env.REDIS_HOST || 'localhost',
          port: Number(process.env.REDIS_PORT) || 6379,
          password: process.env.REDIS_PASSWORD || undefined,
          maxRetriesPerRequest: 1,
          retryStrategy: (times) => Math.min(times * 500, 5000),
        }),
    },
  ],
})
export class HealthModule {}
