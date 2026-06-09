import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Rating, RatingTarget } from './entities/rating.entity';
import { CreateRatingDto } from './dto/create-rating.dto';

@Injectable()
export class RatingsService {
  constructor(
    @InjectRepository(Rating)
    private readonly repo: Repository<Rating>,
  ) {}

  async create(dto: CreateRatingDto): Promise<Rating> {
    if (dto.score < 1 || dto.score > 5) throw new BadRequestException('Score deve ser entre 1 e 5');
    const existing = await this.repo.findOne({
      where: { rideId: dto.rideId, fromUserId: dto.fromUserId, target: dto.target },
    });
    if (existing) throw new BadRequestException('Avaliação já registrada para esta corrida');
    const rating = this.repo.create(dto);
    return this.repo.save(rating);
  }

  async findAll(tenantId?: string, target?: RatingTarget, toUserId?: string, page = 1, limit = 20) {
    const q = this.repo.createQueryBuilder('r');
    if (tenantId) q.where('r.tenant_id = :tenantId', { tenantId });
    if (target) q.andWhere('r.target = :target', { target });
    if (toUserId) q.andWhere('r.to_user_id = :toUserId', { toUserId });
    const total = await q.getCount();
    const data = await q.skip((page - 1) * limit).take(limit).orderBy('r.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async getAverageForUser(userId: string, target: RatingTarget): Promise<number> {
    const result = await this.repo
      .createQueryBuilder('r')
      .select('AVG(r.score)', 'avg')
      .where('r.to_user_id = :userId', { userId })
      .andWhere('r.target = :target', { target })
      .getRawOne();
    return parseFloat(result?.avg ?? '0');
  }
}
