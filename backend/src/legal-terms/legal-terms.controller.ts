import { Body, Controller, Get, HttpCode, HttpStatus, ParseEnumPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { LegalTermsService, publicoDoPapel } from './legal-terms.service';
import { PublicoTermo } from './entities/legal-term.entity';
import { AceitarTermosDto, PublicarTermoDto } from './dto/legal-terms.dto';

// RN-040 — PÚBLICO (sem sessão): o cadastro mostra o texto vigente antes de
// existir conta. Só leitura de documentos publicados.
@ApiTags('Termos (app mobile)')
@Controller('public/legal-terms')
@ContextoRlsDaRota('rede', 'termos legais da rede (sem tenant), só leitura do vigente')
export class LegalTermsPublicController {
  constructor(private readonly svc: LegalTermsService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiQuery({ name: 'publico', enum: PublicoTermo })
  @ApiOperation({ summary: 'Versão vigente de cada documento legal do público (passageiro/motorista)' })
  async vigentes(@Query('publico', new ParseEnumPipe(PublicoTermo)) publico: PublicoTermo) {
    return { success: true, data: await this.svc.vigentes(publico) };
  }
}

// RN-040 / TELA-08 (TERMS_RECONSENT) — pendências e reaceite do próprio
// usuário (DRIVER/PASSENGER, sempre pelo `sub` do JWT) + publicação pela Matriz.
@ApiTags('Termos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('legal-terms')
export class LegalTermsController {
  constructor(private readonly svc: LegalTermsService) {}

  @Get('me/pending')
  @Roles(Role.DRIVER, Role.PASSENGER)
  @ApiOperation({ summary: 'Documentos vigentes que o usuário ainda não aceitou nesta versão' })
  async pendentes(@CurrentUser() user: { sub: string; role: string }) {
    const publico = publicoDoPapel(user.role)!;
    return { success: true, data: await this.svc.pendentes(user.sub, publico) };
  }

  @Post('me/accept')
  @Roles(Role.DRIVER, Role.PASSENGER)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Aceita a versão vigente dos documentos informados' })
  async aceitar(@CurrentUser() user: { sub: string; role: string; tenantId?: string | null }, @Body() dto: AceitarTermosDto, @Req() req: Request) {
    return { success: true, data: await this.svc.aceitar(user, dto.aceites, req.ip) };
  }

  @Get()
  @Roles(...MASTER_ROLES)
  @ApiQuery({ name: 'publico', enum: PublicoTermo, required: false })
  @ApiOperation({ summary: 'Histórico de versões publicadas (Matriz)' })
  async historico(@Query('publico') publico?: PublicoTermo) {
    const p = publico && Object.values(PublicoTermo).includes(publico) ? publico : undefined;
    return { success: true, data: await this.svc.historico(p) };
  }

  @Post()
  @Roles(...MASTER_ROLES)
  @ApiOperation({ summary: 'Publica nova versão de um documento (exige novo aceite de todo o público)' })
  async publicar(@CurrentUser('sub') userId: string, @Body() dto: PublicarTermoDto) {
    return { success: true, data: await this.svc.publicar(dto, userId) };
  }
}
