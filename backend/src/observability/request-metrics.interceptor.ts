import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { MetricsService } from './metrics.service';

// P9 (hardening): registra toda requisição HTTP (método/rota/status/duração)
// nas métricas Prometheus — aplicado globalmente (ver ObservabilityModule),
// sem precisar tocar em nenhum controller existente.
@Injectable()
export class RequestMetricsInterceptor implements NestInterceptor {
  constructor(private readonly metricsService: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const request = http.getRequest();
    const start = process.hrtime.bigint();
    // Rota com padrão (ex.: /payments/:id), não a URL crua — evita explosão de
    // séries temporais no Prometheus por cada UUID diferente na URL.
    const route = request.route?.path ?? request.url;
    const method = request.method;

    const registrar = (status: number) => {
      const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;
      this.metricsService.recordHttpRequest(method, route, status, durationSeconds);
    };

    return next.handle().pipe(
      tap({
        next: () => registrar(http.getResponse().statusCode),
        error: (err) => registrar(err?.status ?? 500),
      }),
    );
  }
}
