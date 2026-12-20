import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { executarComoRede, executarComoTenant } from '../common/rls/rls-context';
import { ProgressaoService } from './progressao.service';

const TICK_MS = 5 * 60_000;
const VARREDURA_COMPLETA_MS = 24 * 3600_000;
const CHAVE_INCREMENTAL = 'incremental';
const CHAVE_COMPLETA = 'varredura_completa';

// Motor da progressão em segundo plano (mesmo padrão dos outros workers:
// setInterval + trava no banco). A cada 5 min reavalia só quem teve atividade
// desde a última passada (corrida aceita/finalizada/cancelada/recusada,
// avaliação recebida, cadastro aprovado, veículo alterado) — promoção quase
// imediata, sem varrer a base inteira. Uma vez por dia faz a varredura
// completa (vencimento da garantia de nível, virada de ciclo).
// `pg_try_advisory_lock` numa conexão dedicada: com N réplicas, só uma roda.
@Injectable()
export class ProgressaoWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('ProgressaoWorker');
  private timer?: NodeJS.Timeout;
  private rodando = false;

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly progressao: ProgressaoService,
  ) {}

  onModuleInit(): void {
    if (process.env.PROGRESSAO_WORKER === 'off' || process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void executarComoRede('worker:progressao-motorista', () => this.processar()), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async processar(): Promise<{ incremental: number; completa: boolean } | null> {
    if (this.rodando) return null;
    this.rodando = true;
    const qr = this.ds.createQueryRunner();
    let travou = false;
    try {
      await qr.connect();
      const [{ ok }] = await qr.query(`SELECT pg_try_advisory_lock(hashtext('progressao_motorista')) AS ok`);
      travou = !!ok;
      if (!travou) return null;

      const agora = new Date();
      const estado: Array<{ chave: string; valor: Date }> = await this.ds.query(`SELECT chave, valor FROM progressao_estado`);
      const ultimo = (k: string) => estado.find((e) => e.chave === k)?.valor ?? null;
      const ultimaCompleta = ultimo(CHAVE_COMPLETA);
      const completa = !ultimaCompleta || agora.getTime() - new Date(ultimaCompleta).getTime() >= VARREDURA_COMPLETA_MS;

      let incremental = 0;
      if (completa) {
        const tenants: Array<{ id: string }> = await this.ds.query(
          `SELECT DISTINCT tenant_id::text AS id FROM motoristas WHERE status = 'ATIVO' AND deleted_at IS NULL`,
        );
        for (const t of tenants) {
          try {
            const r = await executarComoTenant(t.id, 'worker:progressao-completa', () => this.progressao.avaliarTenant(t.id));
            if (r.eventos) this.logger.log(`tenant ${t.id}: ${r.avaliados} motoristas, ${r.eventos} evento(s)`);
          } catch (e: any) {
            this.logger.error(`varredura completa do tenant ${t.id} falhou: ${e?.message}`, e?.stack);
          }
        }
        await this.gravar(CHAVE_COMPLETA, agora);
      } else {
        const desde = ultimo(CHAVE_INCREMENTAL) ?? new Date(agora.getTime() - TICK_MS);
        const ativos = await this.comAtividade(new Date(desde));
        const porTenant = new Map<string, string[]>();
        for (const a of ativos) porTenant.set(a.tenant_id, [...(porTenant.get(a.tenant_id) ?? []), a.motorista_id]);
        for (const [tenantId, ids] of porTenant) {
          try {
            const r = await executarComoTenant(tenantId, 'worker:progressao-incremental', () => this.progressao.avaliarTenant(tenantId, ids));
            incremental += r.avaliados;
          } catch (e: any) {
            this.logger.error(`avaliação incremental do tenant ${tenantId} falhou: ${e?.message}`, e?.stack);
          }
        }
      }
      await this.gravar(CHAVE_INCREMENTAL, agora);
      return { incremental, completa };
    } catch (e: any) {
      this.logger.error(`falha no motor da progressão: ${e?.message}`, e?.stack);
      return null;
    } finally {
      if (travou) await qr.query(`SELECT pg_advisory_unlock(hashtext('progressao_motorista'))`).catch(() => undefined);
      await qr.release().catch(() => undefined);
      this.rodando = false;
    }
  }

  private async gravar(chave: string, valor: Date) {
    await this.ds.query(
      `INSERT INTO progressao_estado (chave, valor) VALUES ($1, $2) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`,
      [chave, valor],
    );
  }

  /** Motoristas (ATIVOS) com qualquer atividade que mexa nas métricas desde `desde`. */
  private async comAtividade(desde: Date): Promise<Array<{ tenant_id: string; motorista_id: string }>> {
    return this.ds.query(
      `WITH ids AS (
         SELECT c.motorista_id AS mid FROM corridas c WHERE c.updated_at >= $1 AND c.motorista_id IS NOT NULL
         UNION
         SELECT jsonb_array_elements_text(COALESCE(c.motoristas_recusaram, '[]'::jsonb))::uuid FROM corridas c WHERE c.updated_at >= $1
         UNION
         SELECT jsonb_array_elements_text(COALESCE(c.motoristas_expiraram, '[]'::jsonb))::uuid FROM corridas c WHERE c.updated_at >= $1
         UNION
         SELECT (e.metadata->>'motoristaAnterior')::uuid FROM ride_events e WHERE e.created_at >= $1 AND e.event = 'RIDE_REDISPATCHED' AND e.metadata ? 'motoristaAnterior'
         UNION
         SELECT m.id FROM ratings r JOIN motoristas m ON m.user_id::text = r.to_user_id::text WHERE r.created_at >= $1 AND r.target = 'DRIVER'
         UNION
         SELECT m.id FROM motoristas m WHERE m.updated_at >= $1
         UNION
         SELECT v.motorista_id FROM veiculos v WHERE v.updated_at >= $1 AND v.motorista_id IS NOT NULL
       )
       SELECT m.tenant_id::text AS tenant_id, m.id::text AS motorista_id
         FROM ids JOIN motoristas m ON m.id = ids.mid
        WHERE m.status = 'ATIVO' AND m.deleted_at IS NULL`,
      [desde],
    );
  }
}
