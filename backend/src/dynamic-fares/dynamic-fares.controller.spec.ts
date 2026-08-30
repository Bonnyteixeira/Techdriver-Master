import { Test, TestingModule } from '@nestjs/testing';
import { DynamicFaresController } from './dynamic-fares.controller';
import { DynamicFaresService } from './dynamic-fares.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const user = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 't1' };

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
    mockSvc.list.mockResolvedValue([{ id: 'r1' }]);
    const result = await controller.list(user, 'outro-tenant');
    expect(mockSvc.list).toHaveBeenCalledWith('t1');
    expect(result).toEqual({ success: true, data: [{ id: 'r1' }] });
  });

  it('list de papel Matriz respeita o ?tenantId escolhido', async () => {
    mockSvc.list.mockResolvedValue([{ id: 'r2' }]);
    await controller.list({ sub: 'm1', role: Role.MASTER_ADMIN, tenantId: null } as any, 't9');
    expect(mockSvc.list).toHaveBeenCalledWith('t9');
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

  it('create cria a regra vinculada ao tenant e ao requester', async () => {
    const dto = { nome: 'Pico da manhã' } as any;
    mockSvc.create.mockResolvedValue({ id: 'r1', ...dto });
    const result = await controller.create('t1', dto, user);
    expect(mockSvc.create).toHaveBeenCalledWith('t1', dto, user);
    expect(result).toEqual({ success: true, message: 'Regra criada com sucesso', data: { id: 'r1', ...dto } });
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
