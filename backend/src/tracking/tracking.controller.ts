import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TrackingService, RequestingUser } from './tracking.service';
import { UpdateLocationDto } from './dto/update-location.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Localização em tempo real é dado sensível (segurança física) — restrito a quem
// opera dashboards (corridas-tempo-real/central-operacional-live), nunca DRIVER/PASSENGER
// lendo localização de terceiros (DRIVER só reporta a própria via POST /location).
const TRACKING_READ_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Tracking')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tracking')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Post('location')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar localização — POST /tracking/location' })
  async updateLocation(@Body() dto: UpdateLocationDto) {
    const data = await this.trackingService.updateLocation(dto);
    return { success: true, data };
  }

  @Get(':rideId')
  @Roles(...TRACKING_READ_ROLES)
  @ApiOperation({ summary: 'Localização atual da corrida — GET /tracking/:rideId' })
  async getLatestByRide(@Param('rideId') rideId: string, @CurrentUser() user: RequestingUser) {
    const data = await this.trackingService.getLatestByRide(rideId, user);
    return { success: true, data };
  }

  @Get(':rideId/history')
  @Roles(...TRACKING_READ_ROLES)
  @ApiOperation({ summary: 'Histórico de localização da corrida' })
  @ApiQuery({ name: 'limit', required: false })
  async getHistory(@Param('rideId') rideId: string, @CurrentUser() user: RequestingUser, @Query('limit') limit = 100) {
    const data = await this.trackingService.getHistoryByRide(rideId, user, +limit);
    return { success: true, data };
  }

  @Get('driver/:driverId/latest')
  @Roles(...TRACKING_READ_ROLES)
  @ApiOperation({ summary: 'Última localização do motorista' })
  async getLatestByDriver(@Param('driverId') driverId: string, @CurrentUser() user: RequestingUser) {
    const data = await this.trackingService.getLatestByDriver(driverId, user);
    return { success: true, data };
  }

  @Get('drivers/online')
  @Roles(...TRACKING_READ_ROLES)
  @ApiOperation({ summary: 'Motoristas online (últimos 5 min) — GET /tracking/drivers/online' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getDriversOnline(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.trackingService.getDriversOnline(user, tenantId);
    return { success: true, data };
  }

  @Get('drivers/positions')
  @Roles(...TRACKING_READ_ROLES)
  @ApiOperation({ summary: 'Última posição conhecida de cada motorista (ping nas últimas 24h) — para mapas ao vivo' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getDriverPositions(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.trackingService.getDriverPositions(user, tenantId);
    return { success: true, data };
  }

  @Get('route/calculate')
  @ApiOperation({ summary: 'Calcular rota entre dois pontos' })
  @ApiQuery({ name: 'originLat', required: true })
  @ApiQuery({ name: 'originLng', required: true })
  @ApiQuery({ name: 'destLat', required: true })
  @ApiQuery({ name: 'destLng', required: true })
  async calculateRoute(
    @Query('originLat') originLat: string,
    @Query('originLng') originLng: string,
    @Query('destLat') destLat: string,
    @Query('destLng') destLng: string,
  ) {
    const data = await this.trackingService.calculateRoute(+originLat, +originLng, +destLat, +destLng);
    return { success: true, data };
  }
}
