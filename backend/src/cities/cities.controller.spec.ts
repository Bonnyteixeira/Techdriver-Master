import { Test, TestingModule } from '@nestjs/testing';
import { CitiesController } from './cities.controller';
import { CitiesService } from './cities.service';
import { CityStatus, CityType } from './entities/city.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };

const mockCitiesService = {
  findAll: jest.fn(),
  getStats: jest.fn(),
  findByState: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  activate: jest.fn(),
  deactivate: jest.fn(),
  transfer: jest.fn(),
  softDelete: jest.fn(),
};

describe('CitiesController', () => {
  let controller: CitiesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CitiesController],
      providers: [{ provide: CitiesService, useValue: mockCitiesService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<CitiesController>(CitiesController);
    jest.clearAllMocks();
  });

  it('findAll repassa filtros e paginação numérica (Matriz escolhe o tenant, ou omite p/ rede)', async () => {
    mockCitiesService.findAll.mockResolvedValue({ data: [{ id: 'city1' }], total: 1 });

    const result = await controller.findAll(
      { role: Role.MASTER_ADMIN, tenantId: null },
      undefined,
      'SP',
      CityType.FRANQUIA,
      CityStatus.ATIVA,
      2 as any,
      30 as any,
    );

    expect(mockCitiesService.findAll).toHaveBeenCalledWith('SP', CityType.FRANQUIA, CityStatus.ATIVA, 2, 30, undefined);
    expect(result).toEqual({ success: true, data: [{ id: 'city1' }], total: 1 });
  });

  it('findAll: papel de franquia fica travado no próprio tenant (query ?tenantId= ignorado)', async () => {
    mockCitiesService.findAll.mockResolvedValue({ data: [], total: 0 });

    await controller.findAll(
      { role: Role.TENANT_ADMIN, tenantId: 'meu-tenant' },
      'outro-tenant',
      undefined,
      undefined,
      undefined,
      1 as any,
      50 as any,
    );

    expect(mockCitiesService.findAll).toHaveBeenCalledWith(undefined, undefined, undefined, 1, 50, 'meu-tenant');
  });

  it('getStats retorna estatísticas envelopadas (Matriz escolhe o tenant)', async () => {
    mockCitiesService.getStats.mockResolvedValue({ total: 40 });
    await expect(controller.getStats({ role: Role.MASTER_ADMIN, tenantId: null }, 't1'))
      .resolves.toEqual({ success: true, data: { total: 40 } });
    expect(mockCitiesService.getStats).toHaveBeenCalledWith('t1');
  });

  it('getStats: papel de franquia fica travado no próprio tenant (query param ignorado)', async () => {
    mockCitiesService.getStats.mockResolvedValue({ total: 3 });
    await controller.getStats({ role: Role.TENANT_ADMIN, tenantId: 'meu-tenant' }, 'outro-tenant');
    expect(mockCitiesService.getStats).toHaveBeenCalledWith('meu-tenant');
  });

  it('findByState retorna cidades do estado informado', async () => {
    mockCitiesService.findByState.mockResolvedValue([{ id: 'city1' }]);
    const result = await controller.findByState('SP');
    expect(mockCitiesService.findByState).toHaveBeenCalledWith('SP');
    expect(result).toEqual({ success: true, data: [{ id: 'city1' }] });
  });

  it('findOne retorna a cidade encontrada (Matriz sempre passa)', async () => {
    mockCitiesService.findOne.mockResolvedValue({ id: 'city1', tenantId: 'outro-tenant' });
    await expect(controller.findOne('city1', { role: Role.MASTER_ADMIN, tenantId: null }))
      .resolves.toEqual({ success: true, data: { id: 'city1', tenantId: 'outro-tenant' } });
  });

  it('findOne: franquia lendo cidade do próprio tenant recebe 200', async () => {
    mockCitiesService.findOne.mockResolvedValue({ id: 'city1', tenantId: 'meu-tenant' });
    await expect(controller.findOne('city1', { role: Role.TENANT_ADMIN, tenantId: 'meu-tenant' }))
      .resolves.toEqual({ success: true, data: { id: 'city1', tenantId: 'meu-tenant' } });
  });

  it('findOne: franquia lendo cidade de outro tenant (IDOR) é bloqueada com 403', async () => {
    mockCitiesService.findOne.mockResolvedValue({ id: 'city1', tenantId: 'outro-tenant' });
    await expect(controller.findOne('city1', { role: Role.TENANT_ADMIN, tenantId: 'meu-tenant' }))
      .rejects.toThrow();
  });

  it('create cria a cidade', async () => {
    const dto = { nome: 'Campinas' } as any;
    mockCitiesService.create.mockResolvedValue({ id: 'city1', ...dto });
    const result = await controller.create(dto);
    expect(mockCitiesService.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ success: true, message: 'Cidade criada com sucesso', data: { id: 'city1', ...dto } });
  });

  it('update atualiza a cidade', async () => {
    const dto = { nome: 'Renomeada' } as any;
    mockCitiesService.update.mockResolvedValue({ id: 'city1', ...dto });
    const result = await controller.update('city1', dto);
    expect(mockCitiesService.update).toHaveBeenCalledWith('city1', dto);
    expect(result).toEqual({ success: true, message: 'Cidade atualizada', data: { id: 'city1', ...dto } });
  });

  it('activate ativa a cidade', async () => {
    mockCitiesService.activate.mockResolvedValue({ id: 'city1', status: CityStatus.ATIVA });
    const result = await controller.activate('city1');
    expect(mockCitiesService.activate).toHaveBeenCalledWith('city1');
    expect(result).toEqual({ success: true, message: 'Cidade ativada', data: { id: 'city1', status: CityStatus.ATIVA } });
  });

  it('deactivate desativa a cidade repassando o motivo', async () => {
    mockCitiesService.deactivate.mockResolvedValue({ id: 'city1', status: CityStatus.INATIVA });
    const result = await controller.deactivate('city1', 'baixa demanda');
    expect(mockCitiesService.deactivate).toHaveBeenCalledWith('city1', 'baixa demanda');
    expect(result).toEqual({ success: true, message: 'Cidade desativada', data: { id: 'city1', status: CityStatus.INATIVA } });
  });

  it('transfer transfere a cidade para outro tenant', async () => {
    mockCitiesService.transfer.mockResolvedValue({ id: 'city1', tenantId: 't2' });
    const result = await controller.transfer('city1', 't2', 'reorganização', 'u1');
    expect(mockCitiesService.transfer).toHaveBeenCalledWith('city1', 't2', 'reorganização', 'u1');
    expect(result).toEqual({ success: true, message: 'Cidade transferida', data: { id: 'city1', tenantId: 't2' } });
  });

  it('remove faz soft delete e retorna mensagem de sucesso', async () => {
    mockCitiesService.softDelete.mockResolvedValue(undefined);
    const result = await controller.remove('city1');
    expect(mockCitiesService.softDelete).toHaveBeenCalledWith('city1');
    expect(result).toEqual({ success: true, message: 'Cidade removida' });
  });
});
