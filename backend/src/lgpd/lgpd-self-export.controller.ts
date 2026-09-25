import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { LgpdSelfExportService } from './lgpd-self-export.service';
import { ConfirmarExportDto, IniciarExportDto } from './dto/self-export.dto';

// Portabilidade em autoatendimento (LGPD art. 18, V) — qualquer titular com
// conta (passageiro, motorista, funcionário, admin) exporta os PRÓPRIOS
// dados. Todo papel é titular de dados — por isso @AllowAnyAuthenticated,
// explícito e ainda sob o RolesGuard (rbac-coverage.spec: ALLOW_ANY, não uma
// exceção AUTH_ONLY). O titular é sempre o `sub` do JWT, nunca um id da requisição.
@ApiTags('LGPD — Autoatendimento do Titular')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@AllowAnyAuthenticated()
@Controller('lgpd/me/export')
export class LgpdSelfExportController {
  constructor(private readonly svc: LgpdSelfExportService) {}

  @Post('challenge')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Etapa 1 — confirma a senha e emite o desafio de 2º fator (TOTP ou código por e-mail)' })
  async challenge(@CurrentUser('sub') userId: string, @Body() dto: IniciarExportDto, @Req() req: Request) {
    const data = await this.svc.iniciarDesafio(userId, dto.password, req.ip);
    return { success: true, data };
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Etapa 2 — valida o 2º fator e devolve o export completo dos dados pessoais (JSON)' })
  async export(
    @CurrentUser('sub') userId: string,
    @Body() dto: ConfirmarExportDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { protocolo, sha256, pacote } = await this.svc.exportar(userId, dto.challengeId, dto.codigo, req.ip, req.headers['user-agent']);
    res.setHeader('Content-Disposition', `attachment; filename="meus-dados-techdriver-${protocolo}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-SHA256', sha256);
    return { success: true, protocolo, sha256, data: pacote };
  }
}
