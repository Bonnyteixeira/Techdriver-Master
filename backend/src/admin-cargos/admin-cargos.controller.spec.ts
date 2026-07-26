import { Test, TestingModule } from '@nestjs/testing';
import { AdminCargosController } from './admin-cargos.controller';
import { AdminCargosService } from './admin-cargos.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  list: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  duplicate: jest.fn(),
  remove: jest.fn(),
};

describe('AdminCargosController', () => {
  let controller: AdminCargosController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminCargosController],
      providers: [{ provide: AdminCargosService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<AdminCargosController>(AdminCargosController);
    jest.clearAllMocks();
  });

  it('list retorna os cargos do tenant', async () => {
    mockSvc.list.mockResolvedValue([{ id: 'cg1' }]);
    await expect(controller.list('t1')).resolves.toEqual({ success: true, data: [{ id: 'cg1' }] });
    expect(mockSvc.list).toHaveBeenCalledWith('t1');
  });

  it('findOne retorna o cargo encontrado', async () => {
    mockSvc.findOne.mockResolvedValue({ id: 'cg1' });
    await expect(controller.findOne('cg1')).resolves.toEqual({ success: true, data: { id: 'cg1' } });
  });

  it('create cria o cargo vinculado ao tenant', async () => {
    const dto = { nome: 'Supervisor' } as any;
    mockSvc.create.mockResolvedValue({ id: 'cg1', ...dto });
    const result = await controller.create('t1', dto);
    expect(mockSvc.create).toHaveBeenCalledWith('t1', dto);
    expect(result).toEqual({ success: true, message: 'Cargo criado com sucesso', data: { id: 'cg1', ...dto } });
  });

  it('update atualiza o cargo', async () => {
    const dto = { nome: 'Renomeado' } as any;
    mockSvc.update.mockResolvedValue({ id: 'cg1', ...dto });
    const result = await controller.update('cg1', dto);
    expect(mockSvc.update).toHaveBeenCalledWith('cg1', dto);
    expect(result).toEqual({ success: true, message: 'Cargo atualizado', data: { id: 'cg1', ...dto } });
  });

  it('duplicate duplica o cargo', async () => {
    mockSvc.duplicate.mockResolvedValue({ id: 'cg2' });
    const result = await controller.duplicate('cg1');
    expect(mockSvc.duplicate).toHaveBeenCalledWith('cg1');
    expect(result).toEqual({ success: true, message: 'Cargo duplicado com sucesso', data: { id: 'cg2' } });
  });

  it('remove remove o cargo', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const result = await controller.remove('cg1');
    expect(mockSvc.remove).toHaveBeenCalledWith('cg1');
    expect(result).toEqual({ success: true, message: 'Cargo removido' });
  });
});
