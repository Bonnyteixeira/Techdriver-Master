import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HEALTH_REDIS_CLIENT } from './health.constants';
import Redis from 'ioredis';

@Module({
  controllers: [HealthController],
  providers: [
    // Cliente dedicado ao health check (não compartilhado com cache/filas) —
    // maxRetriesPerRequest baixo pra um Redis fora do ar não deixar o health
    // check pendurado tentando reconectar indefinidamente.
    {
      provide: HEALTH_REDIS_CLIENT,
      useFactory: () =>
        new Redis({
          host: process.env.REDIS_HOST || 'localhost',
          port: Number(process.env.REDIS_PORT) || 6379,
          password: process.env.REDIS_PASSWORD || undefined,
          maxRetriesPerRequest: 1,
          retryStrategy: () => null,
        }),
    },
  ],
})
export class HealthModule {}
