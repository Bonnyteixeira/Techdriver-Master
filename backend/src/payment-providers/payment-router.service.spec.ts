import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PaymentRouterService } from './payment-router.service';
import { PaymentRoutingRule, OperacaoFinanceira } from './entities/payment-routing-rule.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { PaymentProviderRegistry } from './payment-provider.registry';

const mockRulesRepo = { find: jest.fn() };
const mockProvidersRepo = { find: jest.fn(), findOne: jest.fn() };
const mockRegistry = { get: jest.fn() };

describe('PaymentRouterService', () => {
  let service: PaymentRouterService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentRouterService,
        { provide: getRepositoryToken(PaymentRoutingRule), useValue: mockRulesRepo },
        { provide: getRepositoryToken(TenantPaymentProvider), useValue: mockProvidersRepo },
        { provide: PaymentProviderRegistry, useValue: mockRegistry },
      ],
    }).compile();

    service = module.get(PaymentRouterService);
    jest.clearAllMocks();
  });

  it('resolveChain retorna vazio quando o tenant não tem regra nem existe regra global', async () => {
    mockRulesRepo.find.mockResolvedValue([]);
    const result = await service.resolveChain('tenant-1', OperacaoFinanceira.PIX);
    expect(result).toEqual([]);
  });

  it('resolveChain cai pra regra global (tenantId null) quando o tenant não tem regra própria', async () => {
    mockRulesRepo.find
      .mockResolvedValueOnce([]) // regra do tenant: nenhuma
      .mockResolvedValueOnce([{ id: 'rule-1', tenantId: null, operacao: OperacaoFinanceira.PIX, tenantPaymentProviderId: 'tpp-1', prioridade: 1 }]);
    mockProvidersRepo.find.mockResolvedValue([{ id: 'tpp-1', fornecedor: 'ASAAS', status: 'ATIVO', ambiente: 'Sandbox' }]);
    mockRegistry.get.mockReturnValue({ code: 'ASAAS' });

    const result = await service.resolveChain('tenant-1', OperacaoFinanceira.PIX);

    expect(result).toHaveLength(1);
    expect(result[0].adapter.code).toBe('ASAAS');
  });

  it('pula provedores inativos e sem adapter implementado, mantendo a ordem de prioridade', async () => {
    mockRulesRepo.find.mockResolvedValue([
      { id: 'r1', tenantPaymentProviderId: 'tpp-inativo', prioridade: 1 },
      { id: 'r2', tenantPaymentProviderId: 'tpp-sem-adapter', prioridade: 2 },
      { id: 'r3', tenantPaymentProviderId: 'tpp-ok', prioridade: 3 },
    ]);
    mockProvidersRepo.find.mockResolvedValue([
      { id: 'tpp-inativo', fornecedor: 'ASAAS', status: 'INATIVO' },
      { id: 'tpp-sem-adapter', fornecedor: 'STRIPE', status: 'ATIVO' },
      { id: 'tpp-ok', fornecedor: 'MERCADO_PAGO', status: 'ATIVO', ambiente: 'Produção' },
    ]);
    mockRegistry.get.mockImplementation((code: string) => (code === 'MERCADO_PAGO' ? { code: 'MERCADO_PAGO' } : undefined));

    const result = await service.resolveChain('tenant-1', OperacaoFinanceira.PIX);

    expect(result).toHaveLength(1);
    expect(result[0].tenantPaymentProvider.id).toBe('tpp-ok');
  });

  it('findProviderById delega ao repositório', async () => {
    mockProvidersRepo.findOne.mockResolvedValue({ id: 'tpp-1' });
    const result = await service.findProviderById('tpp-1');
    expect(result).toEqual({ id: 'tpp-1' });
  });
});
