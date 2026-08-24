import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RatingsService } from './ratings.service';
import { CreateRatingDto } from './dto/create-rating.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RatingTarget } from './entities/rating.entity';

@ApiTags('Ratings')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ratings')
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Post()
  @ApiOperation({ summary: 'Avaliar corrida — POST /ratings (RN-020: escala 1–5)' })
  async create(@Body() dto: CreateRatingDto, @CurrentUser() user: { sub: string; tenantId?: string }) {
    const data = await this.ratingsService.create(dto, user);
    return { success: true, message: 'Avaliação registrada com sucesso', data };
  }

  @Get()
  @ApiOperation({ summary: 'Listar avaliações — GET /ratings' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'target', required: false, enum: RatingTarget })
  @ApiQuery({ name: 'toUserId', required: false })
  @ApiQuery({ name: 'rideId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('target') target?: RatingTarget,
    @Query('toUserId') toUserId?: string,
    @Query('rideId') rideId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.ratingsService.findAll(tenantId, target, toUserId, rideId, +page, +limit);
    return { success: true, ...result };
  }

  @Get('average')
  @ApiOperation({ summary: 'Média de avaliações por usuário' })
  @ApiQuery({ name: 'userId', required: true })
  @ApiQuery({ name: 'target', required: true, enum: RatingTarget })
  async getAverage(@Query('userId') userId: string, @Query('target') target: RatingTarget) {
    const average = await this.ratingsService.getAverageForUser(userId, target);
    return { success: true, data: { userId, target, average } };
  }
}
