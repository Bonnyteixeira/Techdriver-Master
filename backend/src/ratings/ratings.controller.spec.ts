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
    it('registra a avaliação e envelopa com mensagem de sucesso', async () => {
      const dto = { corridaId: 'c1', target: RatingTarget.DRIVER, toUserId: 'm1', nota: 5 } as any;
      mockRatingsService.create.mockResolvedValue({ id: 'rt1', ...dto });

      const result = await controller.create(dto);

      expect(mockRatingsService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual({ success: true, message: 'Avaliação registrada com sucesso', data: { id: 'rt1', ...dto } });
    });
  });

  describe('findAll', () => {
    it('repassa todos os filtros e paginação numérica', async () => {
      mockRatingsService.findAll.mockResolvedValue({ data: [{ id: 'rt1' }], total: 1 });

      const result = await controller.findAll('t1', RatingTarget.DRIVER, 'm1', 2 as any, 10 as any);

      expect(mockRatingsService.findAll).toHaveBeenCalledWith('t1', RatingTarget.DRIVER, 'm1', 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'rt1' }], total: 1 });
    });
  });

  describe('getAverage', () => {
    it('retorna a média envelopada junto com userId/target', async () => {
      mockRatingsService.getAverageForUser.mockResolvedValue(4.8);

      const result = await controller.getAverage('m1', RatingTarget.DRIVER);

      expect(mockRatingsService.getAverageForUser).toHaveBeenCalledWith('m1', RatingTarget.DRIVER);
      expect(result).toEqual({ success: true, data: { userId: 'm1', target: RatingTarget.DRIVER, average: 4.8 } });
    });
  });
});
