import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BillingPlansService } from './billing-plans.service';
import { DriverBillingPlan, BillingType } from './entities/driver-billing-plan.entity';
import {
  DriverSubscription, MeioMensalidade, SubscriptionPaymentMethod, paymentMethodLegado,
} from './entities/driver-subscription.entity';
import { DriverDailyPayment } from './entities/driver-daily-payment.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Role } from '../roles/roles.enum';

// Etapa 2 — mensalidade do motorista: meio × parcelas (MEN-06) e validação
// do parcelamento contra o paymentConfig do plano (MEN-07).

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };

const planRepo: any = { findOne: jest.fn() };
const subRepo: any = { create: jest.fn((x) => x), save: jest.fn(async (x) => ({ id: 'sub-1', ...x })) };
const motoristaRepo: any = { findOne: jest.fn() };

const plano = (billingType: BillingType, paymentConfig: Record<string, unknown> | null = null) => ({
  id: 'plan-1', tenantId: 'tenant-A', billingType, value: 300, paymentConfig,
});

describe('Mensalidade do motorista — assinatura', () => {
  let service: BillingPlansService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      providers: [
        BillingPlansService,
        { provide: getRepositoryToken(DriverBillingPlan), useValue: planRepo },
        { provide: getRepositoryToken(DriverSubscription), useValue: subRepo },
        { provide: getRepositoryToken(DriverDailyPayment), useValue: {} },
        { provide: getRepositoryToken(Motorista), useValue: motoristaRepo },
      ],
    }).compile();
    service = mod.get(BillingPlansService);
    motoristaRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 'tenant-A' });
  });

  describe('MEN-06 — meio separado do número de parcelas', () => {
    it('boleto em 3x grava meio BOLETO e 3 parcelas (antes "PARCELADO" não dizia o meio)', async () => {
      planRepo.findOne.mockResolvedValue(plano(BillingType.MONTHLY_SUBSCRIPTION, {
        meios: { boleto: true, pix: false, credito: false, debito: false }, boletoMaxParcelas: '4',
      }));
      const sub = await service.createSubscription('d1', 'plan-1', tenantAdmin, undefined, undefined, 3, MeioMensalidade.BOLETO);
      expect(sub).toMatchObject({ meio: MeioMensalidade.BOLETO, installments: 3, paymentMethod: SubscriptionPaymentMethod.PARCELADO });
    });

    it('chamador legado com paymentMethod CREDITO continua tendo o meio registrado', async () => {
      planRepo.findOne.mockResolvedValue(plano(BillingType.MONTHLY_SUBSCRIPTION));
      const sub = await service.createSubscription('d1', 'plan-1', tenantAdmin, undefined, SubscriptionPaymentMethod.CREDITO, 1);
      expect(sub).toMatchObject({ meio: MeioMensalidade.CREDITO, installments: 1, paymentMethod: SubscriptionPaymentMethod.CREDITO });
    });

    it('paymentMethod legado é derivado de meio + parcelas', () => {
      expect(paymentMethodLegado(MeioMensalidade.BOLETO, 1)).toBe(SubscriptionPaymentMethod.A_VISTA);
      expect(paymentMethodLegado(MeioMensalidade.CREDITO, 2)).toBe(SubscriptionPaymentMethod.PARCELADO);
      expect(paymentMethodLegado(MeioMensalidade.DEBITO, 1)).toBe(SubscriptionPaymentMethod.DEBITO);
      expect(paymentMethodLegado(null, 1)).toBe(SubscriptionPaymentMethod.A_VISTA);
    });
  });
});
