import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AiService } from './ai.service';
import { AiLog, AiAnalysisType } from './entities/ai-log.entity';
import { FraudDetectionService } from './fraud-detection.service';
import { DynamicPricingService } from './dynamic-pricing.service';
import { RiskLevel } from './entities/ai-log.entity';
import { AnalyticsRollupService } from '../analytics/analytics-rollup.service';
import { AnalyticsLiveSnapshotService } from '../analytics/analytics-live-snapshot.service';

const mockLogRepo = { save: jest.fn(), create: jest.fn(), findAndCount: jest.fn() };
const mockRollup = {
  somaHistorico: jest.fn().mockResolvedValue({ total: 0, finalizadas: 0, canceladas: 0, receitaBruta: 0 }),
};
const mockLiveSnapshot = {
  get: jest.fn().mockResolvedValue({
    total: 0, finalizadas: 0, canceladas: 0, receitaBruta: 0,
    motoristasTotal: 0, motoristasAtivos: 0, avaliacaoMedia: 0, passageirosAtivos: 0,
  }),
};

describe('AiService — doc/14 orquestrador + RN-IA-001/002', () => {
  let service: AiService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        FraudDetectionService,
        DynamicPricingService,
        { provide: getRepositoryToken(AiLog), useValue: mockLogRepo },
        { provide: AnalyticsRollupService, useValue: mockRollup },
        { provide: AnalyticsLiveSnapshotService, useValue: mockLiveSnapshot },
      ],
    }).compile();

    service = module.get<AiService>(AiService);
    jest.clearAllMocks();
    mockLogRepo.create.mockImplementation((dto: any) => dto);
    mockLogRepo.save.mockResolvedValue({ id: 'log-1' });
    mockLogRepo.findAndCount.mockResolvedValue([[], 0]);
  });

  // ─── assessRisk ───────────────────────────────────────────────────────────

  describe('assessRisk', () => {
    it('delega ao FraudDetectionService e retorna o assessment', async () => {
      const result = await service.assessRisk({
        tenantId: 'tenant-1', entityType: 'payment', entityId: 'pay-1',
      });
      expect(result.riskLevel).toBe(RiskLevel.LOW);
      expect(result.recommendation).toBe('APPROVE');
    });

    it('persiste log com analysisType FRAUD_RISK (RN-IA-001)', async () => {
      await service.assessRisk({ tenantId: 'tenant-1', entityType: 'user', entityId: 'usr-1' });
      await new Promise(setImmediate);
      expect(mockLogRepo.save).toHaveBeenCalled();
      expect(mockLogRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ analysisType: AiAnalysisType.FRAUD_RISK, tenantId: 'tenant-1' }),
      );
    });

    it('log contém entityType e entityId corretos', async () => {
      await service.assessRisk({ tenantId: 'tenant-1', entityType: 'corrida', entityId: 'ride-99' });
      await new Promise(setImmediate);
      expect(mockLogRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ entityType: 'corrida', entityId: 'ride-99' }),
      );
    });
  });

  // ─── getDynamicMultiplier ─────────────────────────────────────────────────

  describe('getDynamicMultiplier', () => {
    it('delega ao DynamicPricingService e retorna o multiplicador', async () => {
      const result = await service.getDynamicMultiplier({
        tenantId: 'tenant-1', demandCount: 20, supplyCount: 10,
      });
      expect(result.multiplier).toBe(2.0);
      expect(result.surgeActive).toBe(true);
    });

    it('persiste log com analysisType DYNAMIC_PRICING (RN-IA-001)', async () => {
      await service.getDynamicMultiplier({ tenantId: 'tenant-1', demandCount: 5, supplyCount: 5 });
      await new Promise(setImmediate);
      expect(mockLogRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ analysisType: AiAnalysisType.DYNAMIC_PRICING, tenantId: 'tenant-1' }),
      );
    });
  });

  // ─── getLogs — RN-IA-002 (auditável) ─────────────────────────────────────

  describe('getLogs', () => {
    it('retorna logs paginados do tenant', async () => {
      const logs = [{ id: 'log-1' }, { id: 'log-2' }];
      mockLogRepo.findAndCount.mockResolvedValue([logs, 2]);

      const result = await service.getLogs('tenant-1', 1, 20);
      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
    });

    it('busca apenas logs do tenant correto (RN-IA-003)', async () => {
      mockLogRepo.findAndCount.mockResolvedValue([[], 0]);
      await service.getLogs('tenant-X', 1, 20);
      expect(mockLogRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: { tenantId: 'tenant-X' } }),
      );
    });

    // Fechamento pra produção (2026-09-22) — achado real: tenantId era
    // sempre repassado do JWT da Matriz (null), e where: { tenantId: null }
    // nunca casava com um log real — GET /ai/logs sempre voltava vazio pro
    // único público deste endpoint. undefined omite o filtro.
    it('tenantId undefined (Matriz sem filtro) devolve o histórico de toda a rede', async () => {
      const logs = [{ id: 'log-1', tenantId: 'a' }, { id: 'log-2', tenantId: 'b' }];
      mockLogRepo.findAndCount.mockResolvedValue([logs, 2]);

      const result = await service.getLogs(undefined, 1, 20);

      // Chave ausente, não `tenantId: undefined` — o TypeORM 1.x lança erro
      // com undefined no where (era o 500 de GET /ai/logs da Matriz).
      // `toHaveBeenCalledWith` trata as duas formas como iguais, daí o `in`.
      const { where } = mockLogRepo.findAndCount.mock.calls[0][0];
      expect('tenantId' in where).toBe(false);
      expect(result.data).toHaveLength(2);
    });
  });

  // ─── getInsights ──────────────────────────────────────────────────────────

  describe('getInsights', () => {
    beforeEach(() => { (mockLogRepo as any).count = jest.fn().mockResolvedValue(0); });

    it('franquia recém-criada: avaliação média é null (sem dado), nunca 5', async () => {
      const result: any = await service.getInsights('tenant-novo');
      expect(result.motoristas).toEqual({ total: 0, ativos: 0, avaliacaoMedia: null });
      expect(result.insights).toEqual([]);
    });

    it('com avaliações reais usa a média do snapshot e alerta abaixo de 4.0', async () => {
      mockLiveSnapshot.get.mockResolvedValueOnce({
        total: 0, finalizadas: 0, canceladas: 0, receitaBruta: 0,
        motoristasTotal: 3, motoristasAtivos: 3, avaliacaoMedia: 3.456, passageirosAtivos: 0,
      });
      const result: any = await service.getInsights('tenant-1');
      expect(result.motoristas.avaliacaoMedia).toBe(3.46);
      expect(result.insights).toContain('Avaliação média abaixo de 4.0 — atenção à qualidade do serviço.');
    });
  });
});
