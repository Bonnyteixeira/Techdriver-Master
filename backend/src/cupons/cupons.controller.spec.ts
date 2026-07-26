import { Test, TestingModule } from '@nestjs/testing';
import { CuponsController } from './cupons.controller';
import { CuponsService } from './cupons.service';
import { CupomStatus } from './entities/cupom.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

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

  it('create cria o cupom', async () => {
    const dto = { codigo: 'PROMO10' } as any;
    mockService.create.mockResolvedValue({ id: 'c1', ...dto });
    const result = await controller.create(dto);
    expect(mockService.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ success: true, message: 'Cupom criado com sucesso', data: { id: 'c1', ...dto } });
  });

  it('findAll empacota filtros e converte paginação para número', async () => {
    mockService.findAll.mockResolvedValue({ data: [{ id: 'c1' }], total: 1 });
    const result = await controller.findAll('t1', CupomStatus.ATIVO, 2 as any, 10 as any);
    expect(mockService.findAll).toHaveBeenCalledWith({ tenantId: 't1', status: CupomStatus.ATIVO, page: 2, limit: 10 });
    expect(result).toEqual({ success: true, data: [{ id: 'c1' }], total: 1 });
  });

  it('findOne retorna o cupom encontrado', async () => {
    mockService.findOne.mockResolvedValue({ id: 'c1' });
    const result = await controller.findOne('c1');
    expect(mockService.findOne).toHaveBeenCalledWith('c1');
    expect(result).toEqual({ success: true, data: { id: 'c1' } });
  });

  it('update atualiza o cupom', async () => {
    const dto = { desconto: 15 } as any;
    mockService.update.mockResolvedValue({ id: 'c1', ...dto });
    const result = await controller.update('c1', dto);
    expect(mockService.update).toHaveBeenCalledWith('c1', dto);
    expect(result).toEqual({ success: true, message: 'Cupom atualizado', data: { id: 'c1', ...dto } });
  });

  it('ativar ativa o cupom', async () => {
    mockService.ativar.mockResolvedValue({ id: 'c1', status: CupomStatus.ATIVO });
    const result = await controller.ativar('c1');
    expect(mockService.ativar).toHaveBeenCalledWith('c1');
    expect(result).toEqual({ success: true, message: 'Cupom ativado', data: { id: 'c1', status: CupomStatus.ATIVO } });
  });

  it('desativar desativa o cupom', async () => {
    mockService.desativar.mockResolvedValue({ id: 'c1', status: CupomStatus.INATIVO });
    const result = await controller.desativar('c1');
    expect(mockService.desativar).toHaveBeenCalledWith('c1');
    expect(result).toEqual({ success: true, message: 'Cupom desativado', data: { id: 'c1', status: CupomStatus.INATIVO } });
  });

  it('remover remove o cupom sem retornar corpo', async () => {
    mockService.remover.mockResolvedValue(undefined);
    const result = await controller.remover('c1');
    expect(mockService.remover).toHaveBeenCalledWith('c1');
    expect(result).toBeUndefined();
  });

  it('validar repassa o dto e envelopa o resultado', async () => {
    const dto = { codigo: 'PROMO10', corridaId: 'r1' } as any;
    mockService.validar.mockResolvedValue({ valido: true, valorDesconto: 5 });
    const result = await controller.validar(dto);
    expect(mockService.validar).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ success: true, data: { valido: true, valorDesconto: 5 } });
  });
});
