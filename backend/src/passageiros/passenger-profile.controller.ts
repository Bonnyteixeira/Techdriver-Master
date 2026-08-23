import { Controller, Get, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { PassageirosService } from './passageiros.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Perfil mínimo self-service do passageiro logado (app mobile) — prefixo em
// inglês (passengers/me), mesmo já usado por passenger-registration.controller.ts
// e passenger-payment-methods.controller.ts, distinto do passageiros/ em
// português usado pelo CRUD administrativo (PassageirosController). Sempre
// resolvido pelo JWT, nunca por id vindo do cliente.
@ApiTags('Passageiros — Perfil')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.PASSENGER)
@Controller('passengers/me')
export class PassengerProfileController {
  constructor(private readonly svc: PassageirosService) {}

  @Get()
  @ApiOperation({ summary: 'Perfil mínimo (id/tenantId/name/profilePhotoUrl) do passageiro logado — GET /passengers/me' })
  async getMe(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.getMe(user.sub);
    return { success: true, data };
  }

  // Rota de UM segmento fixo (me/nearby-drivers) — precisa vir registrada
  // aqui, num controller próprio de `passengers/me`, nunca atrás de uma rota
  // parametrizada tipo `:id` (mesmo cuidado já documentado em
  // MotoristasModule/PassageirosModule).
  @Get('nearby-drivers')
  @ApiQuery({ name: 'lat', required: true })
  @ApiQuery({ name: 'lng', required: true })
  @ApiOperation({ summary: 'Carrinhos de motoristas online próximos (decorativo, nunca identidade) — GET /passengers/me/nearby-drivers?lat=&lng=' })
  async getNearbyDrivers(@CurrentUser() user: { sub: string }, @Query('lat') lat: string, @Query('lng') lng: string) {
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) throw new BadRequestException('lat/lng inválidos');
    const data = await this.svc.getNearbyDrivers(user.sub, latNum, lngNum);
    return { success: true, data };
  }

  @Get('recent-destinations')
  @ApiOperation({ summary: 'Destinos recentes do próprio passageiro (histórico real de corridas) — GET /passengers/me/recent-destinations' })
  async getRecentDestinations(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.getRecentDestinations(user.sub);
    return { success: true, data };
  }
}
