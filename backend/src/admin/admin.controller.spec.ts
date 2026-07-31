import { Test, TestingModule } from '@nestjs/testing';
import { AdminController } from './admin.controller';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { CorridasService } from '../corridas/corridas.service';
import { PaymentsService } from '../payments/payments.service';
import { MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: null };
const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 't1' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 't2' };

const mockMoto = { findAll: jest.fn(), getStats: jest.fn() };
const mockPass = { findAll: jest.fn(), getStats: jest.fn() };
const mockCorr = { findAll: jest.fn(), getStats: jest.fn() };
const mockPayments = { getStats: jest.fn() };

describe('AdminController', () => {
  let controller: AdminController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        { provide: MotoristasService, useValue: mockMoto },
        { provide: PassageirosService, useValue: mockPass },
        { provide: CorridasService, useValue: mockCorr },
        { provide: PaymentsService, useValue: mockPayments },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<AdminController>(AdminController);
    jest.clearAllMocks();
  });

  describe('notifications', () => {
    it('busca motoristas PENDENTE (página 1, limite 5) e projeta apenas os campos usados pelo painel', async () => {
      mockMoto.findAll.mockResolvedValue({
        data: [{ id: 'm1', name: 'João', phone: '11999999999', city: 'SP', state: 'SP', cnhCategory: 'B', createdAt: '2026-01-01', outroCampo: 'ignorado' }],
        meta: { total: 3 },
      });

      const result = await controller.notifications(masterAdmin);

      expect(mockMoto.findAll).toHaveBeenCalledWith(undefined, undefined, MotoristaSatus.PENDENTE, 1, 5);
      expect(result).toEqual({
        success: true,
        data: {
          pendingDrivers: {
            count: 3,
            items: [{ id: 'm1', name: 'João', phone: '11999999999', city: 'SP', state: 'SP', cnhCategory: 'B', createdAt: '2026-01-01' }],
          },
        },
      });
    });

    // P7 (hardening): achado real — este endpoint não tinha @CurrentUser() nenhum,
    // TENANT_ADMIN (incluído em @Roles desta classe) via um resumo de motoristas
    // PENDENTE de toda a rede, não só da própria franquia.
    it('restringe TENANT_ADMIN ao próprio tenant', async () => {
      mockMoto.findAll.mockResolvedValue({ data: [], meta: { total: 0 } });
      await controller.notifications(tenantAdmin);
      expect(mockMoto.findAll).toHaveBeenCalledWith(undefined, 't1', MotoristaSatus.PENDENTE, 1, 5);
    });
  });

  describe('dashboard', () => {
    it('agrega estatísticas de motoristas/passageiros/corridas/financeiro em paralelo (Master usa tenantId da query)', async () => {
      mockMoto.getStats.mockResolvedValue({ total: 10 });
      mockPass.getStats.mockResolvedValue({ total: 20 });
      mockCorr.getStats.mockResolvedValue({ total: 30 });
      mockPayments.getStats.mockResolvedValue({ total: 40 });

      const result = await controller.dashboard(masterAdmin, 't1');

      expect(mockMoto.getStats).toHaveBeenCalledWith('t1');
      expect(mockPass.getStats).toHaveBeenCalledWith(masterAdmin, 't1');
      expect(mockCorr.getStats).toHaveBeenCalledWith('t1');
      expect(mockPayments.getStats).toHaveBeenCalledWith('t1');
      expect(result).toEqual({
        success: true,
        data: { drivers: { total: 10 }, passengers: { total: 20 }, rides: { total: 30 }, financial: { total: 40 } },
      });
    });

    it('TENANT_ADMIN sempre usa o próprio tenantId, mesmo pedindo outro na query — bug de vazamento de rede corrigido', async () => {
      mockMoto.getStats.mockResolvedValue({});
      mockPass.getStats.mockResolvedValue({});
      mockCorr.getStats.mockResolvedValue({});
      mockPayments.getStats.mockResolvedValue({});

      await controller.dashboard(otherTenantAdmin, undefined);

      expect(mockMoto.getStats).toHaveBeenCalledWith('t2');
    });
  });

  it('drivers repassa filtros e paginação numérica (já pré-escopado, passa undefined como requester)', async () => {
    mockMoto.findAll.mockResolvedValue({ data: [], meta: { total: 0 } });
    await controller.drivers(masterAdmin, 't1', MotoristaSatus.ATIVO, 2 as any, 10 as any);
    expect(mockMoto.findAll).toHaveBeenCalledWith(undefined, 't1', MotoristaSatus.ATIVO, 2, 10);
  });

  it('drivers restringe TENANT_ADMIN ao próprio tenant mesmo se omitir o parâmetro', async () => {
    mockMoto.findAll.mockResolvedValue({ data: [], meta: { total: 0 } });
    await controller.drivers(tenantAdmin, undefined, undefined, 1 as any, 20 as any);
    expect(mockMoto.findAll).toHaveBeenCalledWith(undefined, 't1', undefined, 1, 20);
  });

  it('passengers repassa requester/tenantId e paginação (sem filtro de status) — o próprio PassageirosService escopa por tenant', async () => {
    mockPass.findAll.mockResolvedValue({ data: [], meta: { total: 0 } });
    await controller.passengers(masterAdmin, 't1', 2 as any, 10 as any);
    expect(mockPass.findAll).toHaveBeenCalledWith(masterAdmin, 't1', undefined, 2, 10);
  });

  it('rides repassa tenantId/status/paginação (já pré-escopado, passa undefined como requester)', async () => {
    mockCorr.findAll.mockResolvedValue({ data: [], meta: { total: 0 } });
    await controller.rides(masterAdmin, 't1', 'EM_ANDAMENTO', 2 as any, 10 as any);
    expect(mockCorr.findAll).toHaveBeenCalledWith(undefined, 't1', undefined, undefined, 'EM_ANDAMENTO', 2, 10);
  });

  it('financial retorna as estatísticas financeiras envelopadas', async () => {
    mockPayments.getStats.mockResolvedValue({ total: 100 });
    await expect(controller.financial('t1')).resolves.toEqual({ success: true, data: { total: 100 } });
  });

  describe('reports', () => {
    it('agrega tudo e usa "global" quando tenantId não é informado', async () => {
      mockMoto.getStats.mockResolvedValue({ total: 1 });
      mockPass.getStats.mockResolvedValue({ total: 2 });
      mockCorr.getStats.mockResolvedValue({ total: 3 });
      mockPayments.getStats.mockResolvedValue({ total: 4 });

      const result = await controller.reports(masterAdmin, undefined);

      expect(result.success).toBe(true);
      expect(result.data.tenantId).toBe('global');
      expect(result.data.drivers).toEqual({ total: 1 });
      expect(typeof result.data.generatedAt).toBe('string');
    });

    it('usa o tenantId informado quando presente', async () => {
      mockMoto.getStats.mockResolvedValue({});
      mockPass.getStats.mockResolvedValue({});
      mockCorr.getStats.mockResolvedValue({});
      mockPayments.getStats.mockResolvedValue({});

      const result = await controller.reports(masterAdmin, 't1');

      expect(result.data.tenantId).toBe('t1');
    });
  });
});
