import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { GeofencesService } from './geofences.service';
import { CreateGeofenceDto, UpdateGeofenceDto } from './dto/geofence.dto';
import { GeofenceCategoriaUrbana } from './entities/geofence.entity';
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
// OR — servida tanto pela tela dedicada de Cercas Geográficas quanto pelas abas
// Zonas Urbanas/Áreas Operacionais da Central de Inteligência Urbana (mesma tabela,
// filtrada por categoriaUrbana no service).
@RequireModule('cercas-geograficas', 'central-inteligencia-urbana')
@Controller('geofences')
export class GeofencesController {
  constructor(private readonly svc: GeofencesService) {}

  // Sobrepõe o @Roles da classe (Nest getAllAndOverride: método vence) só pra
  // leitura — motorista precisa ver a região da própria franquia no mapa
  // (Home/Centro Operacional), mas nunca cria/edita/exclui cerca nenhuma.
  // GeofencesService.list() já escopa não-admin ao próprio tenantId + cercas
  // de rede, então DRIVER nunca vê cerca de outra franquia.
  @Get()
  @Roles(...GEOFENCE_ROLES, Role.DRIVER, Role.PASSENGER)
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'categoriaUrbana', required: false, enum: GeofenceCategoriaUrbana })
  async list(
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @Query('tenantId') tenantId?: string,
    @Query('categoriaUrbana') categoriaUrbana?: GeofenceCategoriaUrbana,
  ) {
    const data = await this.svc.list(user, tenantId, categoriaUrbana);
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
