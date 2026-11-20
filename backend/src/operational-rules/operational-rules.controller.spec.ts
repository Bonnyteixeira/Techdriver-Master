import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Test, TestingModule } from '@nestjs/testing';
import { OperationalRulesController } from './operational-rules.controller';
import { OperationalRulesService } from './operational-rules.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), resolve: jest.fn(), upsert: jest.fn(), remove: jest.fn(), resolveComoMotorista: jest.fn() };

describe('OperationalRulesController', () => {
  let controller: OperationalRulesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OperationalRulesController],
      providers: [{ provide: OperationalRulesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get(OperationalRulesController);
    jest.clearAllMocks();
  });

  it('list() trava franquia no próprio tenant', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 't1' }, 't2');
    expect(mockSvc.list).toHaveBeenCalledWith('t1');
  });

  it('resolver() repassa contexto+categoria+cidade', async () => {
    mockSvc.resolve.mockResolvedValue({});
    await controller.resolver({ role: Role.MASTER_ADMIN, tenantId: undefined }, 't2', 'SUV', 'São Paulo');
    expect(mockSvc.resolve).toHaveBeenCalledWith('t2', 'SUV', 'São Paulo');
  });

  it('upsert() repassa o dto e o usuário pro escopo resolvido', async () => {
    mockSvc.upsert.mockResolvedValue({});
    const dto = { percentualMotorista: 80 };
    const user = { sub: 'm1', role: Role.MASTER_ADMIN, tenantId: undefined };
    await controller.upsert(user as any, dto as any, 't2');
    expect(mockSvc.upsert).toHaveBeenCalledWith('t2', dto, user);
  });

  it('remove() repassa o id e o usuário', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const user = { sub: 'm1', role: Role.MASTER_ADMIN, tenantId: undefined };
    await controller.remove('regra-1', user as any);
    expect(mockSvc.remove).toHaveBeenCalledWith('regra-1', user);
  });

  it('minhaModalidade() resolve pelo motorista logado e devolve só os campos relevantes pra Carteira', async () => {
    mockSvc.resolveComoMotorista.mockResolvedValue({
      id: 'regra-1', modeloOperacao: 'PERCENTUAL', percentualMotorista: '80.00', percentualFranquia: 15, percentualMatriz: 5, timingRepasse: 'SEMANAL',
    });
    const result = await controller.minhaModalidade({ sub: 'user-1' });
    expect(mockSvc.resolveComoMotorista).toHaveBeenCalledWith('user-1');
    expect(result).toEqual({
      success: true,
      data: { modeloOperacao: 'PERCENTUAL', percentualMotorista: 80, timingRepasse: 'SEMANAL' },
    });
  });
});
