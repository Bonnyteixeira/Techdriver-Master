import { executarComoRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { MetricsService } from '../observability/metrics.service';

// Gate Tarifas Dinâmicas — Achado 3/10. Sela o encadeamento SHA-256 da trilha
// de auditoria FORA do caminho de escrita (ver migr. 1700000145000): cada
// mutação grava a linha na sua própria transação (rastro transacional, Achado 2)
// com `chain_pos` NULL; este serviço atribui posição + hash logo depois.
//
// Escritor único garantido pelo `pg_try_advisory_xact_lock('audit_logs_sealer')`
// dentro de `audit_logs_seal_pending` — seguro para N réplicas do backend.
// Roda a cada TICK e é "cutucado" (`kick()`) após cada escrita de auditoria, de
// forma que a cauda não-selada fica em milissegundos na operação real.
const TICK_MS = 1000;
const BATCH = 2000;

@Injectable()
export class AuditLogsSealerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('AuditLogsSealer');
  private timer?: NodeJS.Timeout;
  private rodando = false;
  private pendingKick = false;

  constructor(
    @InjectRepository(AuditLog) private readonly repo: Repository<AuditLog>,
    private readonly metrics: MetricsService,
  ) {}

  onModuleInit(): void {
    void executarComoRede('worker:audit-logs-sealer', () => this.selar());
    // RLS Fase C: worker de rede (sela a trilha de todas as franquias) — bypass declarado.
    this.timer = setInterval(() => void executarComoRede('worker:audit-logs-sealer', () => this.selar()), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Chamado logo após uma escrita de auditoria — sela a cauda sem esperar o tick. */
  kick(): void {
    this.pendingKick = true;
    void executarComoRede('worker:audit-logs-sealer', () => this.selar());
  }

  private async selar(): Promise<void> {
    if (this.rodando) { this.pendingKick = true; return; }
    this.rodando = true;
    try {
      do {
        this.pendingKick = false;
        let total = 0;
        let n = 0;
        do {
          const [row] = await this.repo.query('SELECT audit_logs_seal_pending($1) AS n', [BATCH]);
          n = Number(row?.n ?? 0);
          total += n;
        } while (n === BATCH); // esvazia a fila se acumulou
        if (total > 0) this.logger.debug(`${total} linha(s) de auditoria seladas`);
        const [{ n: pend }] = await this.repo.query('SELECT audit_logs_unsealed_count() AS n');
        this.metrics.setAuditLogUnsealed(Number(pend ?? 0));
      } while (this.pendingKick);
    } catch (e: any) {
      this.logger.error(`falha ao selar trilha de auditoria: ${e?.message}`);
    } finally {
      this.rodando = false;
    }
  }
}
