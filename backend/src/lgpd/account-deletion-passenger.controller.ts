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

// "Excluir Conta" — app passageiro. Espelha AccountDeletionDriverController
// 1:1 sobre o MESMO motor de LGPD (lgpd_requests) — LgpdService.resolveTenantId
// já sabe cair pro tenant do Passageiro quando não há Motorista vinculado ao
// userId. Nunca aceita tenantId/userId do corpo da requisição, sempre
// resolvido pelo JWT (mesmo padrão do controller do motorista).
@ApiTags('Excluir Conta — App Passageiro')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.PASSENGER)
@Controller('passengers/me/account-deletion')
export class AccountDeletionPassengerController {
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
