import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException } from '@nestjs/common';
import { RatingsService } from './ratings.service';
import { Rating, RatingTarget } from './entities/rating.entity';

const mockRating: Partial<Rating> = {
  id: 'rating-uuid-1',
  rideId: 'ride-uuid-1',
  tenantId: 'tenant-1',
  fromUserId: 'passenger-uuid-1',
  toUserId: 'driver-uuid-1',
  target: RatingTarget.DRIVER,
  score: 5,
  comment: 'Ótimo motorista!',
};

// QueryBuilder chain mock
const qbMock: any = {
  where: jest.fn(),
  andWhere: jest.fn(),
  select: jest.fn(),
  skip: jest.fn(),
  take: jest.fn(),
  orderBy: jest.fn(),
  getCount: jest.fn(),
  getMany: jest.fn(),
  getRawOne: jest.fn(),
};
Object.values(qbMock).forEach((fn: any) => {
  if (typeof fn === 'function') fn.mockReturnValue(qbMock);
});

const mockRepo = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(qbMock),
};

describe('RatingsService', () => {
  let service: RatingsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RatingsService,
        { provide: getRepositoryToken(Rating), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<RatingsService>(RatingsService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(qbMock);
    Object.values(qbMock).forEach((fn: any) => {
      if (typeof fn === 'function') fn.mockReturnValue(qbMock);
    });
  });

  // ────────────────────────────────────────────
  // create
  // ────────────────────────────────────────────
  describe('create', () => {
    it('throws BadRequestException when score is 0 (below minimum)', async () => {
      await expect(service.create({ ...mockRating, score: 0 } as any))
        .rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when score is 6 (above maximum)', async () => {
      await expect(service.create({ ...mockRating, score: 6 } as any))
        .rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when rating already exists for this ride+user+target', async () => {
      mockRepo.findOne.mockResolvedValue(mockRating);
      await expect(service.create(mockRating as any)).rejects.toThrow(BadRequestException);
    });

    it('creates and returns rating when score is 1 (lower boundary)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const ratingScore1 = { ...mockRating, score: 1 };
      mockRepo.create.mockReturnValue(ratingScore1);
      mockRepo.save.mockResolvedValue(ratingScore1);
      const result = await service.create(ratingScore1 as any);
      expect(result.score).toBe(1);
      expect(mockRepo.save).toHaveBeenCalledTimes(1);
    });

    it('creates and returns rating when score is 5 (upper boundary)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockReturnValue(mockRating);
      mockRepo.save.mockResolvedValue(mockRating);
      const result = await service.create(mockRating as any);
      expect(result.score).toBe(5);
    });

    it('creates rating without comment (optional field)', async () => {
      const noComment = { ...mockRating, comment: undefined, score: 4 };
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockReturnValue(noComment);
      mockRepo.save.mockResolvedValue(noComment);
      const result = await service.create(noComment as any);
      expect(result.comment).toBeUndefined();
    });

    it('stores correct duplicate-check key (rideId + fromUserId + target)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockReturnValue(mockRating);
      mockRepo.save.mockResolvedValue(mockRating);
      await service.create(mockRating as any);
      expect(mockRepo.findOne).toHaveBeenCalledWith({
        where: {
          rideId: mockRating.rideId,
          fromUserId: mockRating.fromUserId,
          target: mockRating.target,
        },
      });
    });
  });

  // ────────────────────────────────────────────
  // findAll
  // ────────────────────────────────────────────
  describe('findAll', () => {
    it('returns paginated result with correct meta', async () => {
      qbMock.getCount.mockResolvedValue(2);
      qbMock.getMany.mockResolvedValue([mockRating, { ...mockRating, id: 'rating-uuid-2', score: 3 }]);
      const result = await service.findAll();
      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
    });

    it('filters by target=PASSENGER when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll(undefined, RatingTarget.PASSENGER);
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.target = :target', { target: RatingTarget.PASSENGER });
    });

    it('filters by toUserId when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll(undefined, undefined, 'driver-uuid-1');
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.to_user_id = :toUserId', { toUserId: 'driver-uuid-1' });
    });

    it('filters by tenantId when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll('tenant-1');
      expect(qbMock.where).toHaveBeenCalledWith('r.tenant_id = :tenantId', { tenantId: 'tenant-1' });
    });
  });

  // ────────────────────────────────────────────
  // getAverageForUser
  // ────────────────────────────────────────────
  describe('getAverageForUser', () => {
    it('returns parsed average when user has ratings', async () => {
      qbMock.getRawOne.mockResolvedValue({ avg: '4.75' });
      const avg = await service.getAverageForUser('driver-uuid-1', RatingTarget.DRIVER);
      expect(avg).toBe(4.75);
    });

    it('returns 0 when user has no ratings (avg is null)', async () => {
      qbMock.getRawOne.mockResolvedValue({ avg: null });
      const avg = await service.getAverageForUser('new-driver', RatingTarget.DRIVER);
      expect(avg).toBe(0);
    });

    it('returns 0 when getRawOne returns null entirely', async () => {
      qbMock.getRawOne.mockResolvedValue(null);
      const avg = await service.getAverageForUser('new-driver', RatingTarget.DRIVER);
      expect(avg).toBe(0);
    });

    it('filters by target type in query', async () => {
      qbMock.getRawOne.mockResolvedValue({ avg: '3.0' });
      await service.getAverageForUser('passenger-uuid-1', RatingTarget.PASSENGER);
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.target = :target', { target: RatingTarget.PASSENGER });
    });
  });
});
