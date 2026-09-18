import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ControladoriaSnapshot, REDE_TENANT_SENTINEL } from './entities/controladoria-snapshot.entity';
import { ControladoriaPeriodo, StatusPeriodoControladoria } from './entities/controladoria-periodo.entity';
import { ControladoriaAggregationService, DreResultado, RegimeContabil } from './controladoria-aggregation.service';

// Gate 12.1 — a DRE que o dashboard de Analytics consome NUNCA mais é calculada
// dentro de um request. Ela vive materializada em controladoria_snapshot:
//
//   mês FECHADO  → cópia estável do snapshot_dre de controladoria_periodos
//   mês CORRENTE → recomputada por materializarCorrente() a cada 5 min (job)
//
// getDre() lê a tabela. Se estiver fria (deploy novo, tenant recém-criado),
// materializa aquela célula UMA vez e devolve — o custo do cálculo pesado só
// acontece nesse cold-start, nunca no caminho quente sob concorrência.
@Injectable()
export class ControladoriaSnapshotService {
  private readonly logger = new Logger('ControladoriaSnapshot');

  constructor(
    @InjectRepository(ControladoriaSnapshot)
    private readonly repo: Repository<ControladoriaSnapshot>,
    @InjectRepository(ControladoriaPeriodo)
    private readonly periodoRepo: Repository<ControladoriaPeriodo>,
    private readonly agg: ControladoriaAggregationService,
  ) {}

  private get db() {
    return this.repo.manager;
  }

  private async upsert(dre: DreResultado, ano: number, mes: number, fechado: boolean): Promise<void> {
    await this.repo.upsert(
      {
        escopo: dre.escopo,
        tenantId: dre.escopo === 'REDE' ? REDE_TENANT_SENTINEL : dre.tenantId!,
        ano, mes,
        regime: dre.regime ?? 'competencia',
        fechado,
        dre,
        receitaBruta: String(dre.receitaBruta ?? 0),
        receitaLiquida: String(dre.receitaLiquida ?? 0),
        resultadoOperacional: String(dre.resultadoOperacional ?? 0),
        updatedAt: new Date(),
      },
      ['escopo', 'tenantId', 'ano', 'mes', 'regime'],
    );
  }

  /** Lê a DRE materializada. Cold-start: materializa a célula 1× e devolve. */
  async getDre(
    escopo: 'TENANT' | 'REDE',
    tenantId: string | null,
    ano: number,
    mes: number,
    regime: RegimeContabil = 'competencia',
  ): Promise<DreResultado> {
    const tid = escopo === 'REDE' ? REDE_TENANT_SENTINEL : tenantId!;
    const row = await this.repo.findOne({ where: { escopo, tenantId: tid, ano, mes, regime } });
    if (row) return row.dre;

    // frio: calcula agora (1×), grava, devolve
    const dre = escopo === 'REDE'
      ? await this.agg.dreMatriz(ano, mes, regime)
      : await this.agg.dreTenant(tenantId!, ano, mes, regime);
    await this.upsert(dre, ano, mes, false).catch((e) => this.logger.warn(`upsert cold-start falhou: ${e?.message}`));
    return dre;
  }

  /**
   * Recomputa o mês corrente para TODOS os escopos (rede + cada tenant com
   * lançamento/movimento no mês). Alvo do job de 5 min.
   */
  async materializarCorrente(regime: RegimeContabil = 'competencia'): Promise<{ escopos: number; ms: number }> {
    const t0 = Date.now();
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth() + 1;

    // tenants que tiveram QUALQUER movimento relevante este mês
    const inicio = `${ano}-${String(mes).padStart(2, '0')}-01`;
    const tenants: { id: string }[] = await this.db.query(
      `SELECT DISTINCT t.id FROM tenants t WHERE t.deleted_at IS NULL AND (
         EXISTS (SELECT 1 FROM wallet_transactions wt WHERE wt.tenant_id = t.id AND wt.created_at >= $1)
         OR EXISTS (SELECT 1 FROM controladoria_lancamentos cl WHERE cl.tenant_id = t.id AND COALESCE(cl.competencia, cl.data) >= $1::date)
         OR EXISTS (SELECT 1 FROM franchisee_royalties fr WHERE fr.tenant_id = t.id AND fr.active = true)
       )`,
      [inicio],
    );

    let escopos = 0;
    const redeDre = await this.agg.dreMatriz(ano, mes, regime);
    await this.upsert(redeDre, ano, mes, false); escopos++;

    for (const { id } of tenants) {
      try {
        const dre = await this.agg.dreTenant(id, ano, mes, regime);
        await this.upsert(dre, ano, mes, false); escopos++;
      } catch (e: any) {
        this.logger.warn(`dreTenant(${id}) falhou no refresh: ${e?.message}`);
      }
    }
    return { escopos, ms: Date.now() - t0 };
  }

  /**
   * Espelha os meses FECHADOS de controladoria_periodos para controladoria_snapshot
   * (cópia estável, marcada fechado=true). Idempotente. Alvo do mesmo job.
   */
  async status(): Promise<{ celulas: number; correntes: number; fechados: number; maisRecente: Date | null }> {
    const [r] = await this.db.query(
      `SELECT COUNT(*)::int celulas,
              COUNT(*) FILTER (WHERE NOT fechado)::int correntes,
              COUNT(*) FILTER (WHERE fechado)::int fechados,
              MAX(updated_at) mx
       FROM controladoria_snapshot`);
    return { celulas: Number(r?.celulas ?? 0), correntes: Number(r?.correntes ?? 0), fechados: Number(r?.fechados ?? 0), maisRecente: r?.mx ?? null };
  }

  async sincronizarFechados(): Promise<number> {
    const fechados = await this.periodoRepo.find({
      where: { status: StatusPeriodoControladoria.FECHADO },
    });
    let n = 0;
    for (const p of fechados) {
      if (!p.snapshotDre) continue;
      const raw = p.snapshotDre as unknown as DreResultado;
      const dre: DreResultado = { ...raw, tenantId: p.tenantId, escopo: p.tenantId ? 'TENANT' : 'REDE' };
      await this.upsert(dre, p.ano, p.mes, true).catch((e) => this.logger.warn(`sincronizarFechados(${p.id}): ${e?.message}`));
      n++;
    }
    return n;
  }
}
