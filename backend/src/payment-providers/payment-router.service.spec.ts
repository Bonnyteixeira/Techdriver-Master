import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NenhumGatewayConfiguradoError, PaymentRouterService } from './payment-router.service';
import { PaymentRoutingRule, ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { PaymentProviderRegistry } from './payment-provider.registry';

const mockRulesRepo = { findOne: jest.fn() };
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
    mockRulesRepo.findOne.mockResolvedValue(null);
    const result = await service.resolveChain('tenant-1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);
    expect(result).toEqual([]);
  });

  it('resolveChain cai pra regra global (tenantId null) quando o tenant não tem regra própria', async () => {
    mockRulesRepo.findOne
      .mockResolvedValueOnce(null) // regra do tenant: nenhuma
      .mockResolvedValueOnce({ id: 'rule-1', tenantId: null, contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX, gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: null, gatewayPrioridade3: null, gatewayPrioridade4: null });
    mockProvidersRepo.find.mockResolvedValue([{ id: 'tpp-1', tenantId: null, fornecedor: 'ASAAS', status: 'ATIVO', ambiente: 'Sandbox' }]);
    mockRegistry.get.mockReturnValue({ code: 'ASAAS' });

    const result = await service.resolveChain('tenant-1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);

    expect(result).toHaveLength(1);
    expect(result[0].adapter.code).toBe('ASAAS');
  });

  it('retorna vazio quando a regra existe mas não tem nenhum gateway de prioridade configurado', async () => {
    mockRulesRepo.findOne.mockResolvedValue({ id: 'rule-1', gatewayPrioridade1: null, gatewayPrioridade2: null, gatewayPrioridade3: null, gatewayPrioridade4: null });
    const result = await service.resolveChain('tenant-1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);
    expect(result).toEqual([]);
    expect(mockProvidersRepo.find).not.toHaveBeenCalled();
  });

  it('pula provedores inativos e sem adapter implementado, mantendo a ordem de prioridade 1→4', async () => {
    mockRulesRepo.findOne.mockResolvedValue({
      id: 'r1', gatewayPrioridade1: 'tpp-inativo', gatewayPrioridade2: 'tpp-sem-adapter', gatewayPrioridade3: 'tpp-ok', gatewayPrioridade4: null,
    });
    mockProvidersRepo.find.mockResolvedValue([
      { id: 'tpp-inativo', tenantId: 'tenant-1', fornecedor: 'ASAAS', status: 'INATIVO' },
      { id: 'tpp-sem-adapter', tenantId: 'tenant-1', fornecedor: 'STRIPE', status: 'ATIVO' },
      { id: 'tpp-ok', tenantId: 'tenant-1', fornecedor: 'MERCADO_PAGO', status: 'ATIVO', ambiente: 'Produção' },
    ]);
    mockRegistry.get.mockImplementation((code: string) => (code === 'MERCADO_PAGO' ? { code: 'MERCADO_PAGO' } : undefined));

    const result = await service.resolveChain('tenant-1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);

    expect(result).toHaveLength(1);
    expect(result[0].tenantPaymentProvider.id).toBe('tpp-ok');
  });

  it('monta a cadeia completa respeitando a ordem 1→2→3→4 quando todos estão ativos', async () => {
    mockRulesRepo.findOne.mockResolvedValue({
      id: 'r1', gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: 'tpp-2', gatewayPrioridade3: 'tpp-3', gatewayPrioridade4: 'tpp-4',
    });
    mockProvidersRepo.find.mockResolvedValue([
      { id: 'tpp-4', tenantId: 'tenant-1', fornecedor: 'EFI', status: 'ATIVO' },
      { id: 'tpp-2', tenantId: null, fornecedor: 'PAGARME', status: 'ATIVO' },
      { id: 'tpp-1', tenantId: 'tenant-1', fornecedor: 'MERCADO_PAGO', status: 'ATIVO' },
      { id: 'tpp-3', tenantId: 'tenant-1', fornecedor: 'PAGBANK', status: 'ATIVO' },
    ]);
    mockRegistry.get.mockImplementation((code: string) => ({ code }));

    const result = await service.resolveChain('tenant-1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);

    expect(result.map((c) => c.tenantPaymentProvider.id)).toEqual(['tpp-1', 'tpp-2', 'tpp-3', 'tpp-4']);
  });

  it('findProviderById delega ao repositório', async () => {
    mockProvidersRepo.findOne.mockResolvedValue({ id: 'tpp-1' });
    const result = await service.findProviderById('tpp-1');
    expect(result).toEqual({ id: 'tpp-1' });
  });

  // Certificação de produção (achado CRÍTICO real — redirecionamento de
  // pagamento entre tenants): resolveChain() nunca pode montar a cadeia com
  // um TenantPaymentProvider de OUTRO tenant, mesmo que a regra persistida já
  // aponte pra ele (defesa em profundidade — upsert() também valida isso na
  // escrita, ver payment-routing-rules.service.spec.ts).
  describe('isolamento multi-tenant do gateway resolvido (achado crítico)', () => {
    it('ignora um gatewayPrioridade que pertence a outro tenant, mesmo com status ATIVO', async () => {
      mockRulesRepo.findOne.mockResolvedValue({
        id: 'r1', gatewayPrioridade1: 'tpp-de-outro-tenant', gatewayPrioridade2: null, gatewayPrioridade3: null, gatewayPrioridade4: null,
      });
      mockProvidersRepo.find.mockResolvedValue([
        { id: 'tpp-de-outro-tenant', tenantId: 'tenant-B', fornecedor: 'ASAAS', status: 'ATIVO' },
      ]);
      mockRegistry.get.mockReturnValue({ code: 'ASAAS' });

      const result = await service.resolveChain('tenant-A', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);

      expect(result).toEqual([]);
    });

    it('gateway de rede (tenantId null) continua liberado pra qualquer tenant', async () => {
      mockRulesRepo.findOne.mockResolvedValue({
        id: 'r1', gatewayPrioridade1: 'tpp-rede', gatewayPrioridade2: null, gatewayPrioridade3: null, gatewayPrioridade4: null,
      });
      mockProvidersRepo.find.mockResolvedValue([
        { id: 'tpp-rede', tenantId: null, fornecedor: 'ASAAS', status: 'ATIVO' },
      ]);
      mockRegistry.get.mockReturnValue({ code: 'ASAAS' });

      const result = await service.resolveChain('tenant-A', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);

      expect(result).toHaveLength(1);
    });
  });
});

describe('PaymentRouterService — Etapa 2 (CAP-01, CAP-13, MEN-02, RN-049)', () => {
  let service: PaymentRouterService;
  const capacidades = (over: Record<string, boolean> = {}) => ({
    pix: true, boleto: true, tokenizacaoCliente: false, cartaoSalvo: false, preAutorizacao: false,
    capturaParcial: false, estornoParcial: false, webhookAssinado: false, idempotencia: false, expiracaoPixMinutos: false, ...over,
  });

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

  it('CAP-13 — BOLETO em CORRIDA é recusado explicitamente (D3)', async () => {
    await expect(service.resolveChain('t1', ContextoNegocio.CORRIDA, MetodoPagamento.BOLETO)).rejects.toThrow(/BOLETO não é aceito no contexto CORRIDA/);
    expect(mockRulesRepo.findOne).not.toHaveBeenCalled();
  });

  it('CAP-13 — MENSALIDADE aceita BOLETO e PIX, recusa cartão', async () => {
    mockRulesRepo.findOne.mockResolvedValue(null);
    await expect(service.resolveChain('t1', ContextoNegocio.MENSALIDADE, MetodoPagamento.BOLETO)).resolves.toEqual([]);
    await expect(service.resolveChain('t1', ContextoNegocio.MENSALIDADE, MetodoPagamento.PIX)).resolves.toEqual([]);
    await expect(service.resolveChain('t1', ContextoNegocio.MENSALIDADE, MetodoPagamento.CARTAO_CREDITO)).rejects.toThrow(/não é aceito/);
  });

  it('MEN-02 — sem regra, resolverCadeiaObrigatoria lança "nenhum gateway configurado para <contexto>/<método>"', async () => {
    mockRulesRepo.findOne.mockResolvedValue(null);
    const err = await service.resolverCadeiaObrigatoria('t1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX).catch((e) => e);
    expect(err).toBeInstanceOf(NenhumGatewayConfiguradoError);
    expect(err.message).toBe('Nenhum gateway configurado para CORRIDA/PIX.');
  });

  it('CAP-01 — pula gateway sem a capacidade e recusa explicitamente se nenhum tiver', async () => {
    mockRulesRepo.findOne.mockResolvedValue({ id: 'r1', gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: 'tpp-2', gatewayPrioridade3: null, gatewayPrioridade4: null });
    mockProvidersRepo.find.mockResolvedValue([
      { id: 'tpp-1', tenantId: 't1', fornecedor: 'ASAAS', status: 'ATIVO', ambiente: 'Produção', nome: 'A' },
      { id: 'tpp-2', tenantId: 't1', fornecedor: 'STRIPE', status: 'ATIVO', ambiente: 'Produção', nome: 'S' },
    ]);
    mockRegistry.get.mockImplementation((code: string) => ({
      code, capacidades: () => capacidades(code === 'STRIPE' ? { preAutorizacao: true, cartaoSalvo: true } : {}),
    }));
    const cadeia = await service.resolverCadeiaObrigatoria('t1', ContextoNegocio.CORRIDA, MetodoPagamento.CARTAO_CREDITO, 'preAutorizacao');
    expect(cadeia.map((c) => c.adapter.code)).toEqual(['STRIPE']);

    mockRegistry.get.mockImplementation((code: string) => ({ code, capacidades: () => capacidades() }));
    await expect(service.resolverCadeiaObrigatoria('t1', ContextoNegocio.CORRIDA, MetodoPagamento.CARTAO_CREDITO, 'preAutorizacao'))
      .rejects.toThrow(/nenhum gateway da cadeia \(ASAAS, STRIPE\) oferece "preAutorizacao"/);
  });

  it('RN-049 — em produção, gateway Sandbox/credencial de teste é pulado (salvo PAGAMENTOS_PERMITIR_SANDBOX)', async () => {
    const env = { ...process.env };
    process.env.NODE_ENV = 'production';
    delete process.env.PAGAMENTOS_PERMITIR_SANDBOX;
    try {
      mockRulesRepo.findOne.mockResolvedValue({ id: 'r1', gatewayPrioridade1: 'tpp-1', gatewayPrioridade2: 'tpp-2', gatewayPrioridade3: 'tpp-3', gatewayPrioridade4: null });
      mockProvidersRepo.find.mockResolvedValue([
        { id: 'tpp-1', tenantId: 't1', fornecedor: 'STRIPE', status: 'ATIVO', ambiente: 'Sandbox', nome: 'sandbox' },
        { id: 'tpp-2', tenantId: 't1', fornecedor: 'STRIPE', status: 'ATIVO', ambiente: 'Produção', secretKey: 'sk_test_123', nome: 'chave de teste' },
        { id: 'tpp-3', tenantId: 't1', fornecedor: 'STRIPE', status: 'ATIVO', ambiente: 'Produção', secretKey: 'sk_live_123', nome: 'real' },
      ]);
      mockRegistry.get.mockReturnValue({ code: 'STRIPE', capacidades: () => capacidades() });
      const cadeia = await service.resolveChain('t1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);
      expect(cadeia.map((c) => c.tenantPaymentProvider.id)).toEqual(['tpp-3']);

      process.env.PAGAMENTOS_PERMITIR_SANDBOX = 'true';
      const homolog = await service.resolveChain('t1', ContextoNegocio.CORRIDA, MetodoPagamento.PIX);
      expect(homolog).toHaveLength(3);
    } finally {
      process.env = env;
    }
  });
});
