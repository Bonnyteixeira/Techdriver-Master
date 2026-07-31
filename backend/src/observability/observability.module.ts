import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { MetricsService } from './metrics.service';
import { MetricsController } from './metrics.controller';
import { RequestMetricsInterceptor } from './request-metrics.interceptor';

// P9 (hardening) — Global() pra qualquer módulo (payments, messaging/websocket
// gateways, schedulers) poder injetar MetricsService sem precisar importar
// este módulo explicitamente, mesmo padrão de AuditLogsModule/EmailModule.
@Global()
@Module({
  controllers: [MetricsController],
  providers: [
    MetricsService,
    { provide: APP_INTERCEPTOR, useClass: RequestMetricsInterceptor },
  ],
  exports: [MetricsService],
})
export class ObservabilityModule {}
