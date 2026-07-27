import { Test, TestingModule } from '@nestjs/testing';
import { DispatchController } from './dispatch.controller';
import { DispatchService } from './dispatch.service';
import { ServiceCategoriesService } from '../service-categories/service-categories.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  getMetodos: jest.fn(),
  updateMetodos: jest.fn(),
  getRaio: jest.fn(),
  updateRaio: jest.fn(),
  getExcecoes: jest.fn(),
  updateExcecoes: jest.fn(),
  getGerais: jest.fn(),
  updateGerais: jest.fn(),
  listCategoryRules: jest.fn(),
  upsertCategoryRule: jest.fn(),
  listModels: jest.fn(),
  createModel: jest.fn(),
  removeModel: jest.fn(),
  applyModel: jest.fn(),
};

const mockCategoriesService = {
  findAll: jest.fn(),
};

describe('DispatchController', () => {
  let controller: DispatchController;
  const franchiseUser = { role: 'TENANT_ADMIN', tenantId: 't-propria', sub: 'u1' };
  const matrizUser = { role: 'MASTER_ADMIN', tenantId: null, sub: 'u2' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DispatchController],
      providers: [
        { provide: DispatchService, useValue: mockSvc },
        { provide: ServiceCategoriesService, useValue: mockCategoriesService },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<DispatchController>(DispatchController);
    jest.clearAllMocks();
  });

  describe('resolução de escopo (Matriz vs Franquia)', () => {
    it('franquia sempre usa o próprio tenantId, mesmo se ?tenantId= for informado', async () => {
      mockSvc.getMetodos.mockResolvedValue({});
      await controller.getMetodos(franchiseUser, 'outro-tenant');
      expect(mockSvc.getMetodos).toHaveBeenCalledWith('t-propria');
    });

    it('Matriz usa o tenantId informado via query', async () => {
      mockSvc.getMetodos.mockResolvedValue({});
      await controller.getMetodos(matrizUser, 't-alvo');
      expect(mockSvc.getMetodos).toHaveBeenCalledWith('t-alvo');
    });

    it('Matriz sem ?tenantId= cai no escopo de rede inteira (null)', async () => {
      mockSvc.getMetodos.mockResolvedValue({});
      await controller.getMetodos(matrizUser, undefined);
      expect(mockSvc.getMetodos).toHaveBeenCalledWith(null);
    });
  });

  it('updateMetodos repassa dto e sub do usuário', async () => {
    mockSvc.updateMetodos.mockResolvedValue({ ok: true });
    const result = await controller.updateMetodos(franchiseUser, { ativo: true }, undefined);
    expect(mockSvc.updateMetodos).toHaveBeenCalledWith('t-propria', { ativo: true }, 'u1');
    expect(result).toEqual({ success: true, message: 'Configurações salvas', data: { ok: true } });
  });

  it('getRaio/updateRaio delegam com o escopo resolvido', async () => {
    mockSvc.getRaio.mockResolvedValue({ km: 5 });
    await controller.getRaio(franchiseUser, undefined);
    expect(mockSvc.getRaio).toHaveBeenCalledWith('t-propria');

    mockSvc.updateRaio.mockResolvedValue({ km: 10 });
    await controller.updateRaio(franchiseUser, { km: 10 }, undefined);
    expect(mockSvc.updateRaio).toHaveBeenCalledWith('t-propria', { km: 10 }, 'u1');
  });

  it('getExcecoes/updateExcecoes delegam com o escopo resolvido', async () => {
    mockSvc.getExcecoes.mockResolvedValue([]);
    await controller.getExcecoes(franchiseUser, undefined);
    expect(mockSvc.getExcecoes).toHaveBeenCalledWith('t-propria');

    mockSvc.updateExcecoes.mockResolvedValue([]);
    await controller.updateExcecoes(franchiseUser, {}, undefined);
    expect(mockSvc.updateExcecoes).toHaveBeenCalledWith('t-propria', {}, 'u1');
  });

  it('getGerais/updateGerais delegam com o escopo resolvido', async () => {
    mockSvc.getGerais.mockResolvedValue({});
    await controller.getGerais(franchiseUser, undefined);
    expect(mockSvc.getGerais).toHaveBeenCalledWith('t-propria');

    mockSvc.updateGerais.mockResolvedValue({});
    await controller.updateGerais(franchiseUser, {}, undefined);
    expect(mockSvc.updateGerais).toHaveBeenCalledWith('t-propria', {}, 'u1');
  });

  it('listCategoryRules busca as categorias do escopo e monta {id, name} para o service', async () => {
    mockCategoriesService.findAll.mockResolvedValue([{ id: 'c1', name: 'Econômico', outraProp: 'x' }]);
    mockSvc.listCategoryRules.mockResolvedValue([{ categoriaId: 'c1' }]);

    const result = await controller.listCategoryRules(franchiseUser, undefined);

    expect(mockCategoriesService.findAll).toHaveBeenCalledWith('t-propria');
    expect(mockSvc.listCategoryRules).toHaveBeenCalledWith('t-propria', [{ id: 'c1', name: 'Econômico' }]);
    expect(result).toEqual({ success: true, data: [{ categoriaId: 'c1' }] });
  });

  it('listCategoryRules usa undefined no findAll quando o escopo é rede inteira (Matriz)', async () => {
    mockCategoriesService.findAll.mockResolvedValue([]);
    mockSvc.listCategoryRules.mockResolvedValue([]);

    await controller.listCategoryRules(matrizUser, undefined);

    expect(mockCategoriesService.findAll).toHaveBeenCalledWith(undefined);
    expect(mockSvc.listCategoryRules).toHaveBeenCalledWith(null, []);
  });

  it('upsertCategoryRule delega com o escopo resolvido', async () => {
    mockSvc.upsertCategoryRule.mockResolvedValue({ id: 'rule1' });
    const result = await controller.upsertCategoryRule(franchiseUser, { categoriaId: 'c1' }, undefined);
    expect(mockSvc.upsertCategoryRule).toHaveBeenCalledWith('t-propria', { categoriaId: 'c1' }, 'u1');
    expect(result).toEqual({ success: true, message: 'Regra atualizada', data: { id: 'rule1' } });
  });

  it('listModels/createModel delegam com o escopo resolvido', async () => {
    mockSvc.listModels.mockResolvedValue([]);
    await controller.listModels(franchiseUser, undefined);
    expect(mockSvc.listModels).toHaveBeenCalledWith('t-propria');

    mockSvc.createModel.mockResolvedValue({ id: 'model1' });
    const result = await controller.createModel(franchiseUser, { nome: 'Padrão' }, undefined);
    expect(mockSvc.createModel).toHaveBeenCalledWith('t-propria', { nome: 'Padrão' }, 'u1');
    expect(result).toEqual({ success: true, message: 'Modelo criado com sucesso', data: { id: 'model1' } });
  });

  it('removeModel remove o modelo pelo id, repassando o requester', async () => {
    mockSvc.removeModel.mockResolvedValue(undefined);
    const result = await controller.removeModel('model1', franchiseUser);
    expect(mockSvc.removeModel).toHaveBeenCalledWith('model1', franchiseUser);
    expect(result).toEqual({ success: true, message: 'Modelo removido' });
  });

  it('applyModel aplica o modelo no escopo resolvido', async () => {
    mockSvc.applyModel.mockResolvedValue({ aplicado: true });
    const result = await controller.applyModel(franchiseUser, 'model1', undefined);
    expect(mockSvc.applyModel).toHaveBeenCalledWith('t-propria', 'model1', 'u1');
    expect(result).toEqual({ success: true, message: 'Modelo aplicado com sucesso', data: { aplicado: true } });
  });
});
