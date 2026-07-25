import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiLog, AiAnalysisType } from './entities/ai-log.entity';
import { FraudDetectionService, RiskContext, RiskAssessment } from './fraud-detection.service';
import { DynamicPricingService, DemandContext, PricingMultiplier } from './dynamic-pricing.service';

@Injectable()
export class AiService {
  constructor(
    @InjectRepository(AiLog)
    private readonly logRepo: Repository<AiLog>,
    private readonly fraudService: FraudDetectionService,
    private readonly pricingService: DynamicPricingService,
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

    const [corridaStats] = await conn.query(
      `SELECT COUNT(*) as total,
              COALESCE(SUM(valor_total),0) as receita,
              COALESCE(AVG(valor_total),0) as ticket_medio,
              COUNT(CASE WHEN status='CANCELADA' THEN 1 END) as canceladas
       FROM corridas WHERE ($1::uuid IS NULL OR tenant_id = $1)`,
      [tenantId ?? null],
    ).catch(() => [{ total: 0, receita: 0, ticket_medio: 0, canceladas: 0 }]);

    const [driverStats] = await conn.query(
      `SELECT COUNT(*) as total,
              COUNT(CASE WHEN status='ATIVO' THEN 1 END) as ativos,
              COALESCE(AVG(rating),5) as avaliacao_media
       FROM motoristas WHERE ($1::uuid IS NULL OR tenant_id = $1)`,
      [tenantId ?? null],
    ).catch(() => [{ total: 0, ativos: 0, avaliacao_media: 5 }]);

    const fraudLogs = await this.logRepo.count({ where: tenantId ? { tenantId, analysisType: AiAnalysisType.FRAUD_RISK } : { analysisType: AiAnalysisType.FRAUD_RISK } });
    const pricingLogs = await this.logRepo.count({ where: tenantId ? { tenantId, analysisType: AiAnalysisType.DYNAMIC_PRICING } : { analysisType: AiAnalysisType.DYNAMIC_PRICING } });

    const taxaCancelamento = Number(corridaStats?.total) > 0
      ? +((Number(corridaStats?.canceladas) / Number(corridaStats?.total)) * 100).toFixed(2)
      : 0;

    const insights: string[] = [];
    if (taxaCancelamento > 15) insights.push('Taxa de cancelamento acima de 15% — revise o fluxo de aceitação.');
    if (Number(driverStats?.ativos) / Math.max(Number(driverStats?.total), 1) < 0.5)
      insights.push('Menos de 50% dos motoristas ativos — campanha de reativação recomendada.');
    if (Number(driverStats?.avaliacao_media) < 4.0)
      insights.push('Avaliação média abaixo de 4.0 — atenção à qualidade do serviço.');

    return {
      corridas: {
        total: Number(corridaStats?.total ?? 0),
        receitaTotal: +Number(corridaStats?.receita ?? 0).toFixed(2),
        ticketMedio: +Number(corridaStats?.ticket_medio ?? 0).toFixed(2),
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
