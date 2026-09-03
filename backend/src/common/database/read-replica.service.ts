import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Pool } from 'pg';

// Gate 12.1 (FASE 6) — separação leitura/escrita SÓ para Analytics.
//
// Não usa o `replication` do TypeORM (que rotearia TODO repo.find para o slave,
// incluindo os read-after-write de auth → 401/400 espúrios sob replica lag).
// Aqui há um POOL DEDICADO à réplica (DB_REPLICA_HOST). Só as leituras de
// dashboard de Analytics chamam `.query()`. Auth e o resto continuam no primary.
//
// Resiliência (FASE 12): se a réplica cair, `.query()` FAZ FALLBACK para o
// primary automaticamente — o dashboard fica lento, nunca fora do ar.
@Injectable()
export class ReadReplicaService implements OnModuleDestroy {
  private readonly logger = new Logger('ReadReplica');
  readonly enabled: boolean;
  private pool: Pool | null = null;
  private replicaHealthy = true;
  private lastFallbackLog = 0;

  constructor(@InjectDataSource() private readonly primary: DataSource) {
    this.enabled = !!process.env.DB_REPLICA_HOST;
    if (!this.enabled) return;
    this.pool = new Pool({
      host: process.env.DB_REPLICA_HOST,
      port: Number(process.env.DB_REPLICA_PORT || process.env.DB_PORT || 5432),
      user: process.env.DB_REPLICA_USERNAME || process.env.APP_DB_USERNAME || process.env.DB_USERNAME || 'techdriver',
      password: process.env.DB_REPLICA_PASSWORD || process.env.APP_DB_PASSWORD || process.env.DB_PASSWORD,
      database: process.env.DB_NAME || 'techdriver_db',
      max: Number(process.env.DB_REPLICA_POOL_MAX || 20),
      connectionTimeoutMillis: 3000,
      statement_timeout: Number(process.env.DB_STATEMENT_TIMEOUT_MS || 30000),
      query_timeout: Number(process.env.DB_QUERY_TIMEOUT_MS || 30000),
    });
    this.pool.on('error', (err) => {
      if (this.replicaHealthy) this.logger.warn(`Pool da réplica com erro — fallback para o primary. Causa: ${err.message}`);
      this.replicaHealthy = false;
    });
    this.logger.log(`Réplica de leitura ativa (${process.env.DB_REPLICA_HOST}:${process.env.DB_REPLICA_PORT || 5432}) — leituras de Analytics roteadas para o standby.`);
  }

  async onModuleDestroy(): Promise<void> {
    try { await this.pool?.end(); } catch { /* já caiu */ }
  }

  /** Executa `sql` na réplica; se ela falhar/estiver fora, cai no primary. */
  async query<T = any>(sql: string, params?: any[]): Promise<T> {
    if (this.enabled && this.pool && this.replicaHealthy) {
      try {
        const res = await this.pool.query(sql, params);
        return res.rows as T;
      } catch (e) {
        this.replicaHealthy = false;
        const now = Date.now();
        if (now - this.lastFallbackLog > 30000) {
          this.logger.warn(`Leitura na réplica falhou (${(e as Error).message}) — servindo do primary.`);
          this.lastFallbackLog = now;
        }
        // deixa a réplica ser reprovada por um tempo e tenta reconectar depois
        setTimeout(() => { this.replicaHealthy = true; }, 15000).unref();
      }
    }
    return (await this.primary.query(sql, params)) as T;
  }

  /** Lag de replicação em segundos (null = sem réplica / erro). Observabilidade. */
  async replicaLagSeconds(): Promise<number | null> {
    if (!this.enabled || !this.pool) return null;
    try {
      const res = await this.pool.query(
        `SELECT CASE WHEN pg_is_in_recovery()
                  THEN EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp()))
                  ELSE 0 END AS lag`,
      );
      const lag = res.rows[0]?.lag;
      return lag == null ? null : Number(lag);
    } catch {
      return null;
    }
  }

  get replicaUp(): boolean {
    return this.enabled && this.replicaHealthy;
  }
}
