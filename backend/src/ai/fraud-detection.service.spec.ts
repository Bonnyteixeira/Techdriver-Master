import { FraudDetectionService, RiskContext } from './fraud-detection.service';
import { RiskLevel } from './entities/ai-log.entity';

describe('FraudDetectionService — doc/14 §Score de Risco', () => {
  const svc = new FraudDetectionService();

  const base: RiskContext = {
    tenantId:   'tenant-1',
    entityType: 'payment',
    entityId:   'pay-1',
  };

  // ─── Score LOW → APPROVE ──────────────────────────────────────────────────

  describe('risco BAIXO (0–30) → APPROVE', () => {
    it('sem sinais → score 0, LOW, APPROVE', () => {
      const r = svc.assessRisk(base);
      expect(r.score).toBe(0);
      expect(r.riskLevel).toBe(RiskLevel.LOW);
      expect(r.recommendation).toBe('APPROVE');
      expect(r.factors).toHaveLength(0);
    });

    it('conta com 8 dias → +10, LOW', () => {
      const r = svc.assessRisk({ ...base, accountAgeDays: 8 });
      expect(r.score).toBe(0);
      expect(r.factors).not.toContain('ACCOUNT_NEW');
    });

    it('conta com 3 dias → +10 (ACCOUNT_NEW), LOW', () => {
      const r = svc.assessRisk({ ...base, accountAgeDays: 3 });
      expect(r.score).toBe(10);
      expect(r.factors).toContain('ACCOUNT_NEW');
      expect(r.riskLevel).toBe(RiskLevel.LOW);
    });

    it('primeira transação → +10, LOW', () => {
      const r = svc.assessRisk({ ...base, isFirstTransaction: true });
      expect(r.score).toBe(10);
      expect(r.factors).toContain('FIRST_TRANSACTION');
    });
  });

  // ─── Score MEDIUM → REVIEW ────────────────────────────────────────────────

  describe('risco MÉDIO (31–70) → REVIEW', () => {
    it('velocidade > 5 req/min → +20 (VELOCITY_ELEVATED)', () => {
      const r = svc.assessRisk({ ...base, requestsInLastMinute: 7 });
      expect(r.score).toBe(20);
      expect(r.factors).toContain('VELOCITY_ELEVATED');
    });

    it('conta nova (<1 dia) → +20 (ACCOUNT_VERY_NEW)', () => {
      const r = svc.assessRisk({ ...base, accountAgeDays: 0 });
      expect(r.score).toBe(20);
      expect(r.factors).toContain('ACCOUNT_VERY_NEW');
    });

    it('conta nova + valor elevado (R$600) → 20+15 = 35, MEDIUM, REVIEW', () => {
      const r = svc.assessRisk({ ...base, accountAgeDays: 0, amountBrl: 600 });
      expect(r.score).toBe(35);
      expect(r.riskLevel).toBe(RiskLevel.MEDIUM);
      expect(r.recommendation).toBe('REVIEW');
      expect(r.factors).toContain('ACCOUNT_VERY_NEW');
      expect(r.factors).toContain('ELEVATED_VALUE_TRANSACTION');
    });

    it('duplicata sozinha → +35, MEDIUM, REVIEW', () => {
      const r = svc.assessRisk({ ...base, duplicateIndicator: true });
      expect(r.score).toBe(35);
      expect(r.riskLevel).toBe(RiskLevel.MEDIUM);
      expect(r.factors).toContain('DUPLICATE_INDICATOR');
    });
  });

  // ─── Score HIGH → BLOCK ───────────────────────────────────────────────────

  describe('risco ALTO (71–100) → BLOCK', () => {
    it('velocidade crítica (>10 req/min) → +40', () => {
      const r = svc.assessRisk({ ...base, requestsInLastMinute: 15 });
      expect(r.score).toBe(40);
      expect(r.factors).toContain('VELOCITY_CRITICAL');
      expect(r.factors).not.toContain('VELOCITY_ELEVATED');
    });

    it('duplicata + velocidade crítica → 35+40 = 75, HIGH, BLOCK', () => {
      const r = svc.assessRisk({ ...base, duplicateIndicator: true, requestsInLastMinute: 12 });
      expect(r.score).toBe(75);
      expect(r.riskLevel).toBe(RiskLevel.HIGH);
      expect(r.recommendation).toBe('BLOCK');
    });

    it('combinação máxima → score é limitado a 100', () => {
      const r = svc.assessRisk({
        ...base,
        requestsInLastMinute: 20,
        accountAgeDays:       0,
        amountBrl:            2000,
        isFirstTransaction:   true,
        duplicateIndicator:   true,
      });
      // 40+20+25+10+35 = 130, mas capped em 100
      expect(r.score).toBe(100);
      expect(r.riskLevel).toBe(RiskLevel.HIGH);
    });

    it('conta novíssima + valor alto + duplicata → HIGH', () => {
      const r = svc.assessRisk({ ...base, accountAgeDays: 0, amountBrl: 1500, duplicateIndicator: true });
      // 20+25+35 = 80
      expect(r.score).toBe(80);
      expect(r.riskLevel).toBe(RiskLevel.HIGH);
      expect(r.recommendation).toBe('BLOCK');
    });
  });

  // ─── Isolamento RN-IA-003 ─────────────────────────────────────────────────

  describe('isolamento multi-tenant (RN-IA-003)', () => {
    it('mesmos sinais em tenants distintos produzem scores independentes', () => {
      const rA = svc.assessRisk({ ...base, tenantId: 'tenant-A', duplicateIndicator: true });
      const rB = svc.assessRisk({ ...base, tenantId: 'tenant-B' });

      expect(rA.tenantId).toBe('tenant-A');
      expect(rB.tenantId).toBe('tenant-B');
      expect(rA.score).toBe(35);
      expect(rB.score).toBe(0);
    });
  });

  // ─── Metadata ─────────────────────────────────────────────────────────────

  it('retorna entityType e entityId do contexto', () => {
    const r = svc.assessRisk({ ...base, entityType: 'corrida', entityId: 'ride-99' });
    expect(r.entityType).toBe('corrida');
    expect(r.entityId).toBe('ride-99');
  });
});
