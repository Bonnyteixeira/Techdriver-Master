import { Test, TestingModule } from '@nestjs/testing';
import { DynamicFaresController } from './dynamic-fares.controller';
import { DynamicFaresService } from './dynamic-fares.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const user = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 't1' };
// papéis Matriz agora validam o ?tenantId= (parameter-pollution guard) — usar UUID real
const T9 = '99999999-9999-4999-8999-999999999999';

const mockSvc = {
  list: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  toggleActive: jest.fn(),
  duplicate: jest.fn(),
  remove: jest.fn(),
};

describe('DynamicFaresController', () => {
  let controller: DynamicFaresController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DynamicFaresController],
      providers: [{ provide: DynamicFaresService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<DynamicFaresController>(DynamicFaresController);
    jest.clearAllMocks();
  });

  it('list de papel de franquia é travado no próprio tenant, ignorando ?tenantId', async () => {
    mockSvc.list.mockResolvedValue({ items: [{ id: 'r1' }], nextCursor: null });
    const result = await controller.list(user, 'outro-tenant');
    expect(mockSvc.list).toHaveBeenCalledWith('t1', { limit: undefined, cursor: undefined });
    expect(result).toEqual({ success: true, data: [{ id: 'r1' }], meta: { nextCursor: null, count: 1 } });
  });

  it('list de papel Matriz respeita o ?tenantId escolhido', async () => {
    mockSvc.list.mockResolvedValue({ items: [{ id: 'r2' }], nextCursor: null });
    await controller.list({ sub: 'm1', role: Role.MASTER_ADMIN, tenantId: null } as any, T9);
    expect(mockSvc.list).toHaveBeenCalledWith(T9, { limit: undefined, cursor: undefined });
  });

  it('list de papel de franquia SEM tenant no token é negado (fail-closed)', async () => {
    await expect(
      controller.list({ sub: 'x', role: Role.FRANCHISEE, tenantId: null } as any, 't1'),
    ).rejects.toThrow();
    expect(mockSvc.list).not.toHaveBeenCalled();
  });

  it('findOne retorna a regra encontrada, repassando o requester', async () => {
    mockSvc.findOne.mockResolvedValue({ id: 'r1' });
    const result = await controller.findOne('r1', user);
    expect(mockSvc.findOne).toHaveBeenCalledWith('r1', user);
    expect(result).toEqual({ success: true, data: { id: 'r1' } });
  });

  it('create de papel de franquia trava no tenant do JWT, ignorando ?tenantId', async () => {
    const dto = { nome: 'Pico da manhã' } as any;
    mockSvc.create.mockResolvedValue({ id: 'r1', ...dto });
    const result = await controller.create(user, dto, 'outro-tenant');
    expect(mockSvc.create).toHaveBeenCalledWith('t1', dto, user);
    expect(result).toEqual({ success: true, message: 'Regra criada com sucesso', data: { id: 'r1', ...dto } });
  });

  it('create de papel Matriz usa o ?tenantId escolhido', async () => {
    const dto = { nome: 'Rede' } as any;
    mockSvc.create.mockResolvedValue({ id: 'r9', ...dto });
    await controller.create({ sub: 'm1', role: Role.MASTER_ADMIN, tenantId: null } as any, dto, T9);
    expect(mockSvc.create).toHaveBeenCalledWith(T9, dto, expect.anything());
  });

  it('create de papel Matriz sem tenant alvo é rejeitado (400)', async () => {
    await expect(
      controller.create({ sub: 'm1', role: Role.MASTER_ADMIN, tenantId: null } as any, { nome: 'x' } as any, undefined),
    ).rejects.toThrow();
    expect(mockSvc.create).not.toHaveBeenCalled();
  });

  it('create de papel de franquia SEM tenant no token é negado (fail-closed)', async () => {
    await expect(
      controller.create({ sub: 'x', role: Role.FRANCHISEE, tenantId: null } as any, { nome: 'x' } as any, 't1'),
    ).rejects.toThrow();
    expect(mockSvc.create).not.toHaveBeenCalled();
  });

  it('update atualiza a regra', async () => {
    const dto = { nome: 'Atualizada' } as any;
    mockSvc.update.mockResolvedValue({ id: 'r1', ...dto });
    const result = await controller.update('r1', dto, user);
    expect(mockSvc.update).toHaveBeenCalledWith('r1', dto, user);
    expect(result).toEqual({ success: true, message: 'Regra atualizada com sucesso', data: { id: 'r1', ...dto } });
  });

  it('toggleActive alterna o status', async () => {
    mockSvc.toggleActive.mockResolvedValue({ id: 'r1', ativo: false });
    const result = await controller.toggleActive('r1', user);
    expect(mockSvc.toggleActive).toHaveBeenCalledWith('r1', user);
    expect(result).toEqual({ success: true, message: 'Status atualizado', data: { id: 'r1', ativo: false } });
  });

  it('duplicate duplica a regra', async () => {
    mockSvc.duplicate.mockResolvedValue({ id: 'r2' });
    const result = await controller.duplicate('r1', user);
    expect(mockSvc.duplicate).toHaveBeenCalledWith('r1', user);
    expect(result).toEqual({ success: true, message: 'Regra duplicada com sucesso', data: { id: 'r2' } });
  });

  it('remove remove a regra', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const result = await controller.remove('r1', user);
    expect(mockSvc.remove).toHaveBeenCalledWith('r1', user);
    expect(result).toEqual({ success: true, message: 'Regra removida' });
  });
});
