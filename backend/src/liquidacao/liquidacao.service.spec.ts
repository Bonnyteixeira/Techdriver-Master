import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { LiquidacaoService } from './liquidacao.service';
import { Payment } from '../payments/entities/payment.entity';
import { Role } from '../roles/roles.enum';

const mockQuery = jest.fn();
const mockPaymentRepo = { manager: { query: mockQuery } };

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: null };

describe('LiquidacaoService', () => {
  let service: LiquidacaoService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LiquidacaoService,
        { provide: getRepositoryToken(Payment), useValue: mockPaymentRepo },
      ],
    }).compile();

    service = module.get(LiquidacaoService);
    jest.clearAllMocks();
    mockQuery.mockResolvedValue([{ total: '0', quantidade: '0', valor: '0' }]);
  });

  it('agrega os 6 indicadores do período escopado por tenant', async () => {
    mockQuery
      .mockResolvedValueOnce([{ total: '1000' }])   // receita
      .mockResolvedValueOnce([{ total: '700' }])    // repasses
      .mockResolvedValueOnce([{ total: '100' }])    // saques
      .mockResolvedValueOnce([{ total: '50' }])     // royalties
      .mockResolvedValueOnce([{ quantidade: '3', valor: '270' }]) // assinaturas
      .mockResolvedValueOnce([{ total: '80' }]);    // diárias

    const result = await service.gerarRelatorio(tenantAdmin, 'mensal', '2026-07-15');

    expect(result.receita).toBe(1000);
    expect(result.repasses).toBe(700);
    expect(result.saques).toBe(100);
    expect(result.royalties).toBe(50);
    expect(result.assinaturas).toEqual({ quantidade: 3, valor: 270 });
    expect(result.diarias).toBe(80);
    expect(result.periodo).toBe('mensal');
  });

  it('calcula o intervalo mensal corretamente (1º dia até 1º dia do mês seguinte)', async () => {
    const result = await service.gerarRelatorio(tenantAdmin, 'mensal', '2026-07-15');
    expect(new Date(result.inicio).getUTCDate()).toBe(1);
    expect(new Date(result.inicio).getUTCMonth()).toBe(6); // julho = índice 6
    expect(new Date(result.fim).getUTCMonth()).toBe(7); // agosto
  });

  it('calcula o intervalo diário como um único dia', async () => {
    const result = await service.gerarRelatorio(tenantAdmin, 'diario', '2026-07-15');
    const inicio = new Date(result.inicio);
    const fim = new Date(result.fim);
    expect((fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)).toBe(1);
  });

  it('escopa a query pelo tenant do requester não-master', async () => {
    await service.gerarRelatorio(tenantAdmin, 'diario', '2026-07-15');
    const [, params] = mockQuery.mock.calls[0];
    expect(params[2]).toBe('tenant-A');
  });

  it('MASTER_ADMIN sem tenantId vê a rede inteira (param null)', async () => {
    await service.gerarRelatorio(masterAdmin, 'diario', '2026-07-15');
    const [, params] = mockQuery.mock.calls[0];
    expect(params[2]).toBeNull();
  });
});
