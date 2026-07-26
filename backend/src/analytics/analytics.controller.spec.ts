import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { Role } from '../roles/roles.enum';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  getExecutivo: jest.fn(),
  getOperacional: jest.fn(),
  getFinanceiroReal: jest.fn(),
  getCorridasReal: jest.fn(),
  getMotoristas: jest.fn(),
  getPassageiros: jest.fn(),
  getFranquias: jest.fn(),
  getComparativos: jest.fn(),
};

describe('AnalyticsController', () => {
  let controller: AnalyticsController;
  const matriz = { role: Role.MASTER_ADMIN, tenantId: null };
  const franquia = { role: Role.TENANT_ADMIN, tenantId: 't-propria' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AnalyticsController],
      providers: [{ provide: AnalyticsService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .compile();

    controller = module.get<AnalyticsController>(AnalyticsController);
    jest.clearAllMocks();
  });

  describe('executivo — resolução de escopo', () => {
    it('Matriz sem query vê a rede inteira (isMaster=true)', async () => {
      mockSvc.getExecutivo.mockResolvedValue({});
      await controller.executivo(matriz, undefined);
      expect(mockSvc.getExecutivo).toHaveBeenCalledWith(undefined, true);
    });

    it('franquia sempre usa o próprio tenantId (isMaster=false)', async () => {
      mockSvc.getExecutivo.mockResolvedValue({});
      await controller.executivo(franquia, 'outro-tenant');
      expect(mockSvc.getExecutivo).toHaveBeenCalledWith('t-propria', false);
    });
  });

  it('operacional/financeiro/corridas/motoristas/passageiros delegam com o tenantId resolvido', async () => {
    mockSvc.getOperacional.mockResolvedValue({});
    await controller.operacional(franquia, undefined);
    expect(mockSvc.getOperacional).toHaveBeenCalledWith('t-propria');

    mockSvc.getFinanceiroReal.mockResolvedValue({});
    await controller.financeiro(franquia, undefined);
    expect(mockSvc.getFinanceiroReal).toHaveBeenCalledWith('t-propria');

    mockSvc.getCorridasReal.mockResolvedValue({});
    await controller.corridas(franquia, undefined);
    expect(mockSvc.getCorridasReal).toHaveBeenCalledWith('t-propria');

    mockSvc.getMotoristas.mockResolvedValue({});
    await controller.motoristas(franquia, undefined);
    expect(mockSvc.getMotoristas).toHaveBeenCalledWith('t-propria');

    mockSvc.getPassageiros.mockResolvedValue({});
    await controller.passageiros(franquia, undefined);
    expect(mockSvc.getPassageiros).toHaveBeenCalledWith('t-propria');
  });

  describe('franquias — exclusivo de Matriz', () => {
    it('retorna os dados reais para Matriz', async () => {
      mockSvc.getFranquias.mockResolvedValue({ franquiasAtivas: 5 });
      const result = await controller.franquias(matriz);
      expect(mockSvc.getFranquias).toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: { franquiasAtivas: 5 } });
    });

    it('retorna estrutura zerada (sem erro) para franquia', async () => {
      const result = await controller.franquias(franquia);
      expect(mockSvc.getFranquias).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        data: { franquiasAtivas: 0, receitaPorFranquia: [], corridasPorFranquia: [], motoristasPorFranquia: [], passageirosPorFranquia: [] },
      });
    });
  });

  describe('comparativos — exclusivo de Matriz', () => {
    it('retorna os dados reais para Matriz', async () => {
      mockSvc.getComparativos.mockResolvedValue([{ mes: '2026-06' }]);
      const result = await controller.comparativos(matriz);
      expect(result).toEqual({ success: true, data: [{ mes: '2026-06' }] });
    });

    it('retorna lista vazia para franquia', async () => {
      const result = await controller.comparativos(franquia);
      expect(mockSvc.getComparativos).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: [] });
    });
  });
});
