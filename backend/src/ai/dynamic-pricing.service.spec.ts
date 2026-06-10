import { DynamicPricingService, DemandContext } from './dynamic-pricing.service';

describe('DynamicPricingService — doc/14 §Precificação Inteligente', () => {
  const svc = new DynamicPricingService();

  const base: DemandContext = {
    tenantId:    'tenant-1',
    demandCount: 10,
    supplyCount: 10,
  };

  // ─── Demanda normal ───────────────────────────────────────────────────────

  describe('demanda normal — sem surge', () => {
    it('demanda = oferta → multiplicador 1.0, surgeActive false', () => {
      const r = svc.calculateMultiplier(base);
      expect(r.multiplier).toBe(1.0);
      expect(r.surgeActive).toBe(false);
      expect(r.reason).toBe('DEMANDA_NORMAL');
    });

    it('mais oferta que demanda → multiplicador 1.0', () => {
      const r = svc.calculateMultiplier({ ...base, demandCount: 5, supplyCount: 20 });
      expect(r.multiplier).toBe(1.0);
      expect(r.surgeActive).toBe(false);
    });
  });

  // ─── Surge ativo ──────────────────────────────────────────────────────────

  describe('surge ativo (demanda > oferta)', () => {
    it('20 pedidos, 10 motoristas → multiplicador 2.0, surgeActive true', () => {
      const r = svc.calculateMultiplier({ ...base, demandCount: 20, supplyCount: 10 });
      expect(r.multiplier).toBe(2.0);
      expect(r.surgeActive).toBe(true);
    });

    it('30 pedidos, 10 motoristas → capped no máximo 2.5', () => {
      const r = svc.calculateMultiplier({ ...base, demandCount: 30, supplyCount: 10 });
      expect(r.multiplier).toBe(2.5);
    });

    it('maxMultiplier customizado (1.8) → multiplicador não passa de 1.8', () => {
      const r = svc.calculateMultiplier({ ...base, demandCount: 30, supplyCount: 10, maxMultiplier: 1.8 });
      expect(r.multiplier).toBe(1.8);
    });

    it('threshold customizado (1.5) — multiplier 1.2 não ativa surge', () => {
      const r = svc.calculateMultiplier({ ...base, demandCount: 12, supplyCount: 10, activationThreshold: 1.5 });
      expect(r.multiplier).toBe(1.2);
      expect(r.surgeActive).toBe(false);
    });
  });

  // ─── Casos extremos ───────────────────────────────────────────────────────

  describe('casos extremos', () => {
    it('sem motoristas disponíveis (supply=0) → multiplicador máximo, reason SEM_MOTORISTAS', () => {
      const r = svc.calculateMultiplier({ ...base, demandCount: 5, supplyCount: 0 });
      expect(r.multiplier).toBe(2.5);
      expect(r.reason).toBe('SEM_MOTORISTAS_DISPONIVEIS');
    });

    it('demanda zero → multiplicador 1.0', () => {
      const r = svc.calculateMultiplier({ ...base, demandCount: 0, supplyCount: 10 });
      expect(r.multiplier).toBe(1.0);
      expect(r.surgeActive).toBe(false);
    });

    it('retorna demandCount e supplyCount no resultado', () => {
      const r = svc.calculateMultiplier({ ...base, demandCount: 15, supplyCount: 5 });
      expect(r.demandCount).toBe(15);
      expect(r.supplyCount).toBe(5);
    });
  });

  // ─── cityId e metadata ────────────────────────────────────────────────────

  describe('cityId e isolamento (RN-IA-003)', () => {
    it('repassa cityId no resultado', () => {
      const r = svc.calculateMultiplier({ ...base, cityId: 'city-sp' });
      expect(r.cityId).toBe('city-sp');
    });

    it('sem cityId → cityId null no resultado', () => {
      const r = svc.calculateMultiplier(base);
      expect(r.cityId).toBeNull();
    });

    it('multiplicadores de tenant-A e tenant-B são independentes', () => {
      const rA = svc.calculateMultiplier({ ...base, tenantId: 'tenant-A', demandCount: 20, supplyCount: 5 });
      const rB = svc.calculateMultiplier({ ...base, tenantId: 'tenant-B', demandCount: 5,  supplyCount: 20 });
      expect(rA.multiplier).toBeGreaterThan(1.0);
      expect(rB.multiplier).toBe(1.0);
      expect(rA.tenantId).toBe('tenant-A');
      expect(rB.tenantId).toBe('tenant-B');
    });
  });

  // ─── Precisão decimal ─────────────────────────────────────────────────────

  it('resultado arredondado a 2 casas decimais', () => {
    const r = svc.calculateMultiplier({ ...base, demandCount: 10, supplyCount: 3 });
    // 10/3 = 3.333... → capped a 2.5
    expect(r.multiplier).toBe(2.5);

    const r2 = svc.calculateMultiplier({ ...base, demandCount: 13, supplyCount: 10 });
    // 13/10 = 1.3
    expect(r2.multiplier).toBe(1.3);
  });
});
