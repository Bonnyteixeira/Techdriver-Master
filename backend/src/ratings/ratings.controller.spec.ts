import { Test, TestingModule } from '@nestjs/testing';
import { RatingsController } from './ratings.controller';
import { RatingsService } from './ratings.service';
import { RatingTarget } from './entities/rating.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockRatingsService = {
  create: jest.fn(),
  findAll: jest.fn(),
  findAllScoped: jest.fn(),
  getAverageForUser: jest.fn(),
};

describe('RatingsController', () => {
  let controller: RatingsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RatingsController],
      providers: [{ provide: RatingsService, useValue: mockRatingsService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<RatingsController>(RatingsController);
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('resolve o requester do JWT e repassa junto com o dto pro service', async () => {
      const dto = { rideId: 'c1', target: RatingTarget.DRIVER, score: 5 } as any;
      const user = { sub: 'passenger-user-1', tenantId: 't1' };
      mockRatingsService.create.mockResolvedValue({ id: 'rt1', ...dto });

      const result = await controller.create(dto, user);

      expect(mockRatingsService.create).toHaveBeenCalledWith(dto, user);
      expect(result).toEqual({ success: true, message: 'Avaliação registrada com sucesso', data: { id: 'rt1', ...dto } });
    });
  });

  describe('findAll', () => {
    it('repassa filtros e requester ao findAllScoped', async () => {
      mockRatingsService.findAllScoped.mockResolvedValue({ data: [{ id: 'rt1' }], total: 1 });
      const admin = { sub: 'u1', role: 'MASTER_ADMIN', tenantId: null } as any;

      const result = await controller.findAll(admin, 't1', RatingTarget.DRIVER, 'm1', 'ride-1', 2 as any, 10 as any);

      expect(mockRatingsService.findAllScoped).toHaveBeenCalledWith(admin, {
        tenantId: 't1', target: RatingTarget.DRIVER, toUserId: 'm1', rideId: 'ride-1', page: 2, limit: 10,
      });
      expect(result).toEqual({ success: true, data: [{ id: 'rt1' }], total: 1 });
    });
  });

  describe('getAverage', () => {
    it('retorna a média envelopada junto com userId/target', async () => {
      mockRatingsService.getAverageForUser.mockResolvedValue(4.8);
      const admin = { sub: 'u1', role: 'TENANT_ADMIN', tenantId: 't1' } as any;

      const result = await controller.getAverage(admin, 'm1', RatingTarget.DRIVER);

      expect(mockRatingsService.getAverageForUser).toHaveBeenCalledWith('m1', RatingTarget.DRIVER, admin);
      expect(result).toEqual({ success: true, data: { userId: 'm1', target: RatingTarget.DRIVER, average: 4.8 } });
    });
  });
});
