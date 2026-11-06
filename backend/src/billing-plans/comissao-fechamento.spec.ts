import { BillingPlansService } from './billing-plans.service';
import { BillingType } from './entities/driver-billing-plan.entity';
import { SubscriptionStatus } from './entities/driver-subscription.entity';
import { Role } from '../roles/roles.enum';

// RN-065 (Etapa 6) — Diária e Assinatura só dão 100% ao motorista com o
// pagamento EM DIA; fora disso (e sem plano) vale o percentual da franquia da
// Regra Operacional — nunca mais o 20% fixo do fallback.

const plano = (billingType: BillingType, value: number, secondaryValue: number | null = null) =>
  ({ id: 'plan-1', tenantId: 'tenant-A', billingType, value, secondaryValue, active: true });

function montar(opts: { plano?: any; diariaPaga?: boolean; assinatura?: any; parcelasAtrasadas?: number } = {}) {
  const planRepo = { findOne: jest.fn().mockResolvedValue(opts.plano ?? null) };
  const subRepo = { findOne: jest.fn().mockResolvedValue(opts.assinatura ?? null) };
  const diariaRepo = {
    manager: { query: jest.fn().mockResolvedValue(opts.diariaPaga ? [{ '?column?': 1 }] : []) },
    findOne: jest.fn(), save: jest.fn(async (v: any) => v), create: jest.fn((v: any) => v),
  };
  const motoristaRepo = { findOne: jest.fn().mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A', billingPlanId: opts.plano ? 'plan-1' : null }) };
  const qb: any = { where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getCount: jest.fn().mockResolvedValue(opts.parcelasAtrasadas ?? 0) };
  const parcelaRepo = { createQueryBuilder: jest.fn().mockReturnValue(qb) };
  const service = new BillingPlansService(planRepo as any, subRepo as any, diariaRepo as any, motoristaRepo as any, parcelaRepo as any);
  return { service, planRepo, diariaRepo };
}

const args = { tenantId: 'tenant-A', driverId: 'mot-1', valor: 100, referencia: new Date('2026-11-05T15:00:00Z'), percentualSemPlanoEmDia: 25 };

describe('RN-065 — calcularComissaoNoFechamento', () => {
  it('Diária PAGA na data do início da viagem → 100% ao motorista', async () => {
    const { service, diariaRepo } = montar({ plano: plano(BillingType.DAILY_FEE, 50), diariaPaga: true });
    const r = await service.calcularComissaoNoFechamento(args);
    expect(r).toMatchObject({ valorMotorista: 100, comissaoPlataforma: 0, emDia: true, motivo: 'PLANO' });
    const [sql, params] = diariaRepo.manager.query.mock.calls[0];
    expect(sql).toContain(`status = 'PAGA'`);
    expect(sql).toContain('tenant_locales');
    expect(params).toEqual(['tenant-A', 'mot-1', args.referencia]);
  });

  it('Diária NÃO paga → sem os 100%: percentual da franquia da Regra Operacional', async () => {
    const { service } = montar({ plano: plano(BillingType.DAILY_FEE, 50), diariaPaga: false });
    const r = await service.calcularComissaoNoFechamento(args);
    expect(r).toMatchObject({ comissaoPlataforma: 25, valorMotorista: 75, emDia: false, motivo: 'DIARIA_NAO_PAGA', rateApplied: 25 });
  });

  it('Híbrido com diária paga → percentual reduzido do plano; sem diária → percentual da regra', async () => {
    const pago = await montar({ plano: plano(BillingType.HYBRID, 30, 7.5), diariaPaga: true }).service.calcularComissaoNoFechamento(args);
    expect(pago).toMatchObject({ comissaoPlataforma: 7.5, emDia: true });
    const naoPago = await montar({ plano: plano(BillingType.HYBRID, 30, 7.5), diariaPaga: false }).service.calcularComissaoNoFechamento(args);
    expect(naoPago).toMatchObject({ comissaoPlataforma: 25, motivo: 'DIARIA_NAO_PAGA' });
  });

  it('Assinatura ATIVA, não vencida e sem parcela atrasada → 100%', async () => {
    const { service } = montar({ plano: plano(BillingType.MONTHLY_SUBSCRIPTION, 300), assinatura: { id: 's1', status: SubscriptionStatus.ATIVO, expiresAt: new Date('2026-12-01') } });
    expect(await service.calcularComissaoNoFechamento(args)).toMatchObject({ valorMotorista: 100, emDia: true });
  });

  it('Assinatura vencida, inadimplente ou com parcela atrasada além da tolerância → percentual da regra', async () => {
    const vencida = await montar({ plano: plano(BillingType.MONTHLY_SUBSCRIPTION, 300), assinatura: { id: 's1', status: SubscriptionStatus.ATIVO, expiresAt: new Date('2026-11-01') } })
      .service.calcularComissaoNoFechamento(args);
    expect(vencida).toMatchObject({ comissaoPlataforma: 25, motivo: 'ASSINATURA_EM_ATRASO' });
    const inadimplente = await montar({ plano: plano(BillingType.MONTHLY_SUBSCRIPTION, 300), assinatura: null })
      .service.calcularComissaoNoFechamento(args);
    expect(inadimplente.motivo).toBe('ASSINATURA_EM_ATRASO');
    const parcela = await montar({ plano: plano(BillingType.MONTHLY_SUBSCRIPTION, 300), assinatura: { id: 's1', status: SubscriptionStatus.ATIVO, expiresAt: null }, parcelasAtrasadas: 1 })
      .service.calcularComissaoNoFechamento(args);
    expect(parcela.motivo).toBe('ASSINATURA_EM_ATRASO');
  });

  it('Comissão (percentual) não depende de pagamento em dia', async () => {
    const r = await montar({ plano: plano(BillingType.COMMISSION, 15) }).service.calcularComissaoNoFechamento(args);
    expect(r).toMatchObject({ comissaoPlataforma: 15, emDia: true });
  });

  it('sem plano nenhum → percentual da Regra Operacional (não mais o 20% fixo)', async () => {
    const r = await montar().service.calcularComissaoNoFechamento({ ...args, percentualSemPlanoEmDia: 18 });
    expect(r).toMatchObject({ comissaoPlataforma: 18, valorMotorista: 82, billingType: 'DEFAULT', motivo: 'SEM_PLANO' });
  });
});

describe('RN-065 — registrarDiaria usa o plano do MOTORISTA', () => {
  it('valor da diária vem do plano do motorista, não do plano principal da franquia', async () => {
    const { service, planRepo } = montar({ plano: plano(BillingType.DAILY_FEE, 42) });
    const d = await service.registrarDiaria('mot-1', { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' }, '2026-11-05');
    expect(planRepo.findOne).toHaveBeenCalledWith({ where: { id: 'plan-1', tenantId: 'tenant-A' } });
    expect(d.value).toBe(42);
  });
});
