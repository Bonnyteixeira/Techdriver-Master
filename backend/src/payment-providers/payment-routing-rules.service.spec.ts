import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PaymentRoutingRulesService } from './payment-routing-rules.service';
import { PaymentRoutingRule, OperacaoFinanceira } from './entities/payment-routing-rule.entity';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };

describe('PaymentRoutingRulesService', () => {
  let service: PaymentRoutingRulesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentRoutingRulesService,
        { provide: getRepositoryToken(PaymentRoutingRule), useValue: mockRepo },
      ],
    }).compile();

    service = module.get(PaymentRoutingRulesService);
    jest.clearAllMocks();
  });

  it('get() retorna as 8 operações com null quando não há nenhuma regra', async () => {
    mockRepo.find.mockResolvedValue([]);
    const result = await service.get('tenant-1');
    expect(Object.keys(result)).toHaveLength(8);
    expect(result[OperacaoFinanceira.PIX]).toBeNull();
  });

  it('get() preenche a operação configurada com o providerId', async () => {
    mockRepo.find.mockResolvedValue([{ operacao: OperacaoFinanceira.PIX, tenantPaymentProviderId: 'tpp-1' }]);
    const result = await service.get('tenant-1');
    expect(result[OperacaoFinanceira.PIX]).toBe('tpp-1');
  });

  it('update() cria uma regra nova quando não existia', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    mockRepo.create.mockImplementation((v) => v);
    mockRepo.find.mockResolvedValue([]);

    await service.update('tenant-1', { [OperacaoFinanceira.PIX]: 'tpp-1' });

    expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', operacao: OperacaoFinanceira.PIX, tenantPaymentProviderId: 'tpp-1', prioridade: 1 }));
  });

  it('update() atualiza a regra existente em vez de duplicar', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'rule-1' });
    mockRepo.find.mockResolvedValue([]);

    await service.update('tenant-1', { [OperacaoFinanceira.PIX]: 'tpp-2' });

    expect(mockRepo.update).toHaveBeenCalledWith('rule-1', { tenantPaymentProviderId: 'tpp-2' });
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('update() remove a regra quando o valor é null (desativar roteamento da operação)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'rule-1' });
    mockRepo.find.mockResolvedValue([]);

    await service.update('tenant-1', { [OperacaoFinanceira.PIX]: null });

    expect(mockRepo.delete).toHaveBeenCalledWith('rule-1');
  });
});
