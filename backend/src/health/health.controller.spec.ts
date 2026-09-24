import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { HealthController } from './health.controller';
import { HEALTH_REDIS_CLIENT } from './health.constants';
import { ROYALTIES_QUEUE, NOTIFICATION_CAMPAIGNS_QUEUE, CORRIDAS_AGENDADAS_QUEUE, DISPATCH_FOLLOWUP_QUEUE } from '../queue/queue.module';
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
  return { getJobCounts: jest.fn(), getFailed: jest.fn() };
}
const mockRoyaltiesQueue = mockQueue();
const mockNotificationQueue = mockQueue();
const mockCorridasAgendadasQueue = mockQueue();
const mockDispatchFollowUpQueue = mockQueue();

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
        { provide: getQueueToken(DISPATCH_FOLLOWUP_QUEUE), useValue: mockDispatchFollowUpQueue },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
    jest.clearAllMocks();
    mockRedis.ping.mockResolvedValue('PONG');
    const zeroCounts = { failed: 0, active: 0, waiting: 0 };
    mockRoyaltiesQueue.getJobCounts.mockResolvedValue(zeroCounts);
    mockNotificationQueue.getJobCounts.mockResolvedValue(zeroCounts);
    mockCorridasAgendadasQueue.getJobCounts.mockResolvedValue(zeroCounts);
    mockDispatchFollowUpQueue.getJobCounts.mockResolvedValue(zeroCounts);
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

  it('retorna status "degraded" quando alguma fila BullMQ tem job falhado RECENTE', async () => {
    mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
    mockRoyaltiesQueue.getJobCounts.mockResolvedValue({ failed: 2, active: 0, waiting: 0 });
    const recente = Date.now() - 60_000;
    mockRoyaltiesQueue.getFailed.mockResolvedValue([{ finishedOn: recente }]);

    const result = await controller.check();

    expect(result.status).toBe('degraded');
    expect(result.services.bullmq.status).toBe('degraded');
    expect(result.services.bullmq.queues.royalties).toEqual({
      failed: 2, active: 0, waiting: 0, lastFailedAt: new Date(recente).toISOString(),
    });
    expect(mockRoyaltiesQueue.getFailed).toHaveBeenCalledWith(0, 0);
  });

  // Achado real 2026-09-24: 1.100 falhas de um incidente já resolvido
  // deixavam o health degradado para sempre, mascarando falhas novas.
  it('falhas ANTIGAS (fora da janela de 1h) não degradam o health, mas seguem expostas', async () => {
    mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
    mockCorridasAgendadasQueue.getJobCounts.mockResolvedValue({ failed: 625, active: 0, waiting: 0 });
    const antiga = Date.now() - 26 * 3600_000;
    mockCorridasAgendadasQueue.getFailed.mockResolvedValue([{ finishedOn: antiga }]);

    const result = await controller.check();

    expect(result.services.bullmq.status).toBe('ok');
    expect(result.status).toBe('ok');
    expect(result.services.bullmq.queues.corridasAgendadas).toMatchObject({ failed: 625, lastFailedAt: new Date(antiga).toISOString() });
  });

  it('HEALTH_BULLMQ_FAILED_WINDOW_MS amplia a janela', async () => {
    process.env.HEALTH_BULLMQ_FAILED_WINDOW_MS = String(48 * 3600_000);
    try {
      mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
      mockCorridasAgendadasQueue.getJobCounts.mockResolvedValue({ failed: 1, active: 0, waiting: 0 });
      mockCorridasAgendadasQueue.getFailed.mockResolvedValue([{ finishedOn: Date.now() - 26 * 3600_000 }]);
      expect((await controller.check()).services.bullmq.status).toBe('degraded');
    } finally {
      delete process.env.HEALTH_BULLMQ_FAILED_WINDOW_MS;
    }
  });

  it('falha sem horário conhecido conta como recente (fail-safe)', async () => {
    mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
    mockNotificationQueue.getJobCounts.mockResolvedValue({ failed: 1, active: 0, waiting: 0 });
    mockNotificationQueue.getFailed.mockResolvedValue([]);
    expect((await controller.check()).services.bullmq.status).toBe('degraded');
  });

  // Certificação de produção (Gestão Operacional — 4ª passada, achado real
  // confirmado ao vivo — Redis derrubado de verdade no docker-compose):
  // pingRedis() e as 3 filas BullMQ eram checadas em SÉRIE — medido: 8.02s
  // com Redis fora, perigosamente perto do timeout:10s do healthcheck do
  // Docker. Este teste trava que as 4 checagens rodam em PARALELO — se
  // alguém reintroduzir um for...of sequencial, o tempo total volta a somar
  // em vez de ficar limitado ao atraso do mais lento.
  describe('paralelismo das checagens (achado real — 8s→~pior individual)', () => {
    // Asserção determinística: mede quantas checagens ficam EM VOO ao mesmo
    // tempo, não o tempo de relógio. A versão antiga cronometrava a execução
    // (teto de 160ms para 4 atrasos de 80ms) e falhava sob disputa de CPU —
    // medido nesta base: 165ms numa rodada com outra suíte rodando em paralelo.
    // Em paralelo as 5 (Redis + 4 filas) começam antes de qualquer uma
    // terminar (pico = 5); um for...of sequencial reintroduzido derrubaria o
    // pico para 2 (filas em série) ou 1 (tudo em série).
    it('checa Redis e as 4 filas BullMQ em paralelo, não em série', async () => {
      mockDataSource.query.mockResolvedValue([{ '?column?': 1 }]);
      let emVoo = 0;
      let pico = 0;
      const rastreado = <T,>(valor: T) => () => {
        emVoo++;
        pico = Math.max(pico, emVoo);
        return new Promise<T>((resolve) => setImmediate(() => { emVoo--; resolve(valor); }));
      };
      mockRedis.ping.mockImplementation(rastreado('PONG'));
      mockRoyaltiesQueue.getJobCounts.mockImplementation(rastreado({ failed: 0, active: 0, waiting: 0 }));
      mockNotificationQueue.getJobCounts.mockImplementation(rastreado({ failed: 0, active: 0, waiting: 0 }));
      mockCorridasAgendadasQueue.getJobCounts.mockImplementation(rastreado({ failed: 0, active: 0, waiting: 0 }));
      mockDispatchFollowUpQueue.getJobCounts.mockImplementation(rastreado({ failed: 0, active: 0, waiting: 0 }));

      const result = await controller.check();

      expect(pico).toBe(5);
      expect(emVoo).toBe(0);
      expect(result.services.redis).toBe('ok');
    });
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
