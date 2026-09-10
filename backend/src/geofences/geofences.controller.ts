import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Ip, UseGuards, ParseUUIDPipe } from '@nestjs/common';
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
import { assertValidTenantIdParam } from '../common/utils/tenant-scope.util';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

// Cercas geográficas são configuração operacional de tenant/rede — sem DRIVER/PASSENGER na escrita.
const GEOFENCE_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

type Requester = { role: string; tenantId?: string | null };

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
    @CurrentUser() user: Requester,
    @Query('tenantId') tenantId?: string,
    @Query('categoriaUrbana') categoriaUrbana?: GeofenceCategoriaUrbana,
  ) {
    // Param pollution: `?tenantId=A&tenantId=B` chega como "A,B" — só papel
    // Matriz usa o parâmetro; 400 determinístico em vez de 500 (invalid uuid).
    if (ADMIN_ROLES.includes(user.role as any)) assertValidTenantIdParam(tenantId);
    const data = await this.svc.list(user, tenantId, categoriaUrbana);
    return { success: true, data };
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: Requester) {
    const data = await this.svc.get(id, user);
    return { success: true, data };
  }

  @Post()
  @ApiQuery({ name: 'tenantId', required: false })
  async create(
    @Body() dto: CreateGeofenceDto,
    @CurrentUser() user: Requester,
    @CurrentUser('sub') userId: string,
    @Query('tenantId') tenantId?: string,
    @Ip() ip?: string,
  ) {
    if (ADMIN_ROLES.includes(user.role as any)) assertValidTenantIdParam(tenantId ?? dto.tenantId);
    const data = await this.svc.create(dto, { ...user, sub: userId, ip }, tenantId ?? dto.tenantId);
    return { success: true, message: 'Cerca geográfica criada com sucesso', data };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGeofenceDto,
    @CurrentUser() user: Requester,
    @CurrentUser('sub') userId: string,
    @Ip() ip?: string,
  ) {
    const data = await this.svc.update(id, dto, { ...user, sub: userId, ip });
    return { success: true, message: 'Cerca geográfica atualizada', data };
  }

  @Post(':id/duplicate')
  async duplicate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: Requester,
    @CurrentUser('sub') userId: string,
    @Ip() ip?: string,
  ) {
    const data = await this.svc.duplicate(id, { ...user, sub: userId, ip });
    return { success: true, message: 'Cerca duplicada com sucesso', data };
  }

  @Patch(':id/toggle-active')
  async toggleActive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: Requester,
    @CurrentUser('sub') userId: string,
    @Ip() ip?: string,
  ) {
    const data = await this.svc.toggleActive(id, { ...user, sub: userId, ip });
    return { success: true, data };
  }

  @Delete(':id')
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: Requester,
    @CurrentUser('sub') userId: string,
    @Ip() ip?: string,
  ) {
    await this.svc.remove(id, { ...user, sub: userId, ip });
    return { success: true, message: 'Cerca geográfica removida' };
  }
}
