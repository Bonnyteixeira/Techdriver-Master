import { ContextoDeRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { JuridicoConfiguracao } from './entities/juridico-configuracao.entity';
import { JURIDICO_RETENTION_QUEUE } from '../queue/queue.module';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

export interface JuridicoRetentionReport {
  tenantId: string;
  retencaoArquivosDias: number;
  contratosArquivados: number;
  documentosArquivados: number;
}

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// "Retenção de Arquivos" na tela Configurações sempre existiu como campo
// (protótipo local em localStorage, nunca lido de volta por nada), sem
// nenhum job aplicando o expurgo. Mesmo padrão de
// MessagingRetentionSchedulerService: ARQUIVA o arquivo (zera
// arquivo_base64/arquivo_nome/file_url) mantendo a LINHA inteira — nunca
// apaga o registro, preservando a trilha jurídica/de auditoria pra sempre.
// Arquivos aqui são base64 direto na coluna (sem storage externo — sem
// StorageService), então o expurgo é só um UPDATE.
@Injectable()
export class JuridicoRetentionSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(JuridicoRetentionSchedulerService.name);
  static readonly JOB_ID = 'juridico-retention-daily';
  static readonly CRON_DIARIO_4H = '0 4 * * *';

  constructor(
    private readonly dataSource: DataSource,
    @InjectQueue(JURIDICO_RETENTION_QUEUE) private readonly queue: Queue,
    private readonly auditLogs: AuditLogsService,
  ) {}

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:juridico-retention.scheduler')
  async onModuleInit(): Promise<void> {
    await this.queue.add(
      'run-daily',
      {},
      { jobId: JuridicoRetentionSchedulerService.JOB_ID, repeat: { pattern: JuridicoRetentionSchedulerService.CRON_DIARIO_4H } },
    );
    this.logger.log('Job repetível de retenção de arquivos Jurídico & Contratos registrado no BullMQ (diário, 04:00).');
  }

  async runRetention(): Promise<JuridicoRetentionReport[]> {
    const configs: JuridicoConfiguracao[] = await this.dataSource.query(
      `SELECT tenant_id AS "tenantId", retencao_arquivos_dias AS "retencaoArquivosDias" FROM juridico_configuracoes`,
    );
    const reports: JuridicoRetentionReport[] = [];

    for (const cfg of configs) {
      try {
        const cutoff = new Date(Date.now() - cfg.retencaoArquivosDias * 86400000);

        const contratos: { id: string }[] = await this.dataSource.query(
          `SELECT id FROM contracts WHERE tenant_id = $1 AND arquivo_base64 IS NOT NULL AND created_at < $2`,
          [cfg.tenantId, cutoff],
        );
        if (contratos.length > 0) {
          await this.dataSource.query(
            `UPDATE contracts SET arquivo_base64 = NULL, arquivo_nome = NULL, file_url = NULL WHERE id = ANY($1)`,
            [contratos.map((c) => c.id)],
          );
        }

        const documentos: { id: string }[] = await this.dataSource.query(
          `SELECT id FROM juridico_documentos WHERE tenant_id = $1 AND arquivo_base64 IS NOT NULL AND created_at < $2`,
          [cfg.tenantId, cutoff],
        );
        if (documentos.length > 0) {
          await this.dataSource.query(
            `UPDATE juridico_documentos SET arquivo_base64 = NULL, arquivo_nome = NULL WHERE id = ANY($1)`,
            [documentos.map((d) => d.id)],
          );
        }

        reports.push({
          tenantId: cfg.tenantId, retencaoArquivosDias: cfg.retencaoArquivosDias,
          contratosArquivados: contratos.length, documentosArquivados: documentos.length,
        });

        if (contratos.length + documentos.length > 0) {
          void this.auditLogs.log({
            tenantId: cfg.tenantId, action: 'JURIDICO_RETENCAO_EXECUTADA', resource: 'juridico_documentos',
            metadata: { retencaoArquivosDias: cfg.retencaoArquivosDias, contratosArquivados: contratos.length, documentosArquivados: documentos.length, cutoff: cutoff.toISOString() },
          });
          this.logger.log(`Retenção tenant=${cfg.tenantId}: ${contratos.length} contrato(s) + ${documentos.length} documento(s) arquivado(s) (mais antigos que ${cfg.retencaoArquivosDias} dias).`);
        }
      } catch (err) {
        this.logger.error(`Erro ao aplicar retenção Jurídico para tenant=${cfg.tenantId}: ${(err as Error).message}`);
      }
    }

    return reports;
  }
}
