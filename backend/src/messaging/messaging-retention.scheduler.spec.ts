import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { DataSource } from 'typeorm';
import { MessagingRetentionSchedulerService } from './messaging-retention.scheduler';
import { ConfiguracaoCentralComunicacao } from './entities/configuracao-central-comunicacao.entity';
import { MESSAGING_RETENTION_QUEUE } from '../queue/queue.module';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';

// Gate 8 (2026-09) — achado ALTO: tempoArmazenamentoDias sempre existiu como
// coluna configurável, mas nenhum job jamais o aplicava. Estes testes travam
// o comportamento novo: arquivamento real (nunca apagar a mensagem em si),
// incluindo apagar de verdade o objeto externo quando o anexo estava em "s3".

const mockConfigRepo = { find: jest.fn() };
const mockDataSource = { query: jest.fn() };
const mockQueue = { add: jest.fn() };
const mockAuditLogs = { log: jest.fn() };
const mockStorage = { delete: jest.fn().mockResolvedValue(undefined) };

describe('MessagingRetentionSchedulerService', () => {
  let service: MessagingRetentionSchedulerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagingRetentionSchedulerService,
        { provide: getRepositoryToken(ConfiguracaoCentralComunicacao), useValue: mockConfigRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: getQueueToken(MESSAGING_RETENTION_QUEUE), useValue: mockQueue },
        { provide: AuditLogsService, useValue: mockAuditLogs },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    service = module.get(MessagingRetentionSchedulerService);
    jest.clearAllMocks();
    mockStorage.delete.mockResolvedValue(undefined);
  });

  describe('onModuleInit', () => {
    it('registra o job repetível diário no BullMQ de forma idempotente (mesmo jobId)', async () => {
      await service.onModuleInit();
      expect(mockQueue.add).toHaveBeenCalledWith(
        'run-daily', {},
        { jobId: MessagingRetentionSchedulerService.JOB_ID, repeat: { pattern: MessagingRetentionSchedulerService.CRON_DIARIO_3H } },
      );
    });
  });

  describe('runRetention', () => {
    it('sem nenhuma configuração de tenant, não roda UPDATE nenhum', async () => {
      mockConfigRepo.find.mockResolvedValue([]);
      const reports = await service.runRetention();
      expect(reports).toEqual([]);
      expect(mockDataSource.query).not.toHaveBeenCalled();
    });

    it('arquiva anexos mais antigos que tempoArmazenamentoDias do tenant: SELECT escopado ao remetente, depois UPDATE só dos ids candidatos', async () => {
      mockConfigRepo.find.mockResolvedValue([{ tenantId: 'tenant-A', tempoArmazenamentoDias: 30 }]);
      mockDataSource.query.mockResolvedValueOnce([
        { id: 'msg-1', storage_provider: 'local', storage_key: null },
        { id: 'msg-2', storage_provider: 'local', storage_key: null },
      ]);

      const reports = await service.runRetention();

      expect(mockDataSource.query).toHaveBeenNthCalledWith(1,
        expect.stringContaining('SELECT m.id, m.storage_provider, m.storage_key'),
        ['tenant-A', expect.any(Date)],
      );
      const updateSql = mockDataSource.query.mock.calls[1][0];
      const updateParams = mockDataSource.query.mock.calls[1][1];
      expect(updateSql).toContain('SET file_url = NULL, file_name = NULL, storage_provider = NULL, storage_key = NULL');
      expect(updateParams).toEqual([['msg-1', 'msg-2']]);
      // Nunca toca content/deleted_at — arquiva o anexo, não apaga a mensagem.
      expect(updateSql).not.toMatch(/deleted_at\s*=/);
      expect(updateSql).not.toMatch(/\bcontent\s*=/);
      expect(reports).toEqual([{ tenantId: 'tenant-A', tempoArmazenamentoDias: 30, anexosArquivados: 2 }]);
    });

    it('quando não há candidatos, não roda UPDATE nem chama o StorageService', async () => {
      mockConfigRepo.find.mockResolvedValue([{ tenantId: 'tenant-A', tempoArmazenamentoDias: 30 }]);
      mockDataSource.query.mockResolvedValueOnce([]);

      await service.runRetention();

      expect(mockDataSource.query).toHaveBeenCalledTimes(1); // só o SELECT
      expect(mockStorage.delete).not.toHaveBeenCalled();
    });

    it('apaga de verdade o objeto externo (provider "s3") antes de zerar a coluna', async () => {
      mockConfigRepo.find.mockResolvedValue([{ tenantId: 'tenant-A', tempoArmazenamentoDias: 30 }]);
      mockDataSource.query.mockResolvedValueOnce([
        { id: 'msg-1', storage_provider: 's3', storage_key: 'central-comunicacao/x.jpg' },
        { id: 'msg-2', storage_provider: 'local', storage_key: null },
      ]);

      await service.runRetention();

      expect(mockStorage.delete).toHaveBeenCalledWith('s3', 'central-comunicacao/x.jpg');
      expect(mockStorage.delete).toHaveBeenCalledWith('local', null);
      expect(mockStorage.delete).toHaveBeenCalledTimes(2);
    });

    it('audita RETENCAO_ANEXOS_EXECUTADA (ação do sistema, sem userId) só quando algo foi arquivado', async () => {
      mockConfigRepo.find.mockResolvedValue([
        { tenantId: 'tenant-A', tempoArmazenamentoDias: 30 },
        { tenantId: 'tenant-B', tempoArmazenamentoDias: 365 },
      ]);
      mockDataSource.query
        .mockResolvedValueOnce([{ id: 'msg-1', storage_provider: 'local', storage_key: null }])
        .mockResolvedValueOnce([]) // UPDATE do tenant-A
        .mockResolvedValueOnce([]); // SELECT do tenant-B (sem candidatos)

      await service.runRetention();

      expect(mockAuditLogs.log).toHaveBeenCalledTimes(1);
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-A', action: 'RETENCAO_ANEXOS_EXECUTADA', resource: 'messages',
        metadata: expect.objectContaining({ tempoArmazenamentoDias: 30, anexosArquivados: 1 }),
      }));
      expect(mockAuditLogs.log.mock.calls[0][0]).not.toHaveProperty('userId');
    });

    it('cutoff = agora - tempoArmazenamentoDias (dias configurados pelo tenant)', async () => {
      mockConfigRepo.find.mockResolvedValue([{ tenantId: 'tenant-A', tempoArmazenamentoDias: 10 }]);
      mockDataSource.query.mockResolvedValueOnce([]);
      const antes = Date.now();

      await service.runRetention();

      const cutoffUsado: Date = mockDataSource.query.mock.calls[0][1][1];
      const diffDias = (antes - cutoffUsado.getTime()) / 86400000;
      expect(diffDias).toBeGreaterThan(9.99);
      expect(diffDias).toBeLessThan(10.01);
    });

    it('erro isolado num tenant (ex.: falha no SELECT) não impede o processamento dos demais', async () => {
      mockConfigRepo.find.mockResolvedValue([
        { tenantId: 'tenant-com-erro', tempoArmazenamentoDias: 30 },
        { tenantId: 'tenant-ok', tempoArmazenamentoDias: 30 },
      ]);
      mockDataSource.query
        .mockRejectedValueOnce(new Error('timeout'))
        .mockResolvedValueOnce([{ id: 'msg-1', storage_provider: 'local', storage_key: null }])
        .mockResolvedValueOnce([]);

      const reports = await service.runRetention();

      expect(reports).toEqual([{ tenantId: 'tenant-ok', tempoArmazenamentoDias: 30, anexosArquivados: 1 }]);
    });
  });
});
