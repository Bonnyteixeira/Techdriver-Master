import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { GeofencesService } from './geofences.service';
import { CreateGeofenceDto, UpdateGeofenceDto } from './dto/geofence.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Cercas geográficas são configuração operacional de tenant/rede — sem DRIVER/PASSENGER.
const GEOFENCE_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Cercas Geográficas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...GEOFENCE_ROLES)
@RequireModule('cercas-geograficas')
@Controller('geofences')
export class GeofencesController {
  constructor(private readonly svc: GeofencesService) {}

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@CurrentUser() user: { role: string; tenantId?: string | null }, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(user, tenantId);
    return { success: true, data };
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { role: string; tenantId?: string | null }) {
    const data = await this.svc.get(id, user);
    return { success: true, data };
  }

  @Post()
  async create(
    @Body() dto: CreateGeofenceDto,
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.create(dto, user, userId);
    return { success: true, message: 'Cerca geográfica criada com sucesso', data };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGeofenceDto,
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.update(id, dto, user, userId);
    return { success: true, message: 'Cerca geográfica atualizada', data };
  }

  @Post(':id/duplicate')
  async duplicate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.duplicate(id, user, userId);
    return { success: true, message: 'Cerca duplicada com sucesso', data };
  }

  @Patch(':id/toggle-active')
  async toggleActive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.svc.toggleActive(id, user, userId);
    return { success: true, data };
  }

  @Delete(':id')
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @CurrentUser('sub') userId: string,
  ) {
    await this.svc.remove(id, user, userId);
    return { success: true, message: 'Cerca geográfica removida' };
  }
}
