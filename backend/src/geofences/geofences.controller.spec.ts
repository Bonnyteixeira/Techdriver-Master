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

  it('list (papel Matriz) valida o tenantId da query — UUID malformado → BadRequest, service não é chamado', async () => {
    const master = { role: 'MASTER_ADMIN', tenantId: null };
    await expect(controller.list(master, 'nao-e-uuid')).rejects.toThrow(/tenant/i);
    expect(mockSvc.list).not.toHaveBeenCalled();
  });

  it('list (papel Matriz) parameter pollution — ?tenantId=A&tenantId=B chega como "A,B" → BadRequest', async () => {
    const master = { role: 'MASTER_ADMIN', tenantId: null };
    await expect(controller.list(master, 'a,b' as any)).rejects.toThrow();
    expect(mockSvc.list).not.toHaveBeenCalled();
  });

  it('list (papel franquia) NÃO valida o tenantId da query (é ignorado pelo service de qualquer forma)', async () => {
    mockSvc.list.mockResolvedValue([]);
    await expect(controller.list(user, 'qualquer-coisa')).resolves.toEqual({ success: true, data: [] });
    expect(mockSvc.list).toHaveBeenCalledWith(user, 'qualquer-coisa', undefined);
  });

  it('create (papel Matriz) valida o tenantId (query OU corpo) — malformado → BadRequest', async () => {
    const master = { role: 'MASTER_ADMIN', tenantId: null };
    await expect(controller.create({ nome: 'x' } as any, master, 'u1', 'lixo', '1.2.3.4')).rejects.toThrow();
    expect(mockSvc.create).not.toHaveBeenCalled();
  });

  it('create (papel Matriz) repassa o tenantId da query quando é UUID válido', async () => {
    const master = { role: 'MASTER_ADMIN', tenantId: null };
    const tid = '11111111-1111-4111-8111-111111111111';
    mockSvc.create.mockResolvedValue({ id: 'g9' });
    await controller.create({ nome: 'x' } as any, master, 'u1', tid, '1.2.3.4');
    expect(mockSvc.create).toHaveBeenCalledWith({ nome: 'x' }, { ...master, sub: 'u1', ip: '1.2.3.4' }, tid);
  });

  it('create (papel Matriz) usa o tenantId do CORPO quando a query não traz (fallback ?? dto.tenantId)', async () => {
    const master = { role: 'MASTER_ADMIN', tenantId: null };
    const tid = '22222222-2222-4222-8222-222222222222';
    mockSvc.create.mockResolvedValue({ id: 'g10' });
    await controller.create({ nome: 'x', tenantId: tid } as any, master, 'u1', undefined, '1.2.3.4');
    expect(mockSvc.create).toHaveBeenCalledWith({ nome: 'x', tenantId: tid }, { ...master, sub: 'u1', ip: '1.2.3.4' }, tid);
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

    const result = await controller.create(dto, user, 'u1', undefined, '1.2.3.4');

    expect(mockSvc.create).toHaveBeenCalledWith(dto, { ...user, sub: 'u1', ip: '1.2.3.4' }, undefined);
    expect(result).toEqual({ success: true, message: 'Cerca geográfica criada com sucesso', data: { id: 'g1', ...dto } });
  });

  it('update repassa id, dto, usuário e userId', async () => {
    const dto = { nome: 'Renomeada' } as any;
    mockSvc.update.mockResolvedValue({ id: 'g1', ...dto });

    const result = await controller.update('g1', dto, user, 'u1', '1.2.3.4');

    expect(mockSvc.update).toHaveBeenCalledWith('g1', dto, { ...user, sub: 'u1', ip: '1.2.3.4' });
    expect(result).toEqual({ success: true, message: 'Cerca geográfica atualizada', data: { id: 'g1', ...dto } });
  });

  it('duplicate repassa id, usuário e userId', async () => {
    mockSvc.duplicate.mockResolvedValue({ id: 'g2' });

    const result = await controller.duplicate('g1', user, 'u1', '1.2.3.4');

    expect(mockSvc.duplicate).toHaveBeenCalledWith('g1', { ...user, sub: 'u1', ip: '1.2.3.4' });
    expect(result).toEqual({ success: true, message: 'Cerca duplicada com sucesso', data: { id: 'g2' } });
  });

  it('toggleActive repassa id, usuário e userId', async () => {
    mockSvc.toggleActive.mockResolvedValue({ id: 'g1', ativo: false });

    const result = await controller.toggleActive('g1', user, 'u1', '1.2.3.4');

    expect(mockSvc.toggleActive).toHaveBeenCalledWith('g1', { ...user, sub: 'u1', ip: '1.2.3.4' });
    expect(result).toEqual({ success: true, data: { id: 'g1', ativo: false } });
  });

  it('remove repassa id, usuário e userId', async () => {
    mockSvc.remove.mockResolvedValue(undefined);

    const result = await controller.remove('g1', user, 'u1', '1.2.3.4');

    expect(mockSvc.remove).toHaveBeenCalledWith('g1', { ...user, sub: 'u1', ip: '1.2.3.4' });
    expect(result).toEqual({ success: true, message: 'Cerca geográfica removida' });
  });
});
