import { Test, TestingModule } from '@nestjs/testing';
import { PaymentRoutingRulesController } from './payment-routing-rules.controller';
import { PaymentRoutingRulesService } from './payment-routing-rules.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const mockSvc = { get: jest.fn(), update: jest.fn() };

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

  it('get() trava franquia no próprio tenant', async () => {
    mockSvc.get.mockResolvedValue({});
    await controller.get({ role: Role.TENANT_ADMIN, tenantId: 't1' }, 't2');
    expect(mockSvc.get).toHaveBeenCalledWith('t1');
  });

  it('update() repassa o patch pro escopo resolvido', async () => {
    mockSvc.update.mockResolvedValue({});
    const patch = { pix: 'tpp-1' };
    await controller.update({ role: Role.MASTER_ADMIN, tenantId: undefined }, patch, 't2');
    expect(mockSvc.update).toHaveBeenCalledWith('t2', patch);
  });
});
