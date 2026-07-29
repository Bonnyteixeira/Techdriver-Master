import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { OperationalDashboardService } from './operational-dashboard.service';
import { Payment } from '../payments/entities/payment.entity';
import { Role } from '../roles/roles.enum';

const mockQuery = jest.fn();
const mockPaymentRepo = { manager: { query: mockQuery } };
const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };

describe('OperationalDashboardService', () => {
  let service: OperationalDashboardService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OperationalDashboardService,
        { provide: getRepositoryToken(Payment), useValue: mockPaymentRepo },
      ],
    }).compile();
    service = module.get(OperationalDashboardService);
    jest.clearAllMocks();
  });

  it('indicadores agrega saldo/saques/assinaturas/diárias/receita num único objeto', async () => {
    mockQuery
      .mockResolvedValueOnce([{ saldo_motoristas: '1000', saldo_franquia: '500', saldo_total: '1500' }])
      .mockResolvedValueOnce([{ pendentes_valor: '200', pendentes_count: '2', processados_valor: '800', processados_count: '5' }])
      .mockResolvedValueOnce([{ ativas: '10', inadimplentes: '3' }])
      .mockResolvedValueOnce([{ pagas_valor: '400', pagas_count: '8', pendentes_valor: '100', pendentes_count: '2' }])
      .mockResolvedValueOnce([{ receita_operacional: '5000', receita_franquia: '4000', receita_matriz: '1000' }]);

    const result = await service.indicadores(tenantAdmin);

    expect(result.saldoTotalOperacional).toBe(1500);
    expect(result.saquesPendentes).toEqual({ valor: 200, quantidade: 2 });
    expect(result.assinaturasAtivas).toBe(10);
    expect(result.assinaturasInadimplentes).toBe(3);
    expect(result.diariasPagas).toEqual({ valor: 400, quantidade: 8 });
    expect(result.receitaOperacional).toBe(5000);
    expect(result.receitaMatriz).toBe(1000);
  });

  it('series retorna 5 séries mapeadas', async () => {
    mockQuery.mockResolvedValue([{ data: '2026-07-01', valor: '10', quantidade: '1' }]);
    const result = await service.series(tenantAdmin);
    expect(Object.keys(result)).toEqual(['receitaPorPeriodo', 'saquesPorPeriodo', 'repassesPorPeriodo', 'assinaturasPorPeriodo', 'diariasPorPeriodo']);
    expect(result.receitaPorPeriodo[0]).toEqual({ data: '2026-07-01', valor: 10 });
  });
});
