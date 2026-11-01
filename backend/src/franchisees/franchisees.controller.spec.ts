import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { FranchiseesController } from './franchisees.controller';
import { FranchiseesService } from './franchisees.service';
import { TenantsService } from '../tenants/tenants.service';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';

const mockReadiness = { avaliar: jest.fn().mockResolvedValue({ tenantId: 'tenant-A', prontoPassageiro: true, prontoMotorista: false, itens: [] }) };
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

const mockTenantsSvc = {
  getActivationReadiness: jest.fn().mockResolvedValue({ ready: false, missing: ['x'], checks: {} }),
  markUnderReview: jest.fn().mockResolvedValue({ tenant: { id: 't1', status: 'EM_ANALISE' }, readiness: { ready: false, missing: ['x'], checks: {} } }),
};

describe('FranchiseesController', () => {
  let controller: FranchiseesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FranchiseesController],
      providers: [
        { provide: FranchiseesService, useValue: mockSvc },
        { provide: TenantsService, useValue: mockTenantsSvc },
        { provide: TenantReadinessService, useValue: mockReadiness },
      ],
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

  describe('activation-readiness / request-homologation (dinâmica de homologação)', () => {
    it('a franquia consulta o que falta pra entrar em operação (próprio tenant)', async () => {
      await expect(controller.activationReadiness('t1', tenantAdminT1)).resolves.toEqual({
        success: true, data: { ready: false, missing: ['x'], checks: {} },
      });
      expect(mockTenantsSvc.getActivationReadiness).toHaveBeenCalledWith('t1');
    });

    it('nega consulta de prontidão de outra franquia', async () => {
      await expect(controller.activationReadiness('t1', tenantAdminT2)).rejects.toThrow(ForbiddenException);
    });

    it('solicita homologação do próprio tenant e devolve o checklist', async () => {
      const r = await controller.requestHomologation('t1', { ...tenantAdminT1, sub: 'u1' } as any);
      expect(r.success).toBe(true);
      expect(mockTenantsSvc.markUnderReview).toHaveBeenCalledWith('t1', 'u1');
    });

    it('nega solicitar homologação de outra franquia', async () => {
      await expect(controller.requestHomologation('t1', { ...franqueadoT2, sub: 'u2' } as any)).rejects.toThrow(ForbiddenException);
      expect(mockTenantsSvc.markUnderReview).not.toHaveBeenCalled();
    });
  });

  // RN-036 — prontidão para produção exposta ao portal da franquia.
  describe('production-readiness (RN-036)', () => {
    it('TENANT_ADMIN vê a do próprio tenant', async () => {
      const r = await controller.productionReadiness('tenant-A', { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' } as any);
      expect(r.data.prontoMotorista).toBe(false);
      expect(mockReadiness.avaliar).toHaveBeenCalledWith('tenant-A');
    });
    it('TENANT_ADMIN de outra franquia → 403', async () => {
      await expect(controller.productionReadiness('tenant-B', { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' } as any)).rejects.toThrow('outra franquia');
    });
  });
});
