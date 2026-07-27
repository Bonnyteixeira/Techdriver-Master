import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { FranchiseesController } from './franchisees.controller';
import { FranchiseesService } from './franchisees.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const franqueadoT1 = { role: Role.FRANCHISEE, tenantId: 't1' };
const franqueadoT2 = { role: Role.FRANCHISEE, tenantId: 't2' };
// TENANT_ADMIN é o admin operacional real criado pelo wizard de franquias — precisa
// do mesmo acesso (e da mesma restrição de tenant) que FRANCHISEE no portal.
const tenantAdminT1 = { role: Role.TENANT_ADMIN, tenantId: 't1' };
const tenantAdminT2 = { role: Role.TENANT_ADMIN, tenantId: 't2' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: null };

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

  describe('getPortalDashboard', () => {
    it('retorna o resumo do portal do franqueado (mesmo tenant)', async () => {
      mockSvc.getPortalDashboard.mockResolvedValue({ corridas: 100 });
      await expect(controller.getPortalDashboard('t1', franqueadoT1)).resolves.toEqual({ success: true, data: { corridas: 100 } });
    });

    it('nega acesso de um franqueado ao portal de outra franquia — vazamento corrigido', async () => {
      await expect(controller.getPortalDashboard('t1', franqueadoT2)).rejects.toThrow(ForbiddenException);
      expect(mockSvc.getPortalDashboard).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN acessa o portal de qualquer franquia', async () => {
      mockSvc.getPortalDashboard.mockResolvedValue({ corridas: 5 });
      await expect(controller.getPortalDashboard('t1', masterAdmin)).resolves.toEqual({ success: true, data: { corridas: 5 } });
    });

    it('TENANT_ADMIN (admin real criado pelo wizard) acessa o portal do próprio tenant', async () => {
      mockSvc.getPortalDashboard.mockResolvedValue({ corridas: 100 });
      await expect(controller.getPortalDashboard('t1', tenantAdminT1)).resolves.toEqual({ success: true, data: { corridas: 100 } });
    });

    it('nega TENANT_ADMIN de uma franquia acessando o portal de outra', async () => {
      await expect(controller.getPortalDashboard('t1', tenantAdminT2)).rejects.toThrow(ForbiddenException);
      expect(mockSvc.getPortalDashboard).not.toHaveBeenCalled();
    });
  });

  describe('getFinancialSummary', () => {
    it('converte month/year para número quando informados', async () => {
      mockSvc.getFinancialSummary.mockResolvedValue({ total: 1000 });
      await controller.getFinancialSummary('t1', franqueadoT1, '6', '2026');
      expect(mockSvc.getFinancialSummary).toHaveBeenCalledWith('t1', 6, 2026);
    });

    it('repassa undefined quando month/year não são informados', async () => {
      mockSvc.getFinancialSummary.mockResolvedValue({});
      await controller.getFinancialSummary('t1', franqueadoT1);
      expect(mockSvc.getFinancialSummary).toHaveBeenCalledWith('t1', undefined, undefined);
    });

    it('nega financeiro de outra franquia', async () => {
      await expect(controller.getFinancialSummary('t1', franqueadoT2)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getRoyaltyHistory', () => {
    it('retorna o histórico do franqueado (mesmo tenant)', async () => {
      mockSvc.getRoyaltyHistory.mockResolvedValue([{ mes: '2026-06' }]);
      await expect(controller.getRoyaltyHistory('t1', franqueadoT1)).resolves.toEqual({ success: true, data: [{ mes: '2026-06' }] });
    });

    it('nega histórico de royalty de outra franquia', async () => {
      await expect(controller.getRoyaltyHistory('t1', franqueadoT2)).rejects.toThrow(ForbiddenException);
    });
  });
});
