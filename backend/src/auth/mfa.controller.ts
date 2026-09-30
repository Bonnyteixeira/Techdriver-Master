import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Controller, Post, Body, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { MfaService } from './mfa.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('MFA')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard)
@Controller('auth/mfa')
@ContextoRlsDaRota('rede', 'pré-login: desafio MFA localiza a conta pelo token temporário')
export class MfaController {
  constructor(private readonly mfaService: MfaService) {}

  @Post('setup')
  // Cada chamada grava um mfaSecret pendente novo no usuário e renderiza um QR
  // code — sem teto próprio ficava só no global de 300 req/min. Mesmo
  // padrão/valor de saque do motorista e recarga Pix (10/min por usuário).
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Gerar secret TOTP e QR code — doc/10 §MFA' })
  async setup(@CurrentUser('sub') userId: string) {
    const data = await this.mfaService.generateSecret(userId);
    return { success: true, data };
  }

  @Post('verify-setup')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Confirmar código TOTP e ativar MFA' })
  async verifySetup(
    @CurrentUser('sub') userId: string,
    @Body('code') code: string,
  ) {
    await this.mfaService.verifyAndEnable(userId, code);
    return { success: true, message: 'MFA ativado com sucesso' };
  }

  @Post('disable')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({ summary: 'Desativar MFA (não permitido para MASTER_ADMIN/SUPER_ADMIN/FINANCIAL_ADMIN)' })
  async disable(
    @CurrentUser('sub') userId: string,
    @Body('password') password: string,
    @Body('code') code: string,
  ) {
    await this.mfaService.disable(userId, password, code);
    return { success: true, message: 'MFA desativado' };
  }
}
