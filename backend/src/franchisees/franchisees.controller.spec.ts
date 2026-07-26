import { Test, TestingModule } from '@nestjs/testing';
import { FranchiseesController } from './franchisees.controller';
import { FranchiseesService } from './franchisees.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  findByTenant: jest.fn(),
  configure: jest.fn(),
  calculate: jest.fn(),
  getPortalDashboard: jest.fn(),
  getFinancialSummary: jest.fn(),
  getRoyaltyHistory: jest.fn(),
};

describe('FranchiseesController', () => {
  let controller: FranchiseesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FranchiseesController],
      providers: [{ provide: FranchiseesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<FranchiseesController>(FranchiseesController);
    jest.clearAllMocks();
  });

  it('getRoyalty retorna a configuração do tenant', async () => {
    mockSvc.findByTenant.mockResolvedValue({ percentual: 5 });
    await expect(controller.getRoyalty('t1')).resolves.toEqual({ success: true, data: { percentual: 5 } });
  });

  it('configureRoyalty repassa tenantId, userId e dto', async () => {
    const dto = { percentual: 8 } as any;
    mockSvc.configure.mockResolvedValue({ tenantId: 't1', ...dto });
    const result = await controller.configureRoyalty('t1', 'u1', dto);
    expect(mockSvc.configure).toHaveBeenCalledWith('t1', 'u1', dto);
    expect(result).toEqual({ success: true, message: 'Royalty configurado com sucesso', data: { tenantId: 't1', ...dto } });
  });

  it('calculateRoyalty repassa apenas o faturamento do dto', async () => {
    mockSvc.calculate.mockResolvedValue({ valorRoyalty: 500 });
    const result = await controller.calculateRoyalty('t1', { faturamento: 10000 });
    expect(mockSvc.calculate).toHaveBeenCalledWith('t1', 10000);
    expect(result).toEqual({ success: true, data: { valorRoyalty: 500 } });
  });

  it('getPortalDashboard retorna o resumo do portal do franqueado', async () => {
    mockSvc.getPortalDashboard.mockResolvedValue({ corridas: 100 });
    await expect(controller.getPortalDashboard('t1')).resolves.toEqual({ success: true, data: { corridas: 100 } });
  });

  describe('getFinancialSummary', () => {
    it('converte month/year para número quando informados', async () => {
      mockSvc.getFinancialSummary.mockResolvedValue({ total: 1000 });
      await controller.getFinancialSummary('t1', '6', '2026');
      expect(mockSvc.getFinancialSummary).toHaveBeenCalledWith('t1', 6, 2026);
    });

    it('repassa undefined quando month/year não são informados', async () => {
      mockSvc.getFinancialSummary.mockResolvedValue({});
      await controller.getFinancialSummary('t1');
      expect(mockSvc.getFinancialSummary).toHaveBeenCalledWith('t1', undefined, undefined);
    });
  });

  it('getRoyaltyHistory retorna o histórico do franqueado', async () => {
    mockSvc.getRoyaltyHistory.mockResolvedValue([{ mes: '2026-06' }]);
    await expect(controller.getRoyaltyHistory('t1')).resolves.toEqual({ success: true, data: [{ mes: '2026-06' }] });
  });
});
