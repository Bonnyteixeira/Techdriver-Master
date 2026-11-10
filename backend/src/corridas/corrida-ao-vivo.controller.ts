import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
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
import { CHAT_TEXTO_MAX } from './entities/corrida-chat-mensagem.entity';

class ChatCorridaDto {
  @ApiProperty({ maxLength: CHAT_TEXTO_MAX }) @IsString() @MinLength(1) @MaxLength(CHAT_TEXTO_MAX)
  texto: string;
}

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

  // F5-05 — chat da corrida (passageiro ↔ motorista; admin do tenant só lê).
  @Get(':id/chat')
  @Roles(Role.PASSENGER, Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Mensagens do chat da corrida (até 200, mais antigas primeiro)' })
  async chat(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.aoVivo.listarChat(id, user);
    return { success: true, data };
  }

  @Post(':id/chat')
  @Roles(Role.PASSENGER, Role.DRIVER)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Envia mensagem no chat da corrida (só as duas partes, do aceite ao fim da viagem) — WS ride.chat' })
  async enviarChat(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChatCorridaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.aoVivo.enviarChat(id, user, dto.texto);
    return { success: true, data };
  }

  // RN-061 — número mascarado para ligar à outra parte (503 sem provedor, B-04).
  @Post(':id/ligar')
  @Roles(Role.PASSENGER, Role.DRIVER)
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  @ApiOperation({ summary: 'Abre uma ligação mascarada com a outra parte da corrida (nunca expõe o telefone real)' })
  async ligar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.aoVivo.abrirLigacao(id, user);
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
