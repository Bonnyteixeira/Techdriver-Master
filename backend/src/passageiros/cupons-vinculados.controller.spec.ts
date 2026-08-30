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

  it('list() com passageiroId busca só os vínculos daquele passageiro, repassando o requester', async () => {
    mockSvc.listPorPassageiro.mockResolvedValue([]);
    const u = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' } as any;
    await controller.list(u, undefined, 'p1');
    expect(mockSvc.listPorPassageiro).toHaveBeenCalledWith('p1', u);
    expect(mockSvc.listAll).not.toHaveBeenCalled();
  });

  it('list() sem passageiroId usa o escopo resolvido (tenant travado pra franquia)', async () => {
    mockSvc.listAll.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 't1' }, 't2', undefined);
    expect(mockSvc.listAll).toHaveBeenCalledWith('t1');
  });

  it('vincular() delega dto + requester ao service', async () => {
    mockSvc.vincular.mockResolvedValue({ id: 'vinc-1' });
    const dto = { passageiroId: 'p1', cupomId: 'c1' };
    const u = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' } as any;
    const result = await controller.vincular(dto as any, u);
    expect(mockSvc.vincular).toHaveBeenCalledWith(dto, u);
    expect(result.success).toBe(true);
  });

  it('remover() delega id + requester ao service', async () => {
    const u = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u1' } as any;
    const result = await controller.remover('vinc-1', u);
    expect(mockSvc.remover).toHaveBeenCalledWith('vinc-1', u);
    expect(result).toEqual({ success: true, message: 'Cupom removido' });
  });
});
