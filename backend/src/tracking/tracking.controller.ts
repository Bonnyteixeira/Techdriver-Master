import { BadRequestException, Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { TrackingService, RequestingUser } from './tracking.service';
import { UpdateLocationDto } from './dto/update-location.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Localização em tempo real é dado sensível (segurança física) — restrito a quem
// opera dashboards (corridas-tempo-real/central-operacional-live), nunca DRIVER/PASSENGER
// lendo localização de terceiros (DRIVER só reporta a própria via POST /location).
// Parâmetro obrigatório ausente no proxy de mapas é erro do cliente (400) — antes
// `input` ausente estourava `undefined.trim()` no MapsService (500).
function exigirParametros(params: Record<string, string | undefined>): void {
  const faltando = Object.entries(params).filter(([, v]) => typeof v !== 'string').map(([k]) => k);
  if (faltando.length) throw new BadRequestException(`Parâmetro obrigatório ausente: ${faltando.join(', ')}`);
}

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
  async updateLocation(@Body() dto: UpdateLocationDto, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.trackingService.updateLocation(dto, user);
    return { success: true, data };
  }

  @Get('geocode')
  // TD-M10: rate limit dedicado no proxy de mapas — 40 req/min por usuário
  // (PerUserThrottlerGuard rastreia pelo sub do JWT). Abuso da chave Google
  // (custo/quota) barrado; uso real fica muito abaixo.
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  @AllowAnyAuthenticated() // proxy Google Maps: motorista E passageiro usam; sem dado de terceiro
  @ApiOperation({ summary: 'Geocodificar um endereço/cidade — usado pra centralizar o mapa do motorista na cidade da franquia' })
  @ApiQuery({ name: 'address', required: true })
  async geocode(@Query('address') address: string) {
    const data = await this.trackingService.geocodeAddress(address);
    return { success: true, data };
  }

  // Busca de destino (tela de Solicitar Corrida, app passageiro) — Places
  // Autocomplete (New). `sessionToken` é gerado no app (um UUID por sessão
  // de busca) e reaproveitado na chamada de detalhes abaixo.
  @Get('reverse-geocode')
  // TD-M10: rate limit dedicado no proxy de mapas — 40 req/min por usuário
  // (PerUserThrottlerGuard rastreia pelo sub do JWT). Abuso da chave Google
  // (custo/quota) barrado; uso real fica muito abaixo.
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  @AllowAnyAuthenticated() // proxy Google Maps
  @ApiOperation({ summary: 'Endereço a partir de lat/lng — "Saindo de" na tela de Solicitar Corrida' })
  @ApiQuery({ name: 'lat', required: true })
  @ApiQuery({ name: 'lng', required: true })
  async reverseGeocode(@Query('lat') lat: string, @Query('lng') lng: string) {
    const data = await this.trackingService.reverseGeocode(+lat, +lng);
    return { success: true, data };
  }

  @Get('places/autocomplete')
  // TD-M10: rate limit dedicado no proxy de mapas — 40 req/min por usuário
  // (PerUserThrottlerGuard rastreia pelo sub do JWT). Abuso da chave Google
  // (custo/quota) barrado; uso real fica muito abaixo.
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  @AllowAnyAuthenticated() // proxy Google Maps
  @ApiOperation({ summary: 'Sugestões de endereço enquanto o passageiro digita (Places Autocomplete New)' })
  @ApiQuery({ name: 'input', required: true })
  @ApiQuery({ name: 'sessionToken', required: true })
  @ApiQuery({ name: 'lat', required: false })
  @ApiQuery({ name: 'lng', required: false })
  async placesAutocomplete(
    @Query('input') input: string,
    @Query('sessionToken') sessionToken: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @CurrentUser() user?: RequestingUser,
  ) {
    exigirParametros({ input, sessionToken });
    const data = await this.trackingService.placesAutocomplete(input, sessionToken, lat ? +lat : undefined, lng ? +lng : undefined, user?.tenantId ?? null);
    return { success: true, data };
  }

  @Get('places/details')
  // TD-M10: rate limit dedicado no proxy de mapas — 40 req/min por usuário
  // (PerUserThrottlerGuard rastreia pelo sub do JWT). Abuso da chave Google
  // (custo/quota) barrado; uso real fica muito abaixo.
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  @AllowAnyAuthenticated() // proxy Google Maps
  @ApiOperation({ summary: 'Resolve uma sugestão escolhida em lat/lng+endereço formatado (Places Details New)' })
  @ApiQuery({ name: 'placeId', required: true })
  @ApiQuery({ name: 'sessionToken', required: true })
  async placeDetails(@Query('placeId') placeId: string, @Query('sessionToken') sessionToken: string) {
    exigirParametros({ placeId, sessionToken });
    const data = await this.trackingService.placeDetails(placeId, sessionToken);
    return { success: true, data };
  }

  @Get('speed-limit')
  // TD-M10: rate limit dedicado no proxy de mapas — 40 req/min por usuário
  // (PerUserThrottlerGuard rastreia pelo sub do JWT). Abuso da chave Google
  // (custo/quota) barrado; uso real fica muito abaixo.
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  @AllowAnyAuthenticated() // proxy Google Roads
  @ApiOperation({ summary: 'Limite de velocidade da via mais próxima (Roads API) — pode vir null se a região não tiver cobertura' })
  @ApiQuery({ name: 'lat', required: true })
  @ApiQuery({ name: 'lng', required: true })
  async speedLimit(@Query('lat') lat: string, @Query('lng') lng: string) {
    const data = await this.trackingService.getSpeedLimit(+lat, +lng);
    return { success: true, data };
  }

  @Get('gas-stations')
  // TD-M10: rate limit dedicado no proxy de mapas — 40 req/min por usuário
  // (PerUserThrottlerGuard rastreia pelo sub do JWT). Abuso da chave Google
  // (custo/quota) barrado; uso real fica muito abaixo.
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  @AllowAnyAuthenticated() // proxy Google Places
  @ApiOperation({ summary: 'Postos de combustível próximos (Places API) — usado pelo ícone de posto na Home do motorista' })
  @ApiQuery({ name: 'lat', required: true })
  @ApiQuery({ name: 'lng', required: true })
  @ApiQuery({ name: 'radius', required: false, description: 'Raio de busca em metros (padrão 5000)' })
  async gasStations(@Query('lat') lat: string, @Query('lng') lng: string, @Query('radius') radius?: string) {
    const data = await this.trackingService.getNearbyGasStations(+lat, +lng, radius ? +radius : undefined);
    return { success: true, data };
  }

  // 'geocode'/'speed-limit'/'gas-stations' acima e 'route/calculate' abaixo precisam vir ANTES
  // de ':rideId' — é um segmento dinâmico de UM nível só, então casaria com
  // qualquer path literal de um segmento registrado depois dele (mesmo achado
  // real já documentado em outros controllers deste projeto, ex.
  // 'oferta-pendente' em corridas.controller.ts).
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
  // TD-M10: rate limit dedicado no proxy de mapas — 40 req/min por usuário
  // (PerUserThrottlerGuard rastreia pelo sub do JWT). Abuso da chave Google
  // (custo/quota) barrado; uso real fica muito abaixo.
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  @AllowAnyAuthenticated() // proxy Google Routes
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
