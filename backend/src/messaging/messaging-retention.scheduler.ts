import { ContextoDeRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { DataSource, Repository } from 'typeorm';
import { ConfiguracaoCentralComunicacao } from './entities/configuracao-central-comunicacao.entity';
import { MESSAGING_RETENTION_QUEUE } from '../queue/queue.module';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import { StorageProviderName } from '../storage/storage-provider.interface';

export interface RetentionReport {
  tenantId: string;
  tempoArmazenamentoDias: number;
  anexosArquivados: number;
}

// Gate 8 (2026-09) — achado ALTO: `tempoArmazenamentoDias` (10 anos por
// padrão, configurável por tenant na tela Configurações) sempre existiu como
// COLUNA, mas nenhum scheduler/cron/job jamais o lia — o campo era decorativo,
// exatamente como os outros 9 achados corrigidos no gate anterior. Decisão de
// produto explícita (não a interpretação literal "apagar mensagens após N
// dias", que contradiria a promessa de "auditoria completa" da tela
// Histórico e teria implicação de retenção regulatória/LGPD que exige
// decisão jurídica própria): ARQUIVAR o anexo (limpar `file_url`/`file_name`,
// que hoje carregam o anexo inteiro em base64) mantendo a LINHA da mensagem —
// remetente, texto, timestamp, tudo auditável para sempre. Resolve o
// crescimento de armazenamento (motivação real deste gate) sem apagar
// histórico. Mesmo padrão BullMQ+cron dos demais schedulers do projeto
// (RoyaltiesSchedulerService) — coordenado via Redis, seguro para múltiplas
// réplicas do backend.
@Injectable()
export class MessagingRetentionSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(MessagingRetentionSchedulerService.name);
  static readonly JOB_ID = 'messaging-retention-daily';
  static readonly CRON_DIARIO_3H = '0 3 * * *';

  constructor(
    @InjectRepository(ConfiguracaoCentralComunicacao)
    private readonly configRepo: Repository<ConfiguracaoCentralComunicacao>,
    private readonly dataSource: DataSource,
    @InjectQueue(MESSAGING_RETENTION_QUEUE) private readonly queue: Queue,
    private readonly auditLogs: AuditLogsService,
    private readonly storage: StorageService,
  ) {}

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:messaging-retention.scheduler')
  async onModuleInit(): Promise<void> {
    await this.queue.add(
      'run-daily',
      {},
      { jobId: MessagingRetentionSchedulerService.JOB_ID, repeat: { pattern: MessagingRetentionSchedulerService.CRON_DIARIO_3H } },
    );
    this.logger.log('Job repetível de retenção de anexos da Central de Comunicação registrado no BullMQ (diário, 03:00).');
  }

  async runRetention(): Promise<RetentionReport[]> {
    const configs = await this.configRepo.find();
    const reports: RetentionReport[] = [];

    for (const cfg of configs) {
      try {
        const cutoff = new Date(Date.now() - cfg.tempoArmazenamentoDias * 86400000);
        // Mensagem não guarda tenant próprio (ver dashboard()/porFranquia) —
        // escopo pelo tenant do REMETENTE, mesmo padrão já usado no resto do
        // service. Conversas DIRECT nunca têm conversations.tenant_id (é
        // sempre null), então esse é o único escopo confiável aqui.
        const candidatos: { id: string; storage_provider: StorageProviderName | null; storage_key: string | null }[] = await this.dataSource.query(
          `SELECT m.id, m.storage_provider, m.storage_key
           FROM messages m JOIN users u ON u.id = m.sender_id
           WHERE u.tenant_id = $1 AND m.file_url IS NOT NULL AND m.deleted_at IS NULL AND m.created_at < $2`,
          [cfg.tenantId, cutoff],
        );
        const anexosArquivados = candidatos.length;
        reports.push({ tenantId: cfg.tenantId, tempoArmazenamentoDias: cfg.tempoArmazenamentoDias, anexosArquivados });

        if (anexosArquivados > 0) {
          // Apaga de verdade o objeto externo (provider "s3") antes de zerar
          // a coluna — provider "local"/null (linhas de antes desta feature
          // ou já em local) é um no-op, mas segue o mesmo caminho único.
          for (const c of candidatos) {
            await this.storage.delete(c.storage_provider, c.storage_key);
          }
          await this.dataSource.query(
            `UPDATE messages SET file_url = NULL, file_name = NULL, storage_provider = NULL, storage_key = NULL WHERE id = ANY($1)`,
            [candidatos.map((c) => c.id)],
          );
          // Ação do sistema (scheduler), não de um usuário — sem userId,
          // mesmo padrão de ROYALTY_LANCAMENTO em RoyaltiesSchedulerService.
          void this.auditLogs.log({
            tenantId: cfg.tenantId, action: 'RETENCAO_ANEXOS_EXECUTADA', resource: 'messages',
            metadata: { tempoArmazenamentoDias: cfg.tempoArmazenamentoDias, anexosArquivados, cutoff: cutoff.toISOString() },
          });
          this.logger.log(`Retenção tenant=${cfg.tenantId}: ${anexosArquivados} anexo(s) arquivado(s) (mais antigos que ${cfg.tempoArmazenamentoDias} dias).`);
        }
      } catch (err) {
        this.logger.error(`Erro ao aplicar retenção para tenant=${cfg.tenantId}: ${(err as Error).message}`);
      }
    }

    return reports;
  }
}
