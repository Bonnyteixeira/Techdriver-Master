import { Test, TestingModule } from '@nestjs/testing';
import { ServiceCategoriesController } from './service-categories.controller';
import { ServiceCategoriesService } from './service-categories.service';
import { ServiceType } from './entities/service-category.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockService = {
  findAll: jest.fn(),
  findByType: jest.fn(),
  findOne: jest.fn(),
  simulateFare: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  toggleActive: jest.fn(),
  remove: jest.fn(),
};

describe('ServiceCategoriesController', () => {
  let controller: ServiceCategoriesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ServiceCategoriesController],
      providers: [{ provide: ServiceCategoriesService, useValue: mockService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<ServiceCategoriesController>(ServiceCategoriesController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('converte activeOnly="true" em booleano', async () => {
      mockService.findAll.mockResolvedValue([{ id: 'cat1' }]);

      const result = await controller.findAll('t1', 'true');

      expect(mockService.findAll).toHaveBeenCalledWith('t1', true);
      expect(result).toEqual({ success: true, data: [{ id: 'cat1' }] });
    });

    it('trata qualquer valor diferente de "true" como false', async () => {
      mockService.findAll.mockResolvedValue([{ id: 'cat1' }]);

      await controller.findAll('t1', undefined);

      expect(mockService.findAll).toHaveBeenCalledWith('t1', false);
    });
  });

  describe('byType', () => {
    it('retorna categorias filtradas por tipo', async () => {
      mockService.findByType.mockResolvedValue([{ id: 'cat1', type: ServiceType.MOTOTAXI }]);

      const result = await controller.byType(ServiceType.MOTOTAXI, 't1');

      expect(mockService.findByType).toHaveBeenCalledWith(ServiceType.MOTOTAXI, 't1');
      expect(result).toEqual({ success: true, data: [{ id: 'cat1', type: ServiceType.MOTOTAXI }] });
    });
  });

  describe('findOne', () => {
    it('retorna a categoria encontrada envelopada', async () => {
      mockService.findOne.mockResolvedValue({ id: 'cat1' });
      const result = await controller.findOne('cat1');
      expect(mockService.findOne).toHaveBeenCalledWith('cat1');
      expect(result).toEqual({ success: true, data: { id: 'cat1' } });
    });
  });

  describe('simulate', () => {
    it('busca a categoria e repassa km/minutos convertidos para número ao simulador', async () => {
      mockService.findOne.mockResolvedValue({ id: 'cat1', tarifaBase: 5 });
      mockService.simulateFare.mockReturnValue({ valor: 25.5 });

      const result = await controller.simulate('cat1', '10.5', '20');

      expect(mockService.findOne).toHaveBeenCalledWith('cat1');
      expect(mockService.simulateFare).toHaveBeenCalledWith({ id: 'cat1', tarifaBase: 5 }, 10.5, 20);
      expect(result).toEqual({ success: true, data: { valor: 25.5 } });
    });
  });

  describe('create', () => {
    it('cria a categoria e envelopa com mensagem de sucesso', async () => {
      const dto = { nome: 'Econômico' } as any;
      mockService.create.mockResolvedValue({ id: 'cat1', ...dto });

      const result = await controller.create(dto);

      expect(mockService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual({ success: true, message: 'Categoria criada com sucesso', data: { id: 'cat1', ...dto } });
    });
  });

  describe('update', () => {
    it('atualiza a categoria e envelopa a resposta', async () => {
      const dto = { name: 'Renomeada' };
      mockService.update.mockResolvedValue({ id: 'cat1', ...dto });

      const result = await controller.update('cat1', dto);

      expect(mockService.update).toHaveBeenCalledWith('cat1', dto);
      expect(result).toEqual({ success: true, data: { id: 'cat1', ...dto } });
    });
  });

  describe('toggleActive', () => {
    it('alterna o status ativo da categoria', async () => {
      mockService.toggleActive.mockResolvedValue({ id: 'cat1', ativo: false });

      const result = await controller.toggleActive('cat1');

      expect(mockService.toggleActive).toHaveBeenCalledWith('cat1');
      expect(result).toEqual({ success: true, data: { id: 'cat1', ativo: false } });
    });
  });

  describe('remove', () => {
    it('remove a categoria e retorna mensagem de sucesso', async () => {
      mockService.remove.mockResolvedValue(undefined);

      const result = await controller.remove('cat1');

      expect(mockService.remove).toHaveBeenCalledWith('cat1');
      expect(result).toEqual({ success: true, message: 'Categoria removida' });
    });
  });
});
