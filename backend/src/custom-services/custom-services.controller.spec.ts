import { Test, TestingModule } from '@nestjs/testing';
import { CustomServicesController } from './custom-services.controller';
import { CustomServicesService } from './custom-services.service';
import { CustomServiceStatus } from './entities/custom-service.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  listCategories: jest.fn(),
  createCategory: jest.fn(),
  updateCategory: jest.fn(),
  removeCategory: jest.fn(),
  list: jest.fn(),
  resumo: jest.fn(),
  get: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  setStatus: jest.fn(),
  duplicate: jest.fn(),
  remove: jest.fn(),
};

describe('CustomServicesController', () => {
  let controller: CustomServicesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CustomServicesController],
      providers: [{ provide: CustomServicesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<CustomServicesController>(CustomServicesController);
    jest.clearAllMocks();
  });

  it('listCategories retorna as categorias do tenant', async () => {
    mockSvc.listCategories.mockResolvedValue([{ id: 'cat1' }]);
    await expect(controller.listCategories('t1')).resolves.toEqual({ success: true, data: [{ id: 'cat1' }] });
  });

  it('createCategory cria vinculada ao tenant da rota', async () => {
    const dto = { nome: 'Conforto' } as any;
    mockSvc.createCategory.mockResolvedValue({ id: 'cat1', ...dto });
    const result = await controller.createCategory('t1', dto);
    expect(mockSvc.createCategory).toHaveBeenCalledWith('t1', dto);
    expect(result).toEqual({ success: true, message: 'Categoria criada com sucesso', data: { id: 'cat1', ...dto } });
  });

  it('updateCategory atualiza a categoria', async () => {
    const dto = { nome: 'Renomeada' } as any;
    mockSvc.updateCategory.mockResolvedValue({ id: 'cat1', ...dto });
    const result = await controller.updateCategory('cat1', dto);
    expect(mockSvc.updateCategory).toHaveBeenCalledWith('cat1', dto);
    expect(result).toEqual({ success: true, message: 'Categoria atualizada', data: { id: 'cat1', ...dto } });
  });

  it('removeCategory remove a categoria', async () => {
    mockSvc.removeCategory.mockResolvedValue(undefined);
    await expect(controller.removeCategory('cat1')).resolves.toEqual({ success: true, message: 'Categoria removida' });
  });

  it('list retorna os serviços do tenant', async () => {
    mockSvc.list.mockResolvedValue([{ id: 'srv1' }]);
    await expect(controller.list('t1')).resolves.toEqual({ success: true, data: [{ id: 'srv1' }] });
  });

  it('resumo retorna as métricas consolidadas', async () => {
    mockSvc.resumo.mockResolvedValue({ total: 10 });
    await expect(controller.resumo('t1')).resolves.toEqual({ success: true, data: { total: 10 } });
  });

  it('get retorna o serviço encontrado', async () => {
    mockSvc.get.mockResolvedValue({ id: 'srv1' });
    await expect(controller.get('srv1')).resolves.toEqual({ success: true, data: { id: 'srv1' } });
  });

  it('create cria o serviço vinculado ao tenant e ao usuário atual', async () => {
    const dto = { nome: 'Pet Friendly' } as any;
    mockSvc.create.mockResolvedValue({ id: 'srv1', ...dto });
    const result = await controller.create('t1', dto, 'u1');
    expect(mockSvc.create).toHaveBeenCalledWith('t1', dto, 'u1');
    expect(result).toEqual({ success: true, message: 'Serviço criado com sucesso', data: { id: 'srv1', ...dto } });
  });

  it('update atualiza o serviço', async () => {
    const dto = { nome: 'Renomeado' } as any;
    mockSvc.update.mockResolvedValue({ id: 'srv1', ...dto });
    const result = await controller.update('srv1', dto, 'u1');
    expect(mockSvc.update).toHaveBeenCalledWith('srv1', dto, 'u1');
    expect(result).toEqual({ success: true, message: 'Serviço atualizado', data: { id: 'srv1', ...dto } });
  });

  it('setStatus atualiza o status do serviço', async () => {
    mockSvc.setStatus.mockResolvedValue({ id: 'srv1', status: CustomServiceStatus.INATIVO });
    const result = await controller.setStatus('srv1', CustomServiceStatus.INATIVO, 'u1');
    expect(mockSvc.setStatus).toHaveBeenCalledWith('srv1', CustomServiceStatus.INATIVO, 'u1');
    expect(result).toEqual({ success: true, message: 'Status atualizado', data: { id: 'srv1', status: CustomServiceStatus.INATIVO } });
  });

  it('duplicate duplica o serviço', async () => {
    mockSvc.duplicate.mockResolvedValue({ id: 'srv2' });
    const result = await controller.duplicate('srv1', 'u1');
    expect(mockSvc.duplicate).toHaveBeenCalledWith('srv1', 'u1');
    expect(result).toEqual({ success: true, message: 'Serviço duplicado', data: { id: 'srv2' } });
  });

  it('remove remove o serviço', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const result = await controller.remove('srv1', 'u1');
    expect(mockSvc.remove).toHaveBeenCalledWith('srv1', 'u1');
    expect(result).toEqual({ success: true, message: 'Serviço removido' });
  });
});
