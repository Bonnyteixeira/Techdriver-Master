import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RatingsService, RatingRequester } from './ratings.service';
import { CreateRatingDto } from './dto/create-rating.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { RatingTarget } from './entities/rating.entity';

const RATINGS_ADMIN_ROLES = [
  Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.AUDITOR_ADMIN,
  Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE,
];

@ApiTags('Ratings')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ratings')
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Post()
  @AllowAnyAuthenticated() // motorista/passageiro avaliam a própria corrida; identidade vem do JWT
  @ApiOperation({ summary: 'Avaliar corrida — POST /ratings (RN-020: escala 1–5)' })
  async create(@Body() dto: CreateRatingDto, @CurrentUser() user: { sub: string; tenantId?: string }) {
    const data = await this.ratingsService.create(dto, user);
    return { success: true, message: 'Avaliação registrada com sucesso', data };
  }

  // M-13: sem @Roles e sem escopo, qualquer autenticado enumerava avaliações
  // de qualquer tenant (fromUserId/toUserId/comment). Agora:
  //  • papéis administrativos → listagem do tenant (Matriz escolhe via
  //    ?tenantId, franquia é travada no próprio);
  //  • DRIVER/PASSENGER → só as avaliações que ELE mesmo emitiu (suporta o
  //    "já avaliei?" do app, que filtra por rideId).
  @Get()
  @AllowAnyAuthenticated() // findAllScoped(user) restringe DRIVER/PASSENGER às avaliações que ELE emitiu
  @ApiOperation({ summary: 'Listar avaliações — GET /ratings' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'target', required: false, enum: RatingTarget })
  @ApiQuery({ name: 'toUserId', required: false })
  @ApiQuery({ name: 'rideId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser() user: RatingRequester & { role: Role },
    @Query('tenantId') tenantId?: string,
    @Query('target') target?: RatingTarget,
    @Query('toUserId') toUserId?: string,
    @Query('rideId') rideId?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.ratingsService.findAllScoped(user, { tenantId, target, toUserId, rideId, page: +page, limit: +limit });
    return { success: true, ...result };
  }

  // RN-076 / D7 — corridas finalizadas ainda avaliáveis (prazo de 7 dias) que
  // o próprio usuário não avaliou: lembrete do passageiro e "avaliar depois"
  // do motorista. Lado decidido pelo papel ativo do JWT.
  @Get('pendentes')
  @Roles(Role.PASSENGER, Role.DRIVER)
  @ApiOperation({ summary: 'Avaliações pendentes do próprio usuário' })
  async pendentes(@CurrentUser() user: RatingRequester & { role: Role }) {
    const data = await this.ratingsService.pendentes(user);
    return { success: true, data };
  }

  @Get('average')
  @Roles(...RATINGS_ADMIN_ROLES)
  @ApiOperation({ summary: 'Média de avaliações por usuário' })
  @ApiQuery({ name: 'userId', required: true })
  @ApiQuery({ name: 'target', required: true, enum: RatingTarget })
  async getAverage(
    @CurrentUser() user: RatingRequester & { role: Role },
    @Query('userId') userId: string,
    @Query('target') target: RatingTarget,
  ) {
    // Achado de auditoria: sem passar `user`, um TENANT_ADMIN/MANAGER/
    // FRANCHISEE de qualquer franquia lia a média de QUALQUER userId,
    // inclusive de outro tenant — ver comentário em RatingsService.getAverageForUser.
    const average = await this.ratingsService.getAverageForUser(userId, target, user);
    return { success: true, data: { userId, target, average } };
  }
}
