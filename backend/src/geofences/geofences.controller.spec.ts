import { Test, TestingModule } from '@nestjs/testing';
import { GeofencesController } from './geofences.controller';
import { GeofencesService } from './geofences.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  list: jest.fn(),
  get: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  duplicate: jest.fn(),
  toggleActive: jest.fn(),
  remove: jest.fn(),
};

describe('GeofencesController', () => {
  let controller: GeofencesController;
  const user = { role: 'TENANT_ADMIN', tenantId: 't1' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [GeofencesController],
      providers: [{ provide: GeofencesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<GeofencesController>(GeofencesController);
    jest.clearAllMocks();
  });

  it('list repassa o usuário atual (tenant scoping) e o tenantId da query', async () => {
    mockSvc.list.mockResolvedValue([{ id: 'g1' }]);
    const result = await controller.list(user, 't1');
    expect(mockSvc.list).toHaveBeenCalledWith(user, 't1', undefined);
    expect(result).toEqual({ success: true, data: [{ id: 'g1' }] });
  });

  it('list repassa o filtro categoriaUrbana (abas da Central de Inteligência Urbana)', async () => {
    mockSvc.list.mockResolvedValue([{ id: 'g2' }]);
    const result = await controller.list(user, 't1', 'ZONA_URBANA' as any);
    expect(mockSvc.list).toHaveBeenCalledWith(user, 't1', 'ZONA_URBANA');
    expect(result).toEqual({ success: true, data: [{ id: 'g2' }] });
  });

  it('get repassa o usuário atual (tenant scoping)', async () => {
    mockSvc.get.mockResolvedValue({ id: 'g1' });
    const result = await controller.get('g1', user);
    expect(mockSvc.get).toHaveBeenCalledWith('g1', user);
    expect(result).toEqual({ success: true, data: { id: 'g1' } });
  });

  it('create repassa dto, usuário atual e userId para o service (ownership check)', async () => {
    const dto = { nome: 'Zona Sul' } as any;
    mockSvc.create.mockResolvedValue({ id: 'g1', ...dto });

    const result = await controller.create(dto, user, 'u1');

    expect(mockSvc.create).toHaveBeenCalledWith(dto, user, 'u1');
    expect(result).toEqual({ success: true, message: 'Cerca geográfica criada com sucesso', data: { id: 'g1', ...dto } });
  });

  it('update repassa id, dto, usuário e userId', async () => {
    const dto = { nome: 'Renomeada' } as any;
    mockSvc.update.mockResolvedValue({ id: 'g1', ...dto });

    const result = await controller.update('g1', dto, user, 'u1');

    expect(mockSvc.update).toHaveBeenCalledWith('g1', dto, user, 'u1');
    expect(result).toEqual({ success: true, message: 'Cerca geográfica atualizada', data: { id: 'g1', ...dto } });
  });

  it('duplicate repassa id, usuário e userId', async () => {
    mockSvc.duplicate.mockResolvedValue({ id: 'g2' });

    const result = await controller.duplicate('g1', user, 'u1');

    expect(mockSvc.duplicate).toHaveBeenCalledWith('g1', user, 'u1');
    expect(result).toEqual({ success: true, message: 'Cerca duplicada com sucesso', data: { id: 'g2' } });
  });

  it('toggleActive repassa id, usuário e userId', async () => {
    mockSvc.toggleActive.mockResolvedValue({ id: 'g1', ativo: false });

    const result = await controller.toggleActive('g1', user, 'u1');

    expect(mockSvc.toggleActive).toHaveBeenCalledWith('g1', user, 'u1');
    expect(result).toEqual({ success: true, data: { id: 'g1', ativo: false } });
  });

  it('remove repassa id, usuário e userId', async () => {
    mockSvc.remove.mockResolvedValue(undefined);

    const result = await controller.remove('g1', user, 'u1');

    expect(mockSvc.remove).toHaveBeenCalledWith('g1', user, 'u1');
    expect(result).toEqual({ success: true, message: 'Cerca geográfica removida' });
  });
});
