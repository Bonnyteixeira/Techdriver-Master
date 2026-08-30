import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MetricsService } from './metrics.service';
import { MetricsController } from './metrics.controller';
import { MetricsAccessGuard } from './metrics-access.guard';
import { RequestMetricsInterceptor } from './request-metrics.interceptor';

// P9 (hardening) — Global() pra qualquer módulo (payments, messaging/websocket
// gateways, schedulers) poder injetar MetricsService sem precisar importar
// este módulo explicitamente, mesmo padrão de AuditLogsModule/EmailModule.
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({ secret: cfg.get('JWT_SECRET') }),
      inject: [ConfigService],
    }),
  ],
  controllers: [MetricsController],
  providers: [
    MetricsService,
    MetricsAccessGuard,
    { provide: APP_INTERCEPTOR, useClass: RequestMetricsInterceptor },
  ],
  exports: [MetricsService],
})
export class ObservabilityModule {}
