import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEnum, IsNumber, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { GORJETA_MAX, GORJETA_MIN, GorjetaRequester, GorjetasService } from './gorjetas.service';
import { GorjetaMetodo } from './entities/gorjeta-corrida.entity';

export class DarGorjetaDto {
  // Limites repetidos aqui só para o 400 sair cedo; o service confere de novo.
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 2 }) @Min(GORJETA_MIN) @Max(GORJETA_MAX) valor: number;
  @ApiProperty({ enum: GorjetaMetodo }) @IsEnum(GorjetaMetodo) metodo: GorjetaMetodo;
}

// RN-067 / TELA-36 — gorjeta. Só o passageiro (posse conferida no service pelo
// `sub` do JWT; tenant vem da própria corrida).
@ApiTags('Gorjetas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('gorjetas')
export class GorjetasController {
  constructor(private readonly service: GorjetasService) {}

  @Get('minhas')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Gorjetas dadas pelo passageiro autenticado' })
  async minhas(@CurrentUser() user: GorjetaRequester) {
    return { success: true, data: await this.service.minhas(user) };
  }

  @Get('corrida/:corridaId')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Gorjeta da corrida + se ainda pode dar, limites, métodos e saldo da carteira' })
  async daCorrida(@Param('corridaId', ParseUUIDPipe) corridaId: string, @CurrentUser() user: GorjetaRequester) {
    return { success: true, data: await this.service.daCorrida(corridaId, user) };
  }

  @Post('corrida/:corridaId')
  @Roles(Role.PASSENGER)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Dar gorjeta ao motorista de uma corrida finalizada (100% para o motorista)' })
  async dar(@Param('corridaId', ParseUUIDPipe) corridaId: string, @Body() dto: DarGorjetaDto, @CurrentUser() user: GorjetaRequester) {
    const data = await this.service.dar(corridaId, dto, user);
    return { success: true, message: 'Gorjeta enviada ao motorista', data };
  }
}
