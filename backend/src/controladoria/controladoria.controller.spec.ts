import { Test, TestingModule } from '@nestjs/testing';
import { ControladoriaController } from './controladoria.controller';
import { ControladoriaService } from './controladoria.service';
import { ControladoriaAggregationService } from './controladoria-aggregation.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = {
  listCentrosCusto: jest.fn(), createCentroCusto: jest.fn(), updateCentroCusto: jest.fn(), removeCentroCusto: jest.fn(),
  listLancamentos: jest.fn(), createLancamento: jest.fn(), updateLancamento: jest.fn(), removeLancamento: jest.fn(),
  listPeriodos: jest.fn(), fecharPeriodo: jest.fn(), reabrirPeriodo: jest.fn(),
  getConfiguracoes: jest.fn(), updateConfiguracoes: jest.fn(),
};
const mockAgg = { dre: jest.fn(), fluxoCaixa: jest.fn(), indicadores: jest.fn(), consolidacao: jest.fn(), reconciliacao: jest.fn() };
const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'user-1' };

describe('ControladoriaController (P8)', () => {
  let controller: ControladoriaController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ControladoriaController],
      providers: [
        { provide: ControladoriaService, useValue: mockSvc },
        { provide: ControladoriaAggregationService, useValue: mockAgg },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get(ControladoriaController);
    jest.clearAllMocks();
  });

  it('createCentroCusto usa o tenantId do próprio usuário quando nenhum é informado na query', async () => {
    mockSvc.createCentroCusto.mockResolvedValue({ id: 'cc-1' });
    await controller.createCentroCusto({ nome: 'Operações' } as any, tenantAdmin, undefined);
    expect(mockSvc.createCentroCusto).toHaveBeenCalledWith('tenant-A', { nome: 'Operações' }, tenantAdmin);
  });

  it('listLancamentos repassa tenantId, tipo e opções de período/paginação pro service', async () => {
    mockSvc.listLancamentos.mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 1000 } });
    const r = await controller.listLancamentos(tenantAdmin, 'tenant-A', 'DESPESA' as any, '2026-09', '2026-09', '1', '50');
    expect(mockSvc.listLancamentos).toHaveBeenCalledWith(tenantAdmin, 'tenant-A', 'DESPESA', { from: '2026-09', to: '2026-09', page: 1, limit: 50 });
    expect(r).toEqual({ success: true, data: [], meta: { total: 0, page: 1, limit: 1000 } });
  });

  it('removeLancamento delega pro service e retorna sucesso', async () => {
    const result = await controller.removeLancamento('lanc-1', tenantAdmin);
    expect(mockSvc.removeLancamento).toHaveBeenCalledWith('lanc-1', tenantAdmin);
    expect(result).toEqual({ success: true, message: 'Lançamento removido' });
  });
});
