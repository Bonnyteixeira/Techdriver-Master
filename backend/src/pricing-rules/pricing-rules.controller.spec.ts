import { Test, TestingModule } from '@nestjs/testing';
import { PricingRulesController } from './pricing-rules.controller';
import { PricingRulesService } from './pricing-rules.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  findActive: jest.fn(),
  upsert: jest.fn(),
  calculateFare: jest.fn(),
};

describe('PricingRulesController', () => {
  let controller: PricingRulesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PricingRulesController],
      providers: [{ provide: PricingRulesService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<PricingRulesController>(PricingRulesController);
    jest.clearAllMocks();
  });

  it('findActive retorna a regra ativa do tenant', async () => {
    mockSvc.findActive.mockResolvedValue({ id: 'pr1', baseFare: 5 });
    const result = await controller.findActive('t1');
    expect(mockSvc.findActive).toHaveBeenCalledWith('t1');
    expect(result).toEqual({ success: true, data: { id: 'pr1', baseFare: 5 } });
  });

  it('upsert cria/atualiza a regra do tenant', async () => {
    const dto = { baseFare: 6 } as any;
    mockSvc.upsert.mockResolvedValue({ id: 'pr1', ...dto });
    const result = await controller.upsert('t1', dto);
    expect(mockSvc.upsert).toHaveBeenCalledWith('t1', dto);
    expect(result).toEqual({ success: true, message: 'Regra de tarifação atualizada', data: { id: 'pr1', ...dto } });
  });

  describe('simulate', () => {
    it('converte km/minutos para número antes de calcular', async () => {
      mockSvc.calculateFare.mockResolvedValue(32.5);

      const result = await controller.simulate('t1', '10', '20');

      expect(mockSvc.calculateFare).toHaveBeenCalledWith('t1', 10, 20);
      expect(result).toEqual({ success: true, data: { estimatedFare: 32.5 } });
    });

    it('usa 0 quando km/minutos não são números válidos', async () => {
      mockSvc.calculateFare.mockResolvedValue(0);

      await controller.simulate('t1', 'abc', '');

      expect(mockSvc.calculateFare).toHaveBeenCalledWith('t1', 0, 0);
    });
  });
});
