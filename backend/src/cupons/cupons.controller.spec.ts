import { Test, TestingModule } from '@nestjs/testing';
import { CuponsController } from './cupons.controller';
import { CuponsService } from './cupons.service';
import { CupomStatus } from './entities/cupom.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const user = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 't1' };

const mockService = {
  create: jest.fn(),
  findAll: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  ativar: jest.fn(),
  desativar: jest.fn(),
  remover: jest.fn(),
  validar: jest.fn(),
};

describe('CuponsController', () => {
  let controller: CuponsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CuponsController],
      providers: [{ provide: CuponsService, useValue: mockService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<CuponsController>(CuponsController);
    jest.clearAllMocks();
  });

  it('create repassa o usuário autenticado ao service', async () => {
    const dto = { codigo: 'PROMO10' } as any;
    mockService.create.mockResolvedValue({ id: 'c1', ...dto });
    const result = await controller.create(dto, user);
    expect(mockService.create).toHaveBeenCalledWith(dto, user);
    expect(result).toEqual({ success: true, message: 'Cupom criado com sucesso', data: { id: 'c1', ...dto } });
  });

  it('findAll repassa o usuário e os filtros ao service', async () => {
    mockService.findAll.mockResolvedValue({ data: [{ id: 'c1' }], meta: { total: 1 } });
    const result = await controller.findAll(user, 't1', CupomStatus.ATIVO, 2 as any, 10 as any);
    expect(mockService.findAll).toHaveBeenCalledWith({ user, tenantId: 't1', status: CupomStatus.ATIVO, page: 2, limit: 10 });
    expect(result).toEqual({ success: true, data: [{ id: 'c1' }], meta: { total: 1 } });
  });

  it('findOne repassa o usuário ao service', async () => {
    mockService.findOne.mockResolvedValue({ id: 'c1' });
    const result = await controller.findOne('c1', user);
    expect(mockService.findOne).toHaveBeenCalledWith('c1', user);
    expect(result).toEqual({ success: true, data: { id: 'c1' } });
  });

  it('update repassa o usuário ao service', async () => {
    const dto = { descricao: '15%' } as any;
    mockService.update.mockResolvedValue({ id: 'c1', ...dto });
    const result = await controller.update('c1', dto, user);
    expect(mockService.update).toHaveBeenCalledWith('c1', dto, user);
    expect(result).toEqual({ success: true, message: 'Cupom atualizado', data: { id: 'c1', ...dto } });
  });

  it('ativar / desativar repassam o usuário', async () => {
    mockService.ativar.mockResolvedValue({ id: 'c1', status: CupomStatus.ATIVO });
    mockService.desativar.mockResolvedValue({ id: 'c1', status: CupomStatus.INATIVO });
    await controller.ativar('c1', user);
    await controller.desativar('c1', user);
    expect(mockService.ativar).toHaveBeenCalledWith('c1', user);
    expect(mockService.desativar).toHaveBeenCalledWith('c1', user);
  });

  it('remover repassa o usuário e não retorna corpo', async () => {
    mockService.remover.mockResolvedValue(undefined);
    const result = await controller.remover('c1', user);
    expect(mockService.remover).toHaveBeenCalledWith('c1', user);
    expect(result).toBeUndefined();
  });

  it('validar repassa dto + usuário e envelopa o resultado', async () => {
    const dto = { codigo: 'PROMO10', passageiroId: 'p1' } as any;
    mockService.validar.mockResolvedValue({ valido: true, desconto: 5 });
    const result = await controller.validar(dto, user);
    expect(mockService.validar).toHaveBeenCalledWith(dto, user);
    expect(result).toEqual({ success: true, data: { valido: true, desconto: 5 } });
  });
});
