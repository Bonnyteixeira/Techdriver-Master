import { Controller, Get, Post, Body, UseGuards, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { LgpdService } from './lgpd.service';
import { CreateAccountDeletionRequestDto } from './dto/create-account-deletion-request.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// "Excluir Conta" — app motorista. Self-service sobre o motor de LGPD já
// existente (lgpd_requests) — ver lgpd.service.ts pra documentação completa
// da reutilização. Nunca aceita tenantId/userId do corpo da requisição,
// sempre resolvido pelo JWT (mesmo padrão de SupportDriverController).
@ApiTags('Excluir Conta — App Motorista')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('motoristas/me/account-deletion')
export class AccountDeletionDriverController {
  constructor(private readonly svc: LgpdService) {}

  @Get('reasons')
  @ApiOperation({ summary: 'Motivos de exclusão disponíveis (rede + próprio tenant)' })
  async reasons(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listDeletionReasons(userId);
    return { success: true, data };
  }

  @Post()
  @ApiOperation({ summary: 'Registrar solicitação de exclusão de conta — gera protocolo único' })
  async create(@Body() dto: CreateAccountDeletionRequestDto, @CurrentUser('sub') userId: string, @Req() req: Request) {
    const data = await this.svc.createDeletionRequestSelf(userId, dto, req.ip);
    return { success: true, message: `Solicitação registrada — protocolo ${data.protocolo}`, data };
  }
}
