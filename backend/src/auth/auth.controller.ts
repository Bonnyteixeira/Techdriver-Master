import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Controller, Post, Get, Patch, Body, Req, Res, Query, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { limparSessao, responderSessao } from './session-cookies';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { EnableBiometricDto } from './dto/enable-biometric.dto';
import { BiometricLoginDto } from './dto/biometric-login.dto';
import { BiometricTokenLoginDto } from './dto/biometric-token-login.dto';
import { LocalAuthGuard } from './guards/local.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { JwtRefreshGuard } from './guards/jwt-refresh.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Auth')
@Controller('auth')
@ContextoRlsDaRota('rede', 'pré-login: a conta é localizada pelo e-mail ou token antes de existir sessão')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @UseGuards(LocalAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Login — retorna access_token e refresh_token' })
  async login(@Body() _dto: LoginDto, @CurrentUser() user: any, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const data = await this.authService.login(user, req.ip, req.headers['user-agent']);
    return { success: true, message: 'Login realizado com sucesso', data: responderSessao(req, res, data) };
  }

  @Post('refresh')
  @UseGuards(JwtRefreshGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renovar tokens com refresh_token' })
  async refresh(@Body() _dto: RefreshDto, @CurrentUser() user: any, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const data = await this.authService.refresh(user.sub, user.refreshToken);
    // Refresh lido do cookie → resposta SEMPRE só em cookie (nunca token no corpo).
    return { success: true, data: responderSessao(req, res, data, user.refreshOrigem === 'cookie') };
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Encerrar sessão' })
  async logout(@CurrentUser('sub') userId: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    limparSessao(res);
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
  // Confere a senha atual contra o hash — sem teto próprio, um token roubado podia
  // martelar tentativas de senha atual a 300 req/min (limite global). 5/min por
  // usuário: mesmo teto de POST /auth/verify-password, a outra rota que confere
  // a senha atual — as duas são oráculos de senha e ficam alinhadas.
  @Throttle({ default: { limit: 5, ttl: 60000 } })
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
    return this.authService.enableBiometric(userId, dto.deviceId, req.ip, req.headers['user-agent'], dto.deviceModel, dto.platform);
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

  // Tela de Login do app, sem sessão: troca o segredo de aparelho (liberado
  // pela biometria no SecureStore) pelos tokens. Mesmo teto de tentativas das
  // outras rotas de credencial sem sessão (mfa/*), por IP; o service ainda
  // aplica bloqueio progressivo por usuário.
  @Post('biometric/token')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Login biométrico na tela de Login — troca o segredo de aparelho por access_token' })
  async biometricTokenLogin(@Body() dto: BiometricTokenLoginDto, @Req() req: Request) {
    const data = await this.authService.biometricTokenLogin(dto.userId, dto.deviceId, dto.secret, req.ip, req.headers['user-agent']);
    return { success: true, message: 'Login realizado com sucesso', data };
  }

  @Post('mfa/validate')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Validar código MFA após login — troca tempToken por access_token' })
  async validateMfa(@Body() body: { tempToken: string; code: string }, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const data = await this.authService.loginWithMfa(body.tempToken, body.code, req.ip, req.headers['user-agent']);
    return { success: true, data: responderSessao(req, res, data) };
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
  async mfaVerifySetupToken(@Body() body: { tempToken: string; code: string }, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const data = await this.authService.mfaSetupComplete(body.tempToken, body.code, req.ip, req.headers['user-agent']);
    return { success: true, data: responderSessao(req, res, data) };
  }

  // GATE HR — Configurações real enforcement ("Forçar Troca de Senha no
  // Primeiro Acesso"). Espelha mfa/verify-setup-token: troca o tempToken de
  // login() por uma senha nova (validada contra a política do tenant) e
  // emite os tokens finais.
  @Post('complete-password-change')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Troca de senha obrigatória no primeiro acesso — troca o tempToken de login() pelos tokens finais' })
  async completePasswordChange(@Body() body: { tempToken: string; newPassword: string; confirmPassword: string }, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const data = await this.authService.completePasswordChange(body.tempToken, body.newPassword, body.confirmPassword, req.ip, req.headers['user-agent']);
    return { success: true, data: responderSessao(req, res, data) };
  }

  // Confirmação de Identidade — "Excluir Conta" e outros fluxos sensíveis do
  // app mobile que não têm biometria disponível (BR-DEL-002). Só confirma;
  // não altera nada, nunca substitui login/change-password.
  @Post('verify-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Confirma a senha atual do usuário logado, sem efeito colateral' })
  async verifyPassword(@CurrentUser('sub') userId: string, @Body('password') password: string) {
    const valid = await this.authService.verifyCurrentPassword(userId, password);
    return { success: valid, message: valid ? 'Senha confirmada' : 'Senha incorreta' };
  }

  // Central de Segurança (app mobile, motorista) — BR-SEC-006/009/010.
  @Get('my-access-history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Histórico de acessos do usuário logado' })
  async myAccessHistory(@CurrentUser('sub') userId: string, @Query('page') page = 1, @Query('limit') limit = 20) {
    const result = await this.authService.getMyAccessHistory(userId, +page, +limit);
    return { success: true, ...result };
  }

  @Get('my-devices')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Dispositivos com biometria registrada para o usuário logado' })
  async myDevices(@CurrentUser('sub') userId: string) {
    const data = await this.authService.getMyDevices(userId);
    return { success: true, data };
  }

  @Post('logout-all')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Encerrar todas as sessões (revoga acesso em todos os aparelhos)' })
  async logoutAll(@CurrentUser('sub') userId: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    limparSessao(res);
    return this.authService.logoutAllDevices(userId, req.ip, req.headers['user-agent']);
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
  async resetPassword(@Body() body: ResetPasswordDto, @Req() req: Request) {
    return this.authService.resetPassword(body.token, body.newPassword, req.ip, req.headers['user-agent']);
  }
}
