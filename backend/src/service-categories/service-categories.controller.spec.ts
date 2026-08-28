import { Test, TestingModule } from '@nestjs/testing';
import { ServiceCategoriesController } from './service-categories.controller';
import { ServiceCategoriesService } from './service-categories.service';
import { ServiceType } from './entities/service-category.entity';
import { Role } from '../roles/roles.enum';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockService = {
  findAll: jest.fn(),
  findByType: jest.fn(),
  findOne: jest.fn(),
  findOneScoped: jest.fn(),
  simulateFare: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  toggleActive: jest.fn(),
  remove: jest.fn(),
};

const master = { role: Role.MASTER_ADMIN, tenantId: null };
const franqueadoT1 = { role: Role.TENANT_ADMIN, tenantId: 't1' };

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

  describe('findAll — escopo de leitura', () => {
    it('Matriz respeita o ?tenantId= informado', async () => {
      mockService.findAll.mockResolvedValue([{ id: 'cat1' }]);
      await controller.findAll(master, 't9', 'true');
      expect(mockService.findAll).toHaveBeenCalledWith('t9', true);
    });

    it('franqueado só lê o próprio tenant, ignorando ?tenantId= de outra franquia', async () => {
      mockService.findAll.mockResolvedValue([]);
      await controller.findAll(franqueadoT1, 't9', undefined);
      expect(mockService.findAll).toHaveBeenCalledWith('t1', false);
    });
  });

  describe('byType', () => {
    it('escopa a leitura por papel', async () => {
      mockService.findByType.mockResolvedValue([]);
      await controller.byType(ServiceType.MOTOTAXI, franqueadoT1, 't9');
      expect(mockService.findByType).toHaveBeenCalledWith(ServiceType.MOTOTAXI, 't1');
    });
  });

  describe('findOne', () => {
    it('usa findOneScoped com o requester', async () => {
      mockService.findOneScoped.mockResolvedValue({ id: 'cat1' });
      const result = await controller.findOne('cat1', franqueadoT1);
      expect(mockService.findOneScoped).toHaveBeenCalledWith('cat1', franqueadoT1);
      expect(result).toEqual({ success: true, data: { id: 'cat1' } });
    });
  });

  describe('simulate', () => {
    it('busca a categoria e converte km/minutos', async () => {
      mockService.findOne.mockResolvedValue({ id: 'cat1', tarifaBase: 5 });
      mockService.simulateFare.mockReturnValue({ valor: 25.5 });
      const result = await controller.simulate('cat1', '10.5', '20');
      expect(mockService.simulateFare).toHaveBeenCalledWith({ id: 'cat1', tarifaBase: 5 }, 10.5, 20);
      expect(result).toEqual({ success: true, data: { valor: 25.5 } });
    });
  });

  describe('create', () => {
    it('repassa o requester pro service (governança de tenant no service)', async () => {
      const dto = { name: 'Econômico' } as any;
      mockService.create.mockResolvedValue({ id: 'cat1', ...dto });
      const result = await controller.create(dto, franqueadoT1);
      expect(mockService.create).toHaveBeenCalledWith(dto, franqueadoT1);
      expect(result).toEqual({ success: true, message: 'Categoria criada com sucesso', data: { id: 'cat1', ...dto } });
    });
  });

  describe('update / toggleActive / remove', () => {
    it('update repassa id, dto e requester', async () => {
      mockService.update.mockResolvedValue({ id: 'cat1' });
      await controller.update('cat1', { name: 'X' }, franqueadoT1);
      expect(mockService.update).toHaveBeenCalledWith('cat1', { name: 'X' }, franqueadoT1);
    });

    it('toggleActive repassa id e requester', async () => {
      mockService.toggleActive.mockResolvedValue({ id: 'cat1', active: false });
      await controller.toggleActive('cat1', master);
      expect(mockService.toggleActive).toHaveBeenCalledWith('cat1', master);
    });

    it('remove repassa id e requester', async () => {
      mockService.remove.mockResolvedValue(undefined);
      const result = await controller.remove('cat1', franqueadoT1);
      expect(mockService.remove).toHaveBeenCalledWith('cat1', franqueadoT1);
      expect(result).toEqual({ success: true, message: 'Categoria removida' });
    });
  });
});
