import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiLog, AiAnalysisType } from './entities/ai-log.entity';
import { FraudDetectionService, RiskContext, RiskAssessment } from './fraud-detection.service';
import { DynamicPricingService, DemandContext, PricingMultiplier } from './dynamic-pricing.service';
import { AnalyticsRollupService } from '../analytics/analytics-rollup.service';

@Injectable()
export class AiService {
  constructor(
    @InjectRepository(AiLog)
    private readonly logRepo: Repository<AiLog>,
    private readonly fraudService: FraudDetectionService,
    private readonly pricingService: DynamicPricingService,
    private readonly rollup: AnalyticsRollupService,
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

  async getLogs(tenantId: string, page = 1, limit = 20) {
    const [data, total] = await this.logRepo.findAndCount({
      where: { tenantId },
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
    const conn = this.logRepo.manager;

    // Gate 11.5 (FASE 4): os agregados de corridas/payments NÃO são mais
    // varridos direto da tabela histórica — vêm do rollup RECONCILIADO
    // (analytics_rollup_diario, dia < hoje) + o dia corrente ao vivo (1 dia,
    // BRIN-indexado, poucos milhares de linhas). Mesmo caminho de leitura do
    // Dashboard Executivo/Financeiro; em escala nacional (50M+ corridas) a
    // varredura O(corridas) tornava /ai/insights inviável. `somaHistorico`
    // não faz `.catch` — falha de SQL estoura, nunca vira "sem dados"
    // (G10-09 preservado).
    const hoje = new Date().toISOString().slice(0, 10);
    const [hist, [live]] = await Promise.all([
      this.rollup.somaHistorico(tenantId),
      conn.query(
        `SELECT
           (SELECT COUNT(*) FROM corridas WHERE created_at >= $2::date AND ($1::uuid IS NULL OR tenant_id = $1)) as total,
           (SELECT COUNT(*) FROM corridas WHERE created_at >= $2::date AND status='FINALIZADA' AND ($1::uuid IS NULL OR tenant_id = $1)) as finalizadas,
           (SELECT COUNT(*) FROM corridas WHERE created_at >= $2::date AND status='CANCELADA' AND ($1::uuid IS NULL OR tenant_id = $1)) as canceladas,
           (SELECT COALESCE(SUM(amount),0) FROM payments WHERE created_at >= $2::date AND status='APROVADO' AND ($1::uuid IS NULL OR tenant_id = $1)) as receita`,
        [tenantId ?? null, hoje],
      ),
    ]);
    const corridaStats = {
      total: Number(hist.total) + Number(live?.total ?? 0),
      finalizadas: Number(hist.finalizadas) + Number(live?.finalizadas ?? 0),
      canceladas: Number(hist.canceladas) + Number(live?.canceladas ?? 0),
      receita: Number(hist.receitaBruta) + Number(live?.receita ?? 0),
    };

    const [driverStats] = await conn.query(
      `SELECT COUNT(*) as total,
              COUNT(CASE WHEN status='ATIVO' THEN 1 END) as ativos,
              COALESCE(AVG(rating),5) as avaliacao_media
       FROM motoristas WHERE ($1::uuid IS NULL OR tenant_id = $1)`,
      [tenantId ?? null],
    );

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
    if (Number(driverStats?.ativos ?? 0) > 0 && Number(driverStats?.avaliacao_media) < 4.0)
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
        avaliacaoMedia: +Number(driverStats?.avaliacao_media ?? 5).toFixed(2),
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
