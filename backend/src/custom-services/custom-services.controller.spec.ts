import { Test, TestingModule } from '@nestjs/testing';
import { CustomServicesController } from './custom-services.controller';
import { CustomServicesService } from './custom-services.service';
import { CustomServiceStatus } from './entities/custom-service.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const user = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 't1' };

const mockSvc = {
  listCategories: jest.fn(),
  createCategory: jest.fn(),
  updateCategory: jest.fn(),
  removeCategory: jest.fn(),
  list: jest.fn(),
  listComAdesao: jest.fn(),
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

  it('listCategories repassa o usuário autenticado ao service', async () => {
    mockSvc.listCategories.mockResolvedValue([{ id: 'cat1' }]);
    await expect(controller.listCategories(user, 't1')).resolves.toEqual({ success: true, data: [{ id: 'cat1' }] });
    expect(mockSvc.listCategories).toHaveBeenCalledWith(user, 't1');
  });

  it('createCategory cria vinculada ao tenant da rota, repassando o requester', async () => {
    const dto = { nome: 'Conforto' } as any;
    mockSvc.createCategory.mockResolvedValue({ id: 'cat1', ...dto });
    const result = await controller.createCategory('t1', dto, user);
    expect(mockSvc.createCategory).toHaveBeenCalledWith('t1', dto, user);
    expect(result).toEqual({ success: true, message: 'Categoria criada com sucesso', data: { id: 'cat1', ...dto } });
  });

  it('updateCategory atualiza a categoria', async () => {
    const dto = { nome: 'Renomeada' } as any;
    mockSvc.updateCategory.mockResolvedValue({ id: 'cat1', ...dto });
    const result = await controller.updateCategory('cat1', dto, user);
    expect(mockSvc.updateCategory).toHaveBeenCalledWith('cat1', dto, user);
    expect(result).toEqual({ success: true, message: 'Categoria atualizada', data: { id: 'cat1', ...dto } });
  });

  it('removeCategory remove a categoria', async () => {
    mockSvc.removeCategory.mockResolvedValue(undefined);
    await expect(controller.removeCategory('cat1', user)).resolves.toEqual({ success: true, message: 'Categoria removida' });
  });

  it('list repassa o usuário autenticado ao service', async () => {
    mockSvc.listComAdesao.mockResolvedValue([{ id: 'srv1', motoristasAceitaram: 3 }]);
    await expect(controller.list(user, 't1')).resolves.toEqual({ success: true, data: [{ id: 'srv1', motoristasAceitaram: 3 }] });
    expect(mockSvc.listComAdesao).toHaveBeenCalledWith(user, 't1');
  });

  it('resumo repassa o usuário autenticado ao service', async () => {
    mockSvc.resumo.mockResolvedValue({ total: 10 });
    await expect(controller.resumo(user, 't1')).resolves.toEqual({ success: true, data: { total: 10 } });
    expect(mockSvc.resumo).toHaveBeenCalledWith(user, 't1');
  });

  it('get retorna o serviço encontrado, repassando o requester', async () => {
    mockSvc.get.mockResolvedValue({ id: 'srv1' });
    await expect(controller.get('srv1', user)).resolves.toEqual({ success: true, data: { id: 'srv1' } });
    expect(mockSvc.get).toHaveBeenCalledWith('srv1', user);
  });

  it('create cria o serviço vinculado ao tenant e ao requester atual', async () => {
    const dto = { nome: 'Pet Friendly' } as any;
    mockSvc.create.mockResolvedValue({ id: 'srv1', ...dto });
    const result = await controller.create('t1', dto, user);
    expect(mockSvc.create).toHaveBeenCalledWith('t1', dto, user);
    expect(result).toEqual({ success: true, message: 'Serviço criado com sucesso', data: { id: 'srv1', ...dto } });
  });

  it('update atualiza o serviço', async () => {
    const dto = { nome: 'Renomeado' } as any;
    mockSvc.update.mockResolvedValue({ id: 'srv1', ...dto });
    const result = await controller.update('srv1', dto, user);
    expect(mockSvc.update).toHaveBeenCalledWith('srv1', dto, user);
    expect(result).toEqual({ success: true, message: 'Serviço atualizado', data: { id: 'srv1', ...dto } });
  });

  it('setStatus atualiza o status do serviço', async () => {
    mockSvc.setStatus.mockResolvedValue({ id: 'srv1', status: CustomServiceStatus.INATIVO });
    const result = await controller.setStatus('srv1', CustomServiceStatus.INATIVO, user);
    expect(mockSvc.setStatus).toHaveBeenCalledWith('srv1', CustomServiceStatus.INATIVO, user);
    expect(result).toEqual({ success: true, message: 'Status atualizado', data: { id: 'srv1', status: CustomServiceStatus.INATIVO } });
  });

  it('duplicate duplica o serviço', async () => {
    mockSvc.duplicate.mockResolvedValue({ id: 'srv2' });
    const result = await controller.duplicate('srv1', user);
    expect(mockSvc.duplicate).toHaveBeenCalledWith('srv1', user);
    expect(result).toEqual({ success: true, message: 'Serviço duplicado', data: { id: 'srv2' } });
  });

  it('remove remove o serviço', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const result = await controller.remove('srv1', user);
    expect(mockSvc.remove).toHaveBeenCalledWith('srv1', user);
    expect(result).toEqual({ success: true, message: 'Serviço removido' });
  });
});
