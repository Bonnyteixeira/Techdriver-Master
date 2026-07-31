import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { HealthController } from './health.controller';
import { HEALTH_REDIS_CLIENT } from './health.constants';

const mockDataSource = {
  query: jest.fn(),
};

// P7 (hardening): health check passou a cobrir Redis também — mockado como
// dependência injetada (não instanciado dentro do controller) exatamente pra
// isso ser testável sem um Redis real no ambiente de CI/dev.
const mockRedis = {
  ping: jest.fn(),
};

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: HEALTH_REDIS_CLIENT, useValue: mockRedis },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    jest.clearAllMocks();
    mockRedis.ping.mockResolvedValue('PONG');
  });

  it('retorna status "ok" quando banco e Redis respondem normalmente', async () => {
    mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);

    const result = await controller.check();

    expect(mockDataSource.query).toHaveBeenCalledWith('SELECT 1');
    expect(result.status).toBe('ok');
    expect(result.services).toEqual({ api: 'ok', database: 'ok', redis: 'ok' });
    expect(typeof result.timestamp).toBe('string');
    expect(typeof result.uptime).toBe('number');
  });

  it('retorna status "degraded" quando a query ao banco falha', async () => {
    mockDataSource.query.mockRejectedValue(new Error('connection refused'));

    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.services).toEqual({ api: 'ok', database: 'error', redis: 'ok' });
  });

  it('retorna status "degraded" quando o Redis não responde', async () => {
    mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
    mockRedis.ping.mockRejectedValue(new Error('ECONNREFUSED'));

    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.services).toEqual({ api: 'ok', database: 'ok', redis: 'error' });
  });
});
