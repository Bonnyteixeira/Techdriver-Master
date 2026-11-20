import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Test, TestingModule } from '@nestjs/testing';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { Role } from '../roles/roles.enum';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  getExecutivo: jest.fn(),
  getEvolucaoRede: jest.fn(),
  getCorridasPorGranularidade: jest.fn(),
  getReceitaPorGranularidade: jest.fn(),
  getCategoriasMaisUtilizadas: jest.fn(),
  getRankingFranquias: jest.fn(),
  getCrescimentoRede: jest.fn(),
  getResumoFinanceiro: jest.fn(),
  getAlertas: jest.fn(),
  getAtividades: jest.fn(),
};

describe('DashboardController', () => {
  let controller: DashboardController;
  const matriz = { role: Role.MASTER_ADMIN, tenantId: null };
  const franquia = { role: Role.TENANT_ADMIN, tenantId: 't-propria' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [{ provide: DashboardService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<DashboardController>(DashboardController);
    jest.clearAllMocks();
  });

  describe('executivo — resolução de escopo', () => {
    it('Matriz sem ?tenantId= vê a rede inteira (isMaster=true)', async () => {
      mockSvc.getExecutivo.mockResolvedValue({});
      await controller.executivo(matriz, undefined);
      expect(mockSvc.getExecutivo).toHaveBeenCalledWith(undefined, true);
    });

    it('Matriz com ?tenantId= inspeciona uma franquia específica (isMaster=false)', async () => {
      mockSvc.getExecutivo.mockResolvedValue({});
      await controller.executivo(matriz, 't-alvo');
      expect(mockSvc.getExecutivo).toHaveBeenCalledWith('t-alvo', false);
    });

    it('franquia sempre usa o próprio tenantId, ignorando ?tenantId= de fora', async () => {
      mockSvc.getExecutivo.mockResolvedValue({});
      await controller.executivo(franquia, 'outro-tenant');
      expect(mockSvc.getExecutivo).toHaveBeenCalledWith('t-propria', false);
    });
  });

  it('evolucao usa "7D" como padrão de período', async () => {
    mockSvc.getEvolucaoRede.mockResolvedValue([]);
    await controller.evolucao(franquia, undefined, undefined);
    expect(mockSvc.getEvolucaoRede).toHaveBeenCalledWith('t-propria', false, '7D');
  });

  it('corridas usa "DIA" como padrão de granularidade', async () => {
    mockSvc.getCorridasPorGranularidade.mockResolvedValue([]);
    await controller.corridas(franquia, undefined, undefined);
    expect(mockSvc.getCorridasPorGranularidade).toHaveBeenCalledWith('t-propria', 'DIA');
  });

  it('receita usa "DIARIA" como padrão de granularidade', async () => {
    mockSvc.getReceitaPorGranularidade.mockResolvedValue([]);
    await controller.receita(franquia, undefined, undefined);
    expect(mockSvc.getReceitaPorGranularidade).toHaveBeenCalledWith('t-propria', 'DIARIA');
  });

  it('coage granularidade/período inválidos para o default (não cai num ramo inesperado)', async () => {
    mockSvc.getCorridasPorGranularidade.mockResolvedValue([]);
    mockSvc.getReceitaPorGranularidade.mockResolvedValue([]);
    mockSvc.getEvolucaoRede.mockResolvedValue([]);
    await controller.corridas(franquia, undefined, 'DIA?tenantId=x' as any);
    await controller.receita(franquia, undefined, 'lixo' as any);
    await controller.evolucao(franquia, undefined, '999X' as any);
    expect(mockSvc.getCorridasPorGranularidade).toHaveBeenCalledWith('t-propria', 'DIA');
    expect(mockSvc.getReceitaPorGranularidade).toHaveBeenCalledWith('t-propria', 'DIARIA');
    expect(mockSvc.getEvolucaoRede).toHaveBeenCalledWith('t-propria', false, '7D');
  });

  it('categorias delega com o tenantId resolvido e os filtros normalizados', async () => {
    mockSvc.getCategoriasMaisUtilizadas.mockResolvedValue([]);
    await controller.categorias(matriz, 't-alvo', '30D', ' São Paulo ', 'FRANQUIA');
    expect(mockSvc.getCategoriasMaisUtilizadas).toHaveBeenCalledWith('t-alvo', {
      periodo: '30D', cidade: 'São Paulo', modelo: 'FRANQUIA',
    });
  });

  it('categorias coage período/modelo inválidos e omite cidade vazia', async () => {
    mockSvc.getCategoriasMaisUtilizadas.mockResolvedValue([]);
    await controller.categorias(matriz, undefined, 'lixo', '  ', 'ZZZ');
    expect(mockSvc.getCategoriasMaisUtilizadas).toHaveBeenCalledWith(undefined, {
      periodo: '7D', cidade: undefined, modelo: undefined,
    });
  });

  describe('rankingFranquias', () => {
    it('retorna o ranking real para Matriz', async () => {
      mockSvc.getRankingFranquias.mockResolvedValue([{ tenantId: 't1' }]);
      const result = await controller.rankingFranquias(matriz, 'CRESCIMENTO');
      expect(mockSvc.getRankingFranquias).toHaveBeenCalledWith('CRESCIMENTO');
      expect(result).toEqual({ success: true, data: [{ tenantId: 't1' }] });
    });

    it('retorna lista vazia (sem erro) para franquia', async () => {
      const result = await controller.rankingFranquias(franquia, 'RECEITA');
      expect(mockSvc.getRankingFranquias).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: [] });
    });
  });

  it('crescimento delega com o tenantId resolvido', async () => {
    mockSvc.getCrescimentoRede.mockResolvedValue({});
    await controller.crescimento(franquia, undefined);
    expect(mockSvc.getCrescimentoRede).toHaveBeenCalledWith('t-propria');
  });

  it('resumoFinanceiro delega com o tenantId resolvido', async () => {
    mockSvc.getResumoFinanceiro.mockResolvedValue({});
    await controller.resumoFinanceiro(franquia, undefined);
    expect(mockSvc.getResumoFinanceiro).toHaveBeenCalledWith('t-propria');
  });

  describe('alertas', () => {
    it('busca o ranking primeiro quando isMaster=true e repassa para getAlertas', async () => {
      mockSvc.getRankingFranquias.mockResolvedValue([{ tenantId: 't1' }]);
      mockSvc.getAlertas.mockResolvedValue([]);

      await controller.alertas(matriz, undefined);

      expect(mockSvc.getRankingFranquias).toHaveBeenCalledWith('RECEITA');
      expect(mockSvc.getAlertas).toHaveBeenCalledWith(undefined, true, [{ tenantId: 't1' }]);
    });

    it('não busca ranking quando não é Matriz (isMaster=false)', async () => {
      mockSvc.getAlertas.mockResolvedValue([]);

      await controller.alertas(franquia, undefined);

      expect(mockSvc.getRankingFranquias).not.toHaveBeenCalled();
      expect(mockSvc.getAlertas).toHaveBeenCalledWith('t-propria', false, undefined);
    });
  });

  it('atividades delega com tenantId e isMaster resolvidos', async () => {
    mockSvc.getAtividades.mockResolvedValue([]);
    await controller.atividades(matriz, undefined);
    expect(mockSvc.getAtividades).toHaveBeenCalledWith(undefined, true, undefined, undefined);
  });

  it('atividades repassa dataInicial/dataFinal parseadas como Date', async () => {
    mockSvc.getAtividades.mockResolvedValue([]);
    await controller.atividades(matriz, undefined, '2026-01-01', '2026-01-31');
    expect(mockSvc.getAtividades).toHaveBeenCalledWith(undefined, true, new Date('2026-01-01'), new Date('2026-01-31'));
  });

  it('atividades rejeita dataInicial malformada com 400', async () => {
    await expect(controller.atividades(matriz, undefined, 'NAO_E_DATA')).rejects.toThrow('dataInicial inválida');
  });
});
