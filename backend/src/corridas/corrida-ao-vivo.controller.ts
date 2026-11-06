import { Controller, Get, Param, ParseUUIDPipe, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { RequestingUser } from './corridas.service';
import { CorridaAoVivoService } from './corrida-ao-vivo.service';
import { OcultarSegredosEmbarqueInterceptor } from './ocultar-segredos-embarque.interceptor';

// Etapa 5 — rotas "ao lado" do ciclo de vida da corrida (acompanhamento ao
// vivo, ETA, chat, destino, compartilhamento). Registrado ANTES do
// CorridasController no módulo: as rotas de um segmento daqui (ex.
// 'minha-ativa') precisam ganhar de `GET /corridas/:id`.
@ApiTags('Corridas — tempo real')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@UseInterceptors(OcultarSegredosEmbarqueInterceptor)
@RequireModule('corridas')
@Controller('corridas')
export class CorridaAoVivoController {
  constructor(private readonly aoVivo: CorridaAoVivoService) {}

  // P0-19 / RN-073 — retomada da corrida ativa ao abrir o app.
  @Get('minha-ativa')
  @Roles(Role.PASSENGER, Role.DRIVER)
  @ApiOperation({ summary: 'Corrida em curso do passageiro/motorista do JWT (null quando não há) — usada na retomada ao abrir o app' })
  async minhaAtiva(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.aoVivo.minhaCorridaAtiva(user);
    return { success: true, data };
  }

  // P0-18 — posição inicial do motorista no mapa do passageiro (depois, WS).
  @Get(':id/motorista/posicao')
  @Roles(Role.PASSENGER, Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Última posição do motorista desta corrida (null sem ping recente) — o resto chega por WS `driver.location`' })
  async posicao(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.aoVivo.posicaoDoMotorista(id, user);
    return { success: true, data };
  }

  // F5-02 — ETA real do motorista até o embarque / próxima parada / destino.
  @Get(':id/eta')
  @Roles(Role.PASSENGER, Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @ApiOperation({ summary: 'ETA do motorista desta corrida até o alvo da fase (rota real; fallback declarado em fonte)' })
  async eta(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.aoVivo.etaDaCorrida(id, user);
    return { success: true, data };
  }
}
