import { Injectable } from '@nestjs/common';
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

// P9 (hardening) — auditoria encontrou zero observabilidade. Métricas no
// formato Prometheus (padrão de mercado, sem depender de nenhum serviço
// externo pago) cobrindo exatamente o que o hardening pediu: erros, APIs,
// pagamentos, banco (via contadores de query lenta/erro nos módulos
// financeiros), websocket.
@Injectable()
export class MetricsService {
  readonly registry = new Registry();

  readonly httpRequestsTotal = new Counter({
    name: 'techdriver_http_requests_total',
    help: 'Total de requisições HTTP, por método/rota/status',
    labelNames: ['method', 'route', 'status'] as const,
    registers: [this.registry],
  });

  readonly httpRequestDuration = new Histogram({
    name: 'techdriver_http_request_duration_seconds',
    help: 'Duração das requisições HTTP em segundos',
    labelNames: ['method', 'route', 'status'] as const,
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [this.registry],
  });

  readonly paymentOperationsTotal = new Counter({
    name: 'techdriver_payment_operations_total',
    help: 'Operações de pagamento processadas, por tipo/resultado',
    labelNames: ['operation', 'result'] as const,
    registers: [this.registry],
  });

  readonly websocketConnectionsTotal = new Counter({
    name: 'techdriver_websocket_connections_total',
    help: 'Conexões WebSocket estabelecidas, por gateway',
    labelNames: ['gateway'] as const,
    registers: [this.registry],
  });

  constructor() {
    // Métricas padrão de processo Node (heap, event loop lag, GC) — de graça, via prom-client.
    collectDefaultMetrics({ register: this.registry });
  }

  recordHttpRequest(method: string, route: string, status: number, durationSeconds: number): void {
    const labels = { method, route, status: String(status) };
    this.httpRequestsTotal.inc(labels);
    this.httpRequestDuration.observe(labels, durationSeconds);
  }

  recordPaymentOperation(operation: string, result: 'sucesso' | 'falha'): void {
    this.paymentOperationsTotal.inc({ operation, result });
  }

  recordWebsocketConnection(gateway: string): void {
    this.websocketConnectionsTotal.inc({ gateway });
  }

  async metricsText(): Promise<string> {
    return this.registry.metrics();
  }
}
