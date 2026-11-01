import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsArray, IsIn, ValidateNested } from 'class-validator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { AceiteTermoDto } from '../legal-terms/dto/legal-terms.dto';
import { PerfisService } from './perfis.service';
import { responderSessao } from './session-cookies';

export class TrocarPerfilDto {
  @ApiProperty({ enum: [Role.DRIVER, Role.PASSENGER] }) @IsIn([Role.DRIVER, Role.PASSENGER]) role: Role;
}

export class CriarPerfilPassageiroDto {
  @ApiProperty({ type: [AceiteTermoDto] })
  @IsArray() @ValidateNested({ each: true }) @Type(() => AceiteTermoDto)
  termos: AceiteTermoDto[];
}

// RN-075 / TELA-11 (SWITCH_PROFILE) — perfis da própria conta (sempre pelo
// `sub` do JWT; nunca recebe userId do corpo).
@ApiTags('Auth — Perfis')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('auth/profiles')
export class PerfisController {
  constructor(private readonly perfis: PerfisService) {}

  @Get()
  @Roles(Role.DRIVER, Role.PASSENGER)
  @ApiOperation({ summary: 'Perfis de app da conta (ativo, disponíveis, quais pode criar)' })
  async listar(@CurrentUser('sub') userId: string) {
    return { success: true, data: await this.perfis.listar(userId) };
  }

  @Post('switch')
  @Roles(Role.DRIVER, Role.PASSENGER)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Troca o perfil ativo (passageiro ↔ motorista) e reemite a sessão' })
  async trocar(@CurrentUser('sub') userId: string, @Body() dto: TrocarPerfilDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const data = await this.perfis.trocar(userId, dto.role, req.ip);
    return { success: true, data: responderSessao(req, res, data) };
  }

  @Post('passenger')
  @Roles(Role.DRIVER)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Motorista cria o perfil de passageiro na mesma conta (aceitando os termos vigentes)' })
  async criarPassageiro(@CurrentUser('sub') userId: string, @Body() dto: CriarPerfilPassageiroDto, @Req() req: Request) {
    return { success: true, data: await this.perfis.criarPerfilPassageiro(userId, dto.termos, req.ip) };
  }
}
