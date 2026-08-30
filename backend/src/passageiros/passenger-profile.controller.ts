import { Controller, Get, Patch, Post, Delete, Body, Query, UseGuards, BadRequestException, HttpCode, HttpStatus, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PassageirosService } from './passageiros.service';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';
import { UpdateMyPhotoDto } from './dto/update-my-photo.dto';
import { RequestPhoneChangeDto, RequestEmailChangeDto, ConfirmOtpDto } from './dto/change-contact.dto';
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

  // ─── "Meu Perfil" — Dados Pessoais / Foto (BR-PERFIL-001..003) ────────────

  @Get('profile')
  @ApiOperation({ summary: 'Perfil completo do passageiro logado — GET /passengers/me/profile' })
  async getMyProfile(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.getMyProfile(user.sub);
    return { success: true, data };
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Atualizar perfil do passageiro logado (nunca CPF/data de nascimento/status/telefone/e-mail)' })
  async updateMyProfile(@Body() dto: UpdateMyProfileDto, @CurrentUser() user: { sub: string }, @Req() req: Request) {
    const data = await this.svc.updateMyProfile(user.sub, dto, req.ip);
    return { success: true, message: 'Perfil atualizado com sucesso.', data };
  }

  @Post('profile/photo')
  @ApiOperation({ summary: 'Atualizar foto de perfil do passageiro logado' })
  async updateMyPhoto(@Body() dto: UpdateMyPhotoDto, @CurrentUser() user: { sub: string }, @Req() req: Request) {
    const data = await this.svc.updateMyPhoto(user.sub, dto.photoBase64, req.ip);
    return { success: true, message: 'Foto de perfil atualizada com sucesso.', data };
  }

  @Delete('profile/photo')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover foto de perfil do passageiro logado' })
  async deleteMyPhoto(@CurrentUser() user: { sub: string }, @Req() req: Request) {
    await this.svc.deleteMyPhoto(user.sub, req.ip);
    return { success: true, message: 'Foto de perfil removida com sucesso.' };
  }

  @Get('stats')
  @ApiOperation({ summary: '"Minha Jornada"/"Sua Avaliação" — estatísticas reais do passageiro logado — GET /passengers/me/stats' })
  async getMyStats(@CurrentUser() user: { sub: string }) {
    const data = await this.svc.getMyStats(user.sub);
    return { success: true, data };
  }

  // ─── "Meu Perfil" — Troca de telefone/e-mail (BR-PERFIL-004/005) ──────────

  @Post('profile/phone/request-otp')
  @ApiOperation({ summary: 'Passo 1 da troca de telefone — envia código de confirmação por e-mail' })
  async requestPhoneChange(@Body() dto: RequestPhoneChangeDto, @CurrentUser() user: { sub: string }, @Req() req: Request) {
    const data = await this.svc.requestPhoneChange(user.sub, dto, req.ip);
    return { success: true, message: `Código enviado para ${data.sentTo}.`, data };
  }

  @Post('profile/phone/confirm-otp')
  // P-14: trava de força-bruta no OTP (6 dígitos). 5 tentativas / 5 min por
  // usuário, somada ao código de uso único + expiração de 10 min já existentes.
  @Throttle({ default: { limit: 5, ttl: 300000 } })
  @ApiOperation({ summary: 'Passo 2 da troca de telefone — confirma o código e grava o novo telefone' })
  async confirmPhoneChange(@Body() dto: ConfirmOtpDto, @CurrentUser() user: { sub: string }, @Req() req: Request) {
    const data = await this.svc.confirmPhoneChange(user.sub, dto, req.ip);
    return { success: true, message: 'Telefone atualizado com sucesso.', data };
  }

  @Post('profile/email/request-otp')
  @ApiOperation({ summary: 'Passo 1 da troca de e-mail — envia código de confirmação ao e-mail novo' })
  async requestEmailChange(@Body() dto: RequestEmailChangeDto, @CurrentUser() user: { sub: string }, @Req() req: Request) {
    const data = await this.svc.requestEmailChange(user.sub, dto, req.ip);
    return { success: true, message: `Código enviado para ${data.sentTo}.`, data };
  }

  @Post('profile/email/confirm-otp')
  @Throttle({ default: { limit: 5, ttl: 300000 } })
  @ApiOperation({ summary: 'Passo 2 da troca de e-mail — confirma o código e grava o novo e-mail' })
  async confirmEmailChange(@Body() dto: ConfirmOtpDto, @CurrentUser() user: { sub: string }, @Req() req: Request) {
    const data = await this.svc.confirmEmailChange(user.sub, dto, req.ip);
    return { success: true, message: 'E-mail atualizado com sucesso.', data };
  }

  // ─── "Meu Perfil" — Privacidade e Dados ───────────────────────────────────

  @Post('lgpd/data-request')
  @ApiOperation({ summary: 'Solicitar acesso aos próprios dados (LGPD) — GET /passengers/me/lgpd/data-request' })
  async requestMyData(@CurrentUser() user: { sub: string }, @Req() req: Request) {
    const data = await this.svc.requestMyData(user.sub, req.ip);
    return { success: true, message: 'Solicitação registrada. Você será notificado quando os dados estiverem prontos.', data };
  }
}
