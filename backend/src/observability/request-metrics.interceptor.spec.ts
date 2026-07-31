import { of, throwError } from 'rxjs';
import { RequestMetricsInterceptor } from './request-metrics.interceptor';

const mockMetricsService = { recordHttpRequest: jest.fn() };

function makeContext(route: string | undefined, method = 'GET', statusCode = 200) {
  const response = { statusCode };
  const request = { method, url: '/algum-recurso/123', route: route ? { path: route } : undefined };
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
  } as any;
}

describe('RequestMetricsInterceptor (P9 — observabilidade)', () => {
  let interceptor: RequestMetricsInterceptor;

  beforeEach(() => {
    interceptor = new RequestMetricsInterceptor(mockMetricsService as any);
    jest.clearAllMocks();
  });

  it('registra a requisição com o padrão de rota (não a URL crua com IDs)', (done) => {
    const context = makeContext('/payments/:id', 'GET', 200);
    const next = { handle: () => of({ ok: true }) };

    interceptor.intercept(context, next).subscribe(() => {
      expect(mockMetricsService.recordHttpRequest).toHaveBeenCalledWith('GET', '/payments/:id', 200, expect.any(Number));
      done();
    });
  });

  it('registra o status de erro quando a requisição falha', (done) => {
    const context = makeContext('/payments/:id', 'POST', 200);
    const erro: any = new Error('falhou'); erro.status = 400;
    const next = { handle: () => throwError(() => erro) };

    interceptor.intercept(context, next).subscribe({
      error: () => {
        expect(mockMetricsService.recordHttpRequest).toHaveBeenCalledWith('POST', '/payments/:id', 400, expect.any(Number));
        done();
      },
    });
  });

  it('ignora contextos que não são HTTP (ex.: WebSocket)', () => {
    const context = { getType: () => 'ws' } as any;
    const next = { handle: jest.fn(() => of(null)) };
    interceptor.intercept(context, next);
    expect(next.handle).toHaveBeenCalled();
    expect(mockMetricsService.recordHttpRequest).not.toHaveBeenCalled();
  });
});
