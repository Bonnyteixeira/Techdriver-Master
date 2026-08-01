import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { HealthController } from './health.controller';
import { HEALTH_REDIS_CLIENT } from './health.constants';
import { ROYALTIES_QUEUE, NOTIFICATION_CAMPAIGNS_QUEUE, CORRIDAS_AGENDADAS_QUEUE } from '../queue/queue.module';
import { sendAlert } from '../common/observability/alert-webhook';

jest.mock('../common/observability/alert-webhook', () => ({ sendAlert: jest.fn() }));

const mockDataSource = {
  query: jest.fn(),
};

// P7 (hardening): health check passou a cobrir Redis também — mockado como
// dependência injetada (não instanciado dentro do controller) exatamente pra
// isso ser testável sem um Redis real no ambiente de CI/dev.
const mockRedis = {
  ping: jest.fn(),
};

// Fase 2 (observabilidade de produção): mesma lógica para as 3 filas BullMQ —
// getJobCounts mockado, sem precisar de Redis/worker real no CI.
function mockQueue() {
  return { getJobCounts: jest.fn() };
}
const mockRoyaltiesQueue = mockQueue();
const mockNotificationQueue = mockQueue();
const mockCorridasAgendadasQueue = mockQueue();

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: HEALTH_REDIS_CLIENT, useValue: mockRedis },
        { provide: getQueueToken(ROYALTIES_QUEUE), useValue: mockRoyaltiesQueue },
        { provide: getQueueToken(NOTIFICATION_CAMPAIGNS_QUEUE), useValue: mockNotificationQueue },
        { provide: getQueueToken(CORRIDAS_AGENDADAS_QUEUE), useValue: mockCorridasAgendadasQueue },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    jest.clearAllMocks();
    mockRedis.ping.mockResolvedValue('PONG');
    const zeroCounts = { failed: 0, active: 0, waiting: 0 };
    mockRoyaltiesQueue.getJobCounts.mockResolvedValue(zeroCounts);
    mockNotificationQueue.getJobCounts.mockResolvedValue(zeroCounts);
    mockCorridasAgendadasQueue.getJobCounts.mockResolvedValue(zeroCounts);
  });

  it('retorna status "ok" quando banco, Redis e filas respondem normalmente', async () => {
    mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);

    const result = await controller.check();

    expect(mockDataSource.query).toHaveBeenCalledWith('SELECT 1');
    expect(result.status).toBe('ok');
    expect(result.services.api).toBe('ok');
    expect(result.services.database).toBe('ok');
    expect(result.services.redis).toBe('ok');
    expect(result.services.bullmq.status).toBe('ok');
    expect(typeof result.timestamp).toBe('string');
    expect(typeof result.uptime).toBe('number');
  });

  it('retorna status "degraded" quando a query ao banco falha', async () => {
    mockDataSource.query.mockRejectedValue(new Error('connection refused'));

    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.services.database).toBe('error');
    expect(result.services.redis).toBe('ok');
  });

  it('retorna status "degraded" quando o Redis não responde', async () => {
    mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
    mockRedis.ping.mockRejectedValue(new Error('ECONNREFUSED'));

    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.services.redis).toBe('error');
  });

  it('retorna status "degraded" quando alguma fila BullMQ tem jobs falhados', async () => {
    mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
    mockRoyaltiesQueue.getJobCounts.mockResolvedValue({ failed: 2, active: 0, waiting: 0 });

    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.services.bullmq.status).toBe('degraded');
    expect(result.services.bullmq.queues.royalties).toEqual({ failed: 2, active: 0, waiting: 0 });
  });

  describe('alertas por transição de status (pendência P1)', () => {
    it('dispara alerta critical só na transição ok→error, não em toda checagem repetida', async () => {
      mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
      await controller.check(); // baseline ok — sem alerta
      expect(sendAlert).not.toHaveBeenCalled();

      mockDataSource.query.mockRejectedValue(new Error('connection refused'));
      await controller.check(); // ok→error — 1 alerta
      await controller.check(); // error→error — nenhum alerta novo

      expect(sendAlert).toHaveBeenCalledTimes(1);
      expect(sendAlert).toHaveBeenCalledWith(expect.stringContaining('PostgreSQL'), 'critical');
    });

    it('dispara alerta info na recuperação (error→ok)', async () => {
      mockDataSource.query.mockRejectedValue(new Error('connection refused'));
      await controller.check(); // ok→error

      mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
      await controller.check(); // error→ok

      expect(sendAlert).toHaveBeenLastCalledWith(expect.stringContaining('PostgreSQL'), 'info');
    });
  });
});
