import { Test, TestingModule } from '@nestjs/testing';
import { RoyaltiesController } from './royalties.controller';
import { RoyaltiesSchedulerService } from './royalties-scheduler.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockScheduler = {
  runMonthlyCalculation: jest.fn(),
};

describe('RoyaltiesController', () => {
  let controller: RoyaltiesController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RoyaltiesController],
      providers: [{ provide: RoyaltiesSchedulerService, useValue: mockScheduler }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<RoyaltiesController>(RoyaltiesController);
    jest.clearAllMocks();
  });

  describe('calculateMonthly', () => {
    it('converte month/year de string para número antes de repassar ao scheduler', async () => {
      mockScheduler.runMonthlyCalculation.mockResolvedValue([{ tenantId: 't1' }, { tenantId: 't2' }]);

      const result = await controller.calculateMonthly('6', '2026');

      expect(mockScheduler.runMonthlyCalculation).toHaveBeenCalledWith(6, 2026);
      expect(result).toEqual({
        success: true,
        message: 'Cálculo realizado para 2 franquia(s)',
        data: [{ tenantId: 't1' }, { tenantId: 't2' }],
      });
    });

    it('repassa undefined quando month/year não são informados (usa padrão do service)', async () => {
      mockScheduler.runMonthlyCalculation.mockResolvedValue([]);

      await controller.calculateMonthly();

      expect(mockScheduler.runMonthlyCalculation).toHaveBeenCalledWith(undefined, undefined);
    });
  });

  describe('status', () => {
    it('retorna active=true e o próximo dia 1 às 00h', () => {
      const result = controller.status();

      expect(result.success).toBe(true);
      expect(result.data.active).toBe(true);
      expect(result.data.schedule).toContain('Dia 1');
      expect(new Date(result.data.nextRun).getDate()).toBe(1);
    });
  });
});
