import { MetricsService } from './metrics.service';

// P9 (hardening): auditoria encontrou zero observabilidade (sem Sentry/
// Prometheus/Datadog) — estes testes travam o contrato mínimo das métricas
// exigidas (erros/APIs/pagamentos/websocket).

describe('MetricsService (P9 — observabilidade)', () => {
  let service: MetricsService;

  beforeEach(() => {
    service = new MetricsService();
  });

  it('expõe as métricas no formato texto do Prometheus', async () => {
    const text = await service.metricsText();
    expect(text).toContain('techdriver_http_requests_total');
    expect(text).toContain('techdriver_payment_operations_total');
    expect(text).toContain('techdriver_websocket_connections_total');
  });

  it('recordHttpRequest incrementa o contador com os labels certos', async () => {
    service.recordHttpRequest('GET', '/payments/:id', 200, 0.05);
    const text = await service.metricsText();
    expect(text).toMatch(/techdriver_http_requests_total\{method="GET",route="\/payments\/:id",status="200"\} 1/);
  });

  it('recordPaymentOperation distingue sucesso de falha', async () => {
    service.recordPaymentOperation('create', 'sucesso');
    service.recordPaymentOperation('create', 'falha');
    const text = await service.metricsText();
    expect(text).toMatch(/techdriver_payment_operations_total\{operation="create",result="sucesso"\} 1/);
    expect(text).toMatch(/techdriver_payment_operations_total\{operation="create",result="falha"\} 1/);
  });

  it('recordWebsocketConnection incrementa por gateway', async () => {
    service.recordWebsocketConnection('chat');
    service.recordWebsocketConnection('chat');
    service.recordWebsocketConnection('events');
    const text = await service.metricsText();
    expect(text).toMatch(/techdriver_websocket_connections_total\{gateway="chat"\} 2/);
    expect(text).toMatch(/techdriver_websocket_connections_total\{gateway="events"\} 1/);
  });
});
