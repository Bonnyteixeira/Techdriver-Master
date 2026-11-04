import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PaymentRoutingRulesService } from './payment-routing-rules.service';
import { PaymentRoutingRule, ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { ForbiddenException } from '@nestjs/common';
import { Role } from '../roles/roles.enum';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockProvidersRepo = { find: jest.fn() };
const master = { sub: 'm1', role: Role.MASTER_ADMIN, tenantId: null };
const franqueadoA = { sub: 'a1', role: Role.TENANT_ADMIN, tenantId: 'tenant-1' };

describe('PaymentRoutingRulesService', () => {
  let service: PaymentRoutingRulesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentRoutingRulesService,
        { provide: getRepositoryToken(PaymentRoutingRule), useValue: mockRepo },
        { provide: getRepositoryToken(TenantPaymentProvider), useValue: mockProvidersRepo },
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
      mockProvidersRepo.find.mockResolvedValue([{ id: 'tpp-1', tenantId: 'tenant-1' }]);

      await service.upsert('tenant-1', { contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX, gatewayPrioridade1: 'tpp-1' });

      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-1', contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX,
        gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: null, gatewayPrioridade3: null, gatewayPrioridade4: null, ativo: true,
      }));
    });

    it('CAP-13 — recusa regra CORRIDA/BOLETO (boleto nunca na corrida, D3)', async () => {
      await expect(service.upsert('tenant-1', { contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.BOLETO, gatewayPrioridade1: 'tpp-1' }))
        .rejects.toThrow(/BOLETO não é aceito no contexto CORRIDA/);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('atualiza a regra existente em vez de duplicar (mesmo tenant+contexto+método)', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ id: 'rule-1' }).mockResolvedValueOnce({ id: 'rule-1', gatewayPrioridade1: 'tpp-2' });
      mockProvidersRepo.find.mockResolvedValue([{ id: 'tpp-2', tenantId: 'tenant-1' }]);

      await service.upsert('tenant-1', { contexto: ContextoNegocio.ROYALTY, metodoPagamento: MetodoPagamento.BOLETO, gatewayPrioridade1: 'tpp-2' });

      expect(mockRepo.update).toHaveBeenCalledWith('rule-1', expect.objectContaining({ gatewayPrioridade1: 'tpp-2' }));
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('monta a cadeia completa de até 4 prioridades', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockRepo.save.mockResolvedValue({ id: 'rule-2' });
      mockProvidersRepo.find.mockResolvedValue([
        { id: 'tpp-1', tenantId: null }, { id: 'tpp-2', tenantId: null }, { id: 'tpp-3', tenantId: null }, { id: 'tpp-4', tenantId: null },
      ]);

      await service.upsert(null, {
        contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX,
        gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: 'tpp-2', gatewayPrioridade3: 'tpp-3', gatewayPrioridade4: 'tpp-4',
      });

      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: null, gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: 'tpp-2', gatewayPrioridade3: 'tpp-3', gatewayPrioridade4: 'tpp-4',
      }));
    });

    // Certificação de produção (achado CRÍTICO real — redirecionamento de
    // pagamento entre tenants): upsert() precisa recusar um gatewayPrioridade
    // que não pertence ao tenant da regra (nem é de rede) — sem isso, uma
    // franquia apontava a própria cadeia de roteamento pro gateway de outra,
    // desviando pagamentos reais pra conta bancária alheia.
    describe('posse dos gateways referenciados (achado crítico)', () => {
      it('rejeita gatewayPrioridade1 que pertence a outro tenant', async () => {
        mockProvidersRepo.find.mockResolvedValue([{ id: 'tpp-de-outro-tenant', tenantId: 'tenant-2' }]);
        await expect(
          service.upsert('tenant-1', { contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX, gatewayPrioridade1: 'tpp-de-outro-tenant' }),
        ).rejects.toThrow(BadRequestException);
        expect(mockRepo.save).not.toHaveBeenCalled();
        expect(mockRepo.update).not.toHaveBeenCalled();
      });

      it('rejeita quando o gateway referenciado nem existe', async () => {
        mockProvidersRepo.find.mockResolvedValue([]);
        await expect(
          service.upsert('tenant-1', { contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX, gatewayPrioridade2: 'tpp-fantasma' }),
        ).rejects.toThrow(BadRequestException);
      });

      it('aceita um gateway de rede (tenantId null) em qualquer regra de tenant', async () => {
        mockRepo.findOne.mockResolvedValueOnce(null);
        mockRepo.save.mockResolvedValue({ id: 'rule-3' });
        mockProvidersRepo.find.mockResolvedValue([{ id: 'tpp-rede', tenantId: null }]);

        await expect(
          service.upsert('tenant-1', { contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX, gatewayPrioridade1: 'tpp-rede' }),
        ).resolves.toBeDefined();
      });
    });
  });

  describe('remove', () => {
    it('remove a regra do próprio tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'rule-1', tenantId: 'tenant-1' });
      await service.remove('rule-1', franqueadoA);
      expect(mockRepo.delete).toHaveBeenCalledWith('rule-1');
    });

    it('lança NotFoundException quando a regra não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.remove('rule-x', master)).rejects.toThrow(NotFoundException);
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });

    it('TD-A06 — franquia A NÃO pode remover regra da franquia B', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'rule-2', tenantId: 'tenant-2' });
      await expect(service.remove('rule-2', franqueadoA)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });

    it('TD-A06 — franquia NÃO pode remover regra global (tenantId null)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'rule-g', tenantId: null });
      await expect(service.remove('rule-g', franqueadoA)).rejects.toThrow(ForbiddenException);
    });

    it('TD-A06 — Master pode remover regra global', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'rule-g', tenantId: null });
      await service.remove('rule-g', master);
      expect(mockRepo.delete).toHaveBeenCalledWith('rule-g');
    });
  });
});
