import { Test, TestingModule } from '@nestjs/testing';
import { CuponsVinculadosController } from './cupons-vinculados.controller';
import { CuponsVinculadosService } from './cupons-vinculados.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { listPorPassageiro: jest.fn(), listAll: jest.fn(), vincular: jest.fn(), remover: jest.fn() };

describe('CuponsVinculadosController', () => {
  let controller: CuponsVinculadosController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CuponsVinculadosController],
      providers: [{ provide: CuponsVinculadosService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get(CuponsVinculadosController);
    jest.clearAllMocks();
  });

  it('list() com passageiroId busca só os vínculos daquele passageiro', async () => {
    mockSvc.listPorPassageiro.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 't1' }, undefined, 'p1');
    expect(mockSvc.listPorPassageiro).toHaveBeenCalledWith('p1');
    expect(mockSvc.listAll).not.toHaveBeenCalled();
  });

  it('list() sem passageiroId usa o escopo resolvido (tenant travado pra franquia)', async () => {
    mockSvc.listAll.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 't1' }, 't2', undefined);
    expect(mockSvc.listAll).toHaveBeenCalledWith('t1');
  });

  it('vincular() delega ao service', async () => {
    mockSvc.vincular.mockResolvedValue({ id: 'vinc-1' });
    const dto = { passageiroId: 'p1', cupomId: 'c1' };
    const result = await controller.vincular(dto as any);
    expect(mockSvc.vincular).toHaveBeenCalledWith(dto);
    expect(result.success).toBe(true);
  });

  it('remover() delega ao service', async () => {
    const result = await controller.remover('vinc-1');
    expect(mockSvc.remover).toHaveBeenCalledWith('vinc-1');
    expect(result).toEqual({ success: true, message: 'Cupom removido' });
  });
});
