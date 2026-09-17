import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { DataSource } from 'typeorm';
import { JuridicoRetentionSchedulerService } from './juridico-retention.scheduler';
import { JURIDICO_RETENTION_QUEUE } from '../queue/queue.module';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// "Retenção de Arquivos" na tela Configurações sempre existiu como campo,
// nunca aplicado. Mesmo espírito de MessagingRetentionSchedulerService:
// arquiva o arquivo (zera as colunas de anexo), nunca apaga o registro.

const mockDataSource = { query: jest.fn() };
const mockQueue = { add: jest.fn() };
const mockAuditLogs = { log: jest.fn() };

describe('JuridicoRetentionSchedulerService', () => {
  let service: JuridicoRetentionSchedulerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JuridicoRetentionSchedulerService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: getQueueToken(JURIDICO_RETENTION_QUEUE), useValue: mockQueue },
        { provide: AuditLogsService, useValue: mockAuditLogs },
      ],
    }).compile();

    service = module.get(JuridicoRetentionSchedulerService);
    jest.resetAllMocks();
  });

  describe('onModuleInit', () => {
    it('registra o job repetível diário no BullMQ de forma idempotente', async () => {
      await service.onModuleInit();
      expect(mockQueue.add).toHaveBeenCalledWith(
        'run-daily', {},
        { jobId: JuridicoRetentionSchedulerService.JOB_ID, repeat: { pattern: JuridicoRetentionSchedulerService.CRON_DIARIO_4H } },
      );
    });
  });

  describe('runRetention', () => {
    it('sem nenhum tenant configurado, não roda nada além do SELECT inicial', async () => {
      mockDataSource.query.mockResolvedValueOnce([]);
      const reports = await service.runRetention();
      expect(reports).toEqual([]);
      expect(mockDataSource.query).toHaveBeenCalledTimes(1);
    });

    it('arquiva contratos e documentos jurídicos mais antigos que a retenção configurada, sem apagar a linha', async () => {
      mockDataSource.query
        .mockResolvedValueOnce([{ tenantId: 'tenant-A', retencaoArquivosDias: 30 }]) // configs
        .mockResolvedValueOnce([{ id: 'contrato-1' }]) // SELECT contratos candidatos
        .mockResolvedValueOnce([]) // UPDATE contratos
        .mockResolvedValueOnce([{ id: 'doc-1' }, { id: 'doc-2' }]) // SELECT documentos candidatos
        .mockResolvedValueOnce([]); // UPDATE documentos

      const reports = await service.runRetention();

      const updateContratosSql = mockDataSource.query.mock.calls[2][0];
      expect(updateContratosSql).toContain('UPDATE contracts SET arquivo_base64 = NULL, arquivo_nome = NULL, file_url = NULL');
      expect(mockDataSource.query.mock.calls[2][1]).toEqual([['contrato-1']]);
      expect(updateContratosSql).not.toMatch(/DELETE/i);

      const updateDocsSql = mockDataSource.query.mock.calls[4][0];
      expect(updateDocsSql).toContain('UPDATE juridico_documentos SET arquivo_base64 = NULL, arquivo_nome = NULL');
      expect(mockDataSource.query.mock.calls[4][1]).toEqual([['doc-1', 'doc-2']]);
      expect(updateDocsSql).not.toMatch(/DELETE/i);

      expect(reports).toEqual([{ tenantId: 'tenant-A', retencaoArquivosDias: 30, contratosArquivados: 1, documentosArquivados: 2 }]);
    });

    it('sem candidatos em nenhuma das duas tabelas, não roda UPDATE nem audita', async () => {
      mockDataSource.query
        .mockResolvedValueOnce([{ tenantId: 'tenant-A', retencaoArquivosDias: 30 }])
        .mockResolvedValueOnce([]) // contratos
        .mockResolvedValueOnce([]); // documentos

      await service.runRetention();

      expect(mockDataSource.query).toHaveBeenCalledTimes(3); // configs + 2 SELECTs, nenhum UPDATE
      expect(mockAuditLogs.log).not.toHaveBeenCalled();
    });

    it('audita JURIDICO_RETENCAO_EXECUTADA (ação do sistema, sem userId) só quando algo foi arquivado', async () => {
      mockDataSource.query
        .mockResolvedValueOnce([{ tenantId: 'tenant-A', retencaoArquivosDias: 30 }])
        .mockResolvedValueOnce([{ id: 'contrato-1' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      await service.runRetention();

      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-A', action: 'JURIDICO_RETENCAO_EXECUTADA', resource: 'juridico_documentos',
        metadata: expect.objectContaining({ retencaoArquivosDias: 30, contratosArquivados: 1, documentosArquivados: 0 }),
      }));
      expect(mockAuditLogs.log.mock.calls[0][0]).not.toHaveProperty('userId');
    });

    it('erro isolado num tenant não impede o processamento dos demais', async () => {
      mockDataSource.query
        .mockResolvedValueOnce([{ tenantId: 'tenant-erro', retencaoArquivosDias: 30 }, { tenantId: 'tenant-ok', retencaoArquivosDias: 30 }])
        .mockRejectedValueOnce(new Error('timeout')) // SELECT contratos do tenant-erro falha
        .mockResolvedValueOnce([]) // SELECT contratos tenant-ok
        .mockResolvedValueOnce([]); // SELECT documentos tenant-ok

      const reports = await service.runRetention();

      expect(reports).toEqual([{ tenantId: 'tenant-ok', retencaoArquivosDias: 30, contratosArquivados: 0, documentosArquivados: 0 }]);
    });
  });
});
