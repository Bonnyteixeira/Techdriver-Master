import { Controller, Post, Get, Patch, Body, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { EnableBiometricDto } from './dto/enable-biometric.dto';
import { BiometricLoginDto } from './dto/biometric-login.dto';
import { LocalAuthGuard } from './guards/local.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { JwtRefreshGuard } from './guards/jwt-refresh.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @UseGuards(LocalAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Login — retorna access_token e refresh_token' })
  async login(@Body() _dto: LoginDto, @CurrentUser() user: any, @Req() req: Request) {
    const data = await this.authService.login(user, req.ip, req.headers['user-agent']);
    return { success: true, message: 'Login realizado com sucesso', data };
  }

  @Post('refresh')
  @UseGuards(JwtRefreshGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar tokens com refresh_token' })
  async refresh(@Body() dto: RefreshDto, @CurrentUser() user: any) {
    const data = await this.authService.refresh(user.sub, dto.refreshToken);
    return { success: true, data };
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Encerrar sessão' })
  async logout(@CurrentUser('sub') userId: string, @Req() req: Request) {
    return this.authService.logout(userId, req.ip, req.headers['user-agent']);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Dados do usuário logado' })
  async me(@CurrentUser('sub') userId: string) {
    const data = await this.authService.me(userId);
    return { success: true, data };
  }

  @Patch('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Alterar senha' })
  async changePassword(@CurrentUser('sub') userId: string, @Body() dto: ChangePasswordDto, @Req() req: Request) {
    return this.authService.changePassword(userId, dto, req.ip, req.headers['user-agent']);
  }

  @Patch('biometric/enable')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ativar login biométrico para o dispositivo atual' })
  async enableBiometric(@CurrentUser('sub') userId: string, @Body() dto: EnableBiometricDto, @Req() req: Request) {
    return this.authService.enableBiometric(userId, dto.deviceId, req.ip, req.headers['user-agent']);
  }

  @Patch('biometric/disable')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Desativar login biométrico' })
  async disableBiometric(@CurrentUser('sub') userId: string, @Req() req: Request) {
    return this.authService.disableBiometric(userId, req.ip, req.headers['user-agent']);
  }

  @Post('biometric/login')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Registrar um desbloqueio biométrico bem-sucedido — requer sessão JWT já válida' })
  async biometricLogin(@CurrentUser('sub') userId: string, @Body() dto: BiometricLoginDto, @Req() req: Request) {
    const data = await this.authService.biometricLogin(userId, dto.deviceId, req.ip, req.headers['user-agent']);
    return { success: true, data };
  }

  @Post('mfa/validate')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Validar código MFA após login — troca tempToken por access_token' })
  async validateMfa(@Body() body: { tempToken: string; code: string }, @Req() req: Request) {
    const data = await this.authService.loginWithMfa(body.tempToken, body.code, req.ip, req.headers['user-agent']);
    return { success: true, data };
  }

  @Post('mfa/setup-token')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'RN-SEC-005: iniciar setup obrigatório de MFA — troca o tempToken de login() por um QR code' })
  async mfaSetupStart(@Body('tempToken') tempToken: string) {
    const data = await this.authService.mfaSetupStart(tempToken);
    return { success: true, data };
  }

  @Post('mfa/verify-setup-token')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'RN-SEC-005: confirmar setup obrigatório de MFA e emitir os tokens finais' })
  async mfaVerifySetupToken(@Body() body: { tempToken: string; code: string }, @Req() req: Request) {
    const data = await this.authService.mfaSetupComplete(body.tempToken, body.code, req.ip, req.headers['user-agent']);
    return { success: true, data };
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar redefinição de senha' })
  async forgotPassword(@Body('email') email: string) {
    return this.authService.forgotPassword(email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Redefinir senha com token — POST /auth/reset-password' })
  async resetPassword(@Body() body: { token: string; newPassword: string }, @Req() req: Request) {
    return this.authService.resetPassword(body.token, body.newPassword, req.ip, req.headers['user-agent']);
  }
}
