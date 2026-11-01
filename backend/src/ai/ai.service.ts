import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiLog, AiAnalysisType } from './entities/ai-log.entity';
import { FraudDetectionService, RiskContext, RiskAssessment } from './fraud-detection.service';
import { DynamicPricingService, DemandContext, PricingMultiplier } from './dynamic-pricing.service';
import { AnalyticsRollupService } from '../analytics/analytics-rollup.service';
import { AnalyticsLiveSnapshotService } from '../analytics/analytics-live-snapshot.service';

@Injectable()
export class AiService {
  constructor(
    @InjectRepository(AiLog)
    private readonly logRepo: Repository<AiLog>,
    private readonly fraudService: FraudDetectionService,
    private readonly pricingService: DynamicPricingService,
    private readonly rollup: AnalyticsRollupService,
    private readonly liveSnapshot: AnalyticsLiveSnapshotService,
  ) {}

  // RN-IA-001: toda ação automatizada gera log obrigatório.
  private async persist(
    tenantId: string,
    analysisType: AiAnalysisType,
    entityType: string,
    entityId: string,
    result: Record<string, unknown>,
  ): Promise<void> {
    await this.logRepo.save(
      this.logRepo.create({ tenantId, analysisType, entityType, entityId, result }),
    );
  }

  async assessRisk(ctx: RiskContext): Promise<RiskAssessment> {
    const assessment = this.fraudService.assessRisk(ctx);

    // Fire-and-forget — não bloqueia a resposta (RN-IA-001)
    void this.persist(
      ctx.tenantId,
      AiAnalysisType.FRAUD_RISK,
      ctx.entityType,
      ctx.entityId,
      assessment as unknown as Record<string, unknown>,
    );

    return assessment;
  }

  async getDynamicMultiplier(ctx: DemandContext): Promise<PricingMultiplier> {
    const result = this.pricingService.calculateMultiplier(ctx);

    void this.persist(
      ctx.tenantId,
      AiAnalysisType.DYNAMIC_PRICING,
      'city',
      ctx.cityId ?? 'global',
      result as unknown as Record<string, unknown>,
    );

    return result;
  }

  // tenantId ausente = Matriz sem filtro (histórico de toda a rede) — mesmo
  // padrão de getInsights logo abaixo. O filtro é montado só quando há tenant:
  // no TypeORM 1.x um `undefined`/`null` dentro de `where` lança erro (500),
  // não é mais ignorado.
  async getLogs(tenantId: string | undefined, page = 1, limit = 20) {
    const [data, total] = await this.logRepo.findAndCount({
      where: tenantId ? { tenantId } : {},
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // tenantId ausente = Matriz sem filtro ("Toda a Rede", mesmo padrão de
  // AnalyticsController.scope()) — agrega a plataforma inteira em vez de não bater
  // com nenhuma linha (tenant_id nunca é NULL nas tabelas operacionais).
  async getInsights(tenantId?: string): Promise<Record<string, unknown>> {
    // Gate 12.1 (FASE 7): /ai/insights consome APENAS snapshots — nenhuma
    // consulta a `corridas`/`payments` (nem hoje, nem histórico) e nenhum
    // COUNT em `motoristas`. Histórico = analytics_rollup_diario (RECONCILIADO);
    // dia corrente + contadores = analytics_live_snapshot (job 30s).
    // `somaHistorico` não faz `.catch` — falha de SQL estoura, nunca vira
    // "sem dados" (G10-09 preservado).
    const [hist, live] = await Promise.all([
      this.rollup.somaHistorico(tenantId),
      this.liveSnapshot.get(tenantId),
    ]);
    const corridaStats = {
      total: Number(hist.total) + Number(live.total),
      finalizadas: Number(hist.finalizadas) + Number(live.finalizadas),
      canceladas: Number(hist.canceladas) + Number(live.canceladas),
      receita: Number(hist.receitaBruta) + Number(live.receitaBruta),
    };

    // Sem nenhuma avaliação a média é "sem dado" (null), nunca 5 — uma franquia
    // recém-criada exibia "Avaliação Média 5.0" sem ter um único motorista.
    const avaliacaoMedia = Number(live.avaliacaoMedia) > 0 ? +Number(live.avaliacaoMedia).toFixed(2) : null;
    const driverStats = {
      total: live.motoristasTotal,
      ativos: live.motoristasAtivos,
    };

    const fraudLogs = await this.logRepo.count({ where: tenantId ? { tenantId, analysisType: AiAnalysisType.FRAUD_RISK } : { analysisType: AiAnalysisType.FRAUD_RISK } });
    const pricingLogs = await this.logRepo.count({ where: tenantId ? { tenantId, analysisType: AiAnalysisType.DYNAMIC_PRICING } : { analysisType: AiAnalysisType.DYNAMIC_PRICING } });

    const taxaCancelamento = Number(corridaStats?.total) > 0
      ? +((Number(corridaStats?.canceladas) / Number(corridaStats?.total)) * 100).toFixed(2)
      : 0;
    const finalizadas = Number(corridaStats?.finalizadas ?? 0);
    const receitaTotal = +Number(corridaStats?.receita ?? 0).toFixed(2);

    const totalCorridas = Number(corridaStats?.total ?? 0);
    const totalMotoristas = Number(driverStats?.total ?? 0);

    // Gate 10.5 (G105-06): cada insight só dispara se HÁ dado que o sustente —
    // sem isso, um tenant recém-criado (0 corridas, 0 motoristas) recebia
    // "menos de 50% dos motoristas ativos — campanha de reativação" (reativar
    // quem? não há motorista) e afins. Insight só nasce de fato observável.
    const insights: string[] = [];
    if (totalCorridas >= 20 && taxaCancelamento > 15)
      insights.push('Taxa de cancelamento acima de 15% — revise o fluxo de aceitação.');
    if (totalMotoristas >= 5 && Number(driverStats?.ativos) / totalMotoristas < 0.5)
      insights.push('Menos de 50% dos motoristas ativos — campanha de reativação recomendada.');
    if (Number(driverStats?.ativos ?? 0) > 0 && avaliacaoMedia !== null && avaliacaoMedia < 4.0)
      insights.push('Avaliação média abaixo de 4.0 — atenção à qualidade do serviço.');

    return {
      corridas: {
        total: Number(corridaStats?.total ?? 0),
        receitaTotal,
        ticketMedio: finalizadas ? +(receitaTotal / finalizadas).toFixed(2) : 0,
        taxaCancelamento,
      },
      motoristas: {
        total: Number(driverStats?.total ?? 0),
        ativos: Number(driverStats?.ativos ?? 0),
        avaliacaoMedia,
      },
      ia: {
        analisesFraude: fraudLogs,
        analisesPrecificacao: pricingLogs,
      },
      insights,
      generatedAt: new Date().toISOString(),
    };
  }
}
