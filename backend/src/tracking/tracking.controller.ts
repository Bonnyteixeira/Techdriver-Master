import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TrackingService } from './tracking.service';
import { UpdateLocationDto } from './dto/update-location.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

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
  @ApiOperation({ summary: 'Localização atual da corrida — GET /tracking/:rideId' })
  async getLatestByRide(@Param('rideId') rideId: string) {
    const data = await this.trackingService.getLatestByRide(rideId);
    return { success: true, data };
  }

  @Get(':rideId/history')
  @ApiOperation({ summary: 'Histórico de localização da corrida' })
  @ApiQuery({ name: 'limit', required: false })
  async getHistory(@Param('rideId') rideId: string, @Query('limit') limit = 100) {
    const data = await this.trackingService.getHistoryByRide(rideId, +limit);
    return { success: true, data };
  }

  @Get('driver/:driverId/latest')
  @ApiOperation({ summary: 'Última localização do motorista' })
  async getLatestByDriver(@Param('driverId') driverId: string) {
    const data = await this.trackingService.getLatestByDriver(driverId);
    return { success: true, data };
  }
}
