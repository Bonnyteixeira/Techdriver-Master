import { Test, TestingModule } from '@nestjs/testing';
import { PaymentRoutingRulesController } from './payment-routing-rules.controller';
import { PaymentRoutingRulesService } from './payment-routing-rules.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';
import { ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';

const allowGuard = { canActivate: () => true };
const mockSvc = { list: jest.fn(), upsert: jest.fn(), remove: jest.fn() };

describe('PaymentRoutingRulesController', () => {
  let controller: PaymentRoutingRulesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentRoutingRulesController],
      providers: [{ provide: PaymentRoutingRulesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get(PaymentRoutingRulesController);
    jest.clearAllMocks();
  });

  it('list() trava franquia no próprio tenant, ignorando o tenantId da query', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.TENANT_ADMIN, tenantId: 't1' }, 't2');
    expect(mockSvc.list).toHaveBeenCalledWith('t1');
  });

  it('list() deixa a Matriz consultar qualquer tenant via query', async () => {
    mockSvc.list.mockResolvedValue([]);
    await controller.list({ role: Role.MASTER_ADMIN, tenantId: undefined }, 't2');
    expect(mockSvc.list).toHaveBeenCalledWith('t2');
  });

  it('upsert() repassa o dto pro escopo resolvido', async () => {
    mockSvc.upsert.mockResolvedValue({});
    const dto = { contexto: ContextoNegocio.CORRIDA, metodoPagamento: MetodoPagamento.PIX, gatewayPrioridade1: 'tpp-1' };
    await controller.upsert({ role: Role.MASTER_ADMIN, tenantId: undefined }, dto, 't2');
    expect(mockSvc.upsert).toHaveBeenCalledWith('t2', dto);
  });

  it('remove() repassa o id e o usuário autenticado', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const user = { role: Role.TENANT_ADMIN, tenantId: 't1' };
    await controller.remove('rule-1', user as any);
    expect(mockSvc.remove).toHaveBeenCalledWith('rule-1', user);
  });
});
