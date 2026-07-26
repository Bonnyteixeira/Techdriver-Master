import { Test, TestingModule } from '@nestjs/testing';
import { CorporateController } from './corporate.controller';
import { CorporateService } from './corporate.service';
import { CorporateRequestStatus } from './entities/corporate-ride-request.entity';
import { CorporateRideStatus } from './entities/corporate-ride.entity';
import { CorporateInvoiceStatus } from './entities/corporate-invoice.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  listCompanies: jest.fn(), createCompany: jest.fn(), updateCompany: jest.fn(), removeCompany: jest.fn(),
  listContracts: jest.fn(), createContract: jest.fn(), updateContract: jest.fn(), removeContract: jest.fn(),
  listCostCenters: jest.fn(), createCostCenter: jest.fn(), updateCostCenter: jest.fn(), removeCostCenter: jest.fn(),
  listEmployees: jest.fn(), createEmployee: jest.fn(), updateEmployee: jest.fn(), removeEmployee: jest.fn(),
  getUsageRule: jest.fn(), updateUsageRule: jest.fn(),
  listRequests: jest.fn(), createRequest: jest.fn(), updateRequestStatus: jest.fn(),
  listRides: jest.fn(), createRide: jest.fn(), updateRideStatus: jest.fn(),
  listInvoices: jest.fn(), createInvoice: jest.fn(), updateInvoiceStatus: jest.fn(),
};

describe('CorporateController', () => {
  let controller: CorporateController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CorporateController],
      providers: [{ provide: CorporateService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<CorporateController>(CorporateController);
    Object.values(mockSvc).forEach((fn) => fn.mockReset());
  });

  // Empresas/Contratos/Centros de Custo/Funcionários seguem o mesmo padrão
  // list/create/update/remove com mensagens próprias — testados em tabela.
  const groups = [
    { label: 'Empresas', list: () => controller.listCompanies('t1'), create: (d: any, u?: string) => controller.createCompany('t1', d, u), update: (id: string, d: any, u?: string) => controller.updateCompany(id, d, u), remove: (id: string, u?: string) => controller.removeCompany(id, u), listFn: 'listCompanies', createFn: 'createCompany', updateFn: 'updateCompany', removeFn: 'removeCompany', createMsg: 'Empresa criada com sucesso', updateMsg: 'Empresa atualizada', removeMsg: 'Empresa removida' },
    { label: 'Contratos', list: () => controller.listContracts('t1'), create: (d: any, u?: string) => controller.createContract('t1', d, u), update: (id: string, d: any, u?: string) => controller.updateContract(id, d, u), remove: (id: string, u?: string) => controller.removeContract(id, u), listFn: 'listContracts', createFn: 'createContract', updateFn: 'updateContract', removeFn: 'removeContract', createMsg: 'Contrato criado com sucesso', updateMsg: 'Contrato atualizado', removeMsg: 'Contrato removido' },
    { label: 'Centros de Custo', list: () => controller.listCostCenters('t1'), create: (d: any, u?: string) => controller.createCostCenter('t1', d, u), update: (id: string, d: any, u?: string) => controller.updateCostCenter(id, d, u), remove: (id: string, u?: string) => controller.removeCostCenter(id, u), listFn: 'listCostCenters', createFn: 'createCostCenter', updateFn: 'updateCostCenter', removeFn: 'removeCostCenter', createMsg: 'Centro de custo criado com sucesso', updateMsg: 'Centro de custo atualizado', removeMsg: 'Centro de custo removido' },
    { label: 'Funcionários', list: () => controller.listEmployees('t1'), create: (d: any, u?: string) => controller.createEmployee('t1', d, u), update: (id: string, d: any, u?: string) => controller.updateEmployee(id, d, u), remove: (id: string, u?: string) => controller.removeEmployee(id, u), listFn: 'listEmployees', createFn: 'createEmployee', updateFn: 'updateEmployee', removeFn: 'removeEmployee', createMsg: 'Funcionário criado com sucesso', updateMsg: 'Funcionário atualizado', removeMsg: 'Funcionário removido' },
  ] as const;

  it.each(groups)('$label — list/create/update/remove delegam ao service correto', async (g) => {
    (mockSvc as any)[g.listFn].mockResolvedValue([{ id: 'x1' }]);
    await expect(g.list()).resolves.toEqual({ success: true, data: [{ id: 'x1' }] });
    expect((mockSvc as any)[g.listFn]).toHaveBeenCalledWith('t1');

    (mockSvc as any)[g.createFn].mockResolvedValue({ id: 'x1' });
    const created = await g.create({ nome: 'y' }, 'u1');
    expect((mockSvc as any)[g.createFn]).toHaveBeenCalledWith('t1', { nome: 'y' }, 'u1');
    expect(created).toEqual({ success: true, message: g.createMsg, data: { id: 'x1' } });

    (mockSvc as any)[g.updateFn].mockResolvedValue({ id: 'x1' });
    const updated = await g.update('x1', { nome: 'z' }, 'u1');
    expect((mockSvc as any)[g.updateFn]).toHaveBeenCalledWith('x1', { nome: 'z' }, 'u1');
    expect(updated).toEqual({ success: true, message: g.updateMsg, data: { id: 'x1' } });

    (mockSvc as any)[g.removeFn].mockResolvedValue(undefined);
    const removed = await g.remove('x1', 'u1');
    expect((mockSvc as any)[g.removeFn]).toHaveBeenCalledWith('x1', 'u1');
    expect(removed).toEqual({ success: true, message: g.removeMsg });
  });

  describe('regras de utilização', () => {
    it('getUsageRule repassa empresaId e tenantId', async () => {
      mockSvc.getUsageRule.mockResolvedValue({ permissoes: {} });
      const result = await controller.getUsageRule('emp1', 't1');
      expect(mockSvc.getUsageRule).toHaveBeenCalledWith('emp1', 't1');
      expect(result).toEqual({ success: true, data: { permissoes: {} } });
    });

    it('updateUsageRule desmonta o dto em tenantId/permissoes/restricoes', async () => {
      mockSvc.updateUsageRule.mockResolvedValue({ permissoes: { corridaMax: 5 } });

      const result = await controller.updateUsageRule('emp1', {
        tenantId: 't1', permissoes: { corridaMax: 5 } as any, restricoes: { horarioLimite: '22:00' } as any,
      }, 'u1');

      expect(mockSvc.updateUsageRule).toHaveBeenCalledWith('emp1', 't1', { corridaMax: 5 }, { horarioLimite: '22:00' }, 'u1');
      expect(result).toEqual({ success: true, message: 'Regras de utilização atualizadas', data: { permissoes: { corridaMax: 5 } } });
    });
  });

  describe('solicitações', () => {
    it('listRequests/createRequest delegam corretamente', async () => {
      mockSvc.listRequests.mockResolvedValue([{ id: 'req1' }]);
      await expect(controller.listRequests('t1')).resolves.toEqual({ success: true, data: [{ id: 'req1' }] });

      mockSvc.createRequest.mockResolvedValue({ id: 'req1' });
      const result = await controller.createRequest('t1', { origem: 'x' } as any, 'u1');
      expect(mockSvc.createRequest).toHaveBeenCalledWith('t1', { origem: 'x' }, 'u1');
      expect(result).toEqual({ success: true, message: 'Solicitação criada com sucesso', data: { id: 'req1' } });
    });

    it('updateRequestStatus atualiza o status da solicitação', async () => {
      mockSvc.updateRequestStatus.mockResolvedValue({ id: 'req1', status: CorporateRequestStatus.APROVADA });
      const result = await controller.updateRequestStatus('req1', CorporateRequestStatus.APROVADA, 'u1');
      expect(mockSvc.updateRequestStatus).toHaveBeenCalledWith('req1', CorporateRequestStatus.APROVADA, 'u1');
      expect(result).toEqual({ success: true, message: 'Status atualizado', data: { id: 'req1', status: CorporateRequestStatus.APROVADA } });
    });
  });

  describe('corridas corporativas', () => {
    it('listRides/createRide delegam corretamente', async () => {
      mockSvc.listRides.mockResolvedValue([{ id: 'ride1' }]);
      await expect(controller.listRides('t1')).resolves.toEqual({ success: true, data: [{ id: 'ride1' }] });

      mockSvc.createRide.mockResolvedValue({ id: 'ride1' });
      const result = await controller.createRide('t1', {} as any, 'u1');
      expect(result).toEqual({ success: true, message: 'Corrida corporativa registrada com sucesso', data: { id: 'ride1' } });
    });

    it('updateRideStatus atualiza o status da corrida', async () => {
      mockSvc.updateRideStatus.mockResolvedValue({ id: 'ride1', status: CorporateRideStatus.CONCLUIDA });
      const result = await controller.updateRideStatus('ride1', CorporateRideStatus.CONCLUIDA, 'u1');
      expect(mockSvc.updateRideStatus).toHaveBeenCalledWith('ride1', CorporateRideStatus.CONCLUIDA, 'u1');
      expect(result).toEqual({ success: true, message: 'Status atualizado', data: { id: 'ride1', status: CorporateRideStatus.CONCLUIDA } });
    });
  });

  describe('faturamento', () => {
    it('listInvoices/createInvoice delegam corretamente', async () => {
      mockSvc.listInvoices.mockResolvedValue([{ id: 'inv1' }]);
      await expect(controller.listInvoices('t1')).resolves.toEqual({ success: true, data: [{ id: 'inv1' }] });

      mockSvc.createInvoice.mockResolvedValue({ id: 'inv1' });
      const result = await controller.createInvoice('t1', {} as any, 'u1');
      expect(result).toEqual({ success: true, message: 'Fatura criada com sucesso', data: { id: 'inv1' } });
    });

    it('updateInvoiceStatus atualiza o status da fatura', async () => {
      mockSvc.updateInvoiceStatus.mockResolvedValue({ id: 'inv1', status: CorporateInvoiceStatus.PAGA });
      const result = await controller.updateInvoiceStatus('inv1', CorporateInvoiceStatus.PAGA, 'u1');
      expect(mockSvc.updateInvoiceStatus).toHaveBeenCalledWith('inv1', CorporateInvoiceStatus.PAGA, 'u1');
      expect(result).toEqual({ success: true, message: 'Status atualizado', data: { id: 'inv1', status: CorporateInvoiceStatus.PAGA } });
    });
  });
});
