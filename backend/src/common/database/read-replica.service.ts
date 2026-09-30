import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Pool } from 'pg';
import { contextoRls, registrarQuerySemContexto, rlsLigado, sqlDoContexto } from '../rls/rls-context';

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
  // Guarda de defasagem: se a réplica está muito atrás, ela responde OK mas com
  // dado velho — pra Analytics isso quebra a reconciliação (endpoint ≠ fonte).
  // Acima de `maxLagS` a leitura vai pro primary até a réplica reconvergir.
  private readonly maxLagS = Number(process.env.DB_REPLICA_MAX_LAG_S || 10);
  private lagStale = false;
  private lagCheckedUntil = 0;
  private lagRefreshing = false;
  private lastLagLog = 0;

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

  /**
   * Guarda de defasagem — NÃO bloqueia o request. Usa o flag `lagStale`
   * cacheado (no máx. 4s velho) e dispara a re-checagem em background. Assim
   * uma réplica lenta/pausada nunca adiciona latência ao caminho quente: no
   * pior caso este request usa um estado de lag levemente velho, e se a query
   * na réplica falhar o catch de `query()` já cai no primary.
   */
  private replicaFreshEnough(): boolean {
    const now = Date.now();
    if (now >= this.lagCheckedUntil && !this.lagRefreshing) {
      this.lagCheckedUntil = now + 4000;
      this.lagRefreshing = true;
      void this.refreshLagState().finally(() => { this.lagRefreshing = false; });
    }
    return !this.lagStale;
  }

  private async refreshLagState(): Promise<void> {
    // corrida contra um timeout curto — pool.query numa réplica `docker pause`
    // pendura até o statement_timeout (30s); aqui isso não pode segurar nada.
    const lag = await Promise.race([
      this.replicaLagSeconds(),
      new Promise<number | null>((r) => setTimeout(() => r(null), 1500).unref()),
    ]);
    // null = não deu pra medir agora (réplica fora/lenta) → não força primary
    // pela defasagem; o caminho de saúde/erro de `query()` cuida disso.
    if (lag == null) { this.lagStale = false; return; }
    this.lagStale = lag > this.maxLagS;
    if (this.lagStale && Date.now() - this.lastLagLog > 30000) {
      this.logger.warn(`Réplica ${lag.toFixed(1)}s atrás (limite ${this.maxLagS}s) — Analytics servido do primary até reconvergir.`);
      this.lastLagLog = Date.now();
    }
  }

  /** true se a defasagem da réplica está forçando as leituras pro primary. */
  get lagForcingPrimary(): boolean {
    return this.lagStale;
  }

  // RLS: este pool não passa pelo QueryRunner do TypeORM, então o contexto
  // declarado (rls-context.ts) é aplicado aqui, numa transação somente leitura
  // com SET LOCAL na mesma conexão. Sem contexto, consulta direta (e conta no
  // contador de "sem contexto", igual ao patch do QueryRunner).
  private async consultarNaReplica(sql: string, params?: any[]) {
    const ctx = contextoRls();
    const set = ctx ? sqlDoContexto(ctx) : null;
    if (!set) registrarQuerySemContexto(ctx, sql);
    if (!set || !rlsLigado()) return this.pool!.query(sql, params);
    const cliente = await this.pool!.connect();
    try {
      await cliente.query(`BEGIN READ ONLY; ${set}`);
      const res = await cliente.query(sql, params);
      await cliente.query('COMMIT');
      return res;
    } catch (e) {
      await cliente.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      cliente.release();
    }
  }

  /** Executa `sql` na réplica; se ela falhar/estiver fora/atrasada, cai no primary. */
  async query<T = any>(sql: string, params?: any[]): Promise<T> {
    if (this.enabled && this.pool && this.replicaHealthy && this.replicaFreshEnough()) {
      try {
        const res = await this.consultarNaReplica(sql, params);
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

  /**
   * Lag de replicação em segundos (null = sem réplica / erro). Observabilidade.
   *
   * `now() - pg_last_xact_replay_timestamp()` SOZINHO não é lag: num standby
   * ocioso ele cresce sem limite (mede "tempo desde a última transação", não
   * atraso). Só há lag real quando o WAL recebido ainda não foi aplicado
   * (`receive_lsn <> replay_lsn`); aí o tempo desde o último replay estima o
   * atraso. Com tudo aplicado, lag = 0 por mais parado que o sistema esteja.
   */
  async replicaLagSeconds(): Promise<number | null> {
    if (!this.enabled || !this.pool) return null;
    try {
      const res = await this.pool.query(
        `SELECT CASE
                  WHEN NOT pg_is_in_recovery() THEN 0
                  WHEN pg_last_wal_receive_lsn() IS NOT DISTINCT FROM pg_last_wal_replay_lsn() THEN 0
                  ELSE GREATEST(0, EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp())))
                END AS lag`,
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
