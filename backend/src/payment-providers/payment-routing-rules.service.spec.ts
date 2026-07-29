import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { PaymentRoutingRulesService } from './payment-routing-rules.service';
import { PaymentRoutingRule, ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';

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
    jest.resetAllMocks();
    mockRepo.create.mockImplementation((v) => v);
  });

  describe('list', () => {
    it('retorna as regras do tenant', async () => {
      mockRepo.find.mockResolvedValue([{ id: 'rule-1', contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX }]);
      const result = await service.list('tenant-1');
      expect(result).toHaveLength(1);
      expect(mockRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-1' }) }));
    });
  });

  describe('upsert', () => {
    it('cria uma regra nova quando não existia (contexto+método ainda sem configuração)', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockRepo.save.mockResolvedValue({ id: 'rule-1' });

      await service.upsert('tenant-1', { contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX, gatewayPrioridade1: 'tpp-1' });

      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-1', contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX,
        gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: null, gatewayPrioridade3: null, gatewayPrioridade4: null, ativo: true,
      }));
    });

    it('atualiza a regra existente em vez de duplicar (mesmo tenant+contexto+método)', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ id: 'rule-1' }).mockResolvedValueOnce({ id: 'rule-1', gatewayPrioridade1: 'tpp-2' });

      await service.upsert('tenant-1', { contexto: ContextoNegocio.ROYALTY, metodoPagamento: MetodoPagamento.BOLETO, gatewayPrioridade1: 'tpp-2' });

      expect(mockRepo.update).toHaveBeenCalledWith('rule-1', expect.objectContaining({ gatewayPrioridade1: 'tpp-2' }));
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('monta a cadeia completa de até 4 prioridades', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockRepo.save.mockResolvedValue({ id: 'rule-2' });

      await service.upsert(null, {
        contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX,
        gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: 'tpp-2', gatewayPrioridade3: 'tpp-3', gatewayPrioridade4: 'tpp-4',
      });

      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: null, gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: 'tpp-2', gatewayPrioridade3: 'tpp-3', gatewayPrioridade4: 'tpp-4',
      }));
    });
  });

  describe('remove', () => {
    it('remove a regra quando existe', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'rule-1' });
      await service.remove('rule-1');
      expect(mockRepo.delete).toHaveBeenCalledWith('rule-1');
    });

    it('lança NotFoundException quando a regra não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.remove('rule-x')).rejects.toThrow(NotFoundException);
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });
  });
});
