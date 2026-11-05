import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { ContestacoesService, ContestacaoRequester } from './contestacoes.service';
import { AbrirContestacaoDto, DecidirContestacaoDto } from './dto/contestacao.dto';
import { ContestacaoStatus } from './entities/contestacao-corrida.entity';

// Quem decide contestação (efeito financeiro): Matriz financeira/suporte e a
// administração da franquia (travada no próprio tenant pelo service).
const DECISORES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];
const LEITORES = [...DECISORES, Role.AUDITOR_ADMIN, Role.FRANCHISEE];

@ApiTags('Contestações de corrida')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('contestacoes')
export class ContestacoesController {
  constructor(private readonly service: ContestacoesService) {}

  /* ── Passageiro (P1-09 / TELA-34, TELA-35) ── */

  @Get('minhas')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Contestações do passageiro autenticado' })
  async minhas(@CurrentUser() user: ContestacaoRequester) {
    return { success: true, data: await this.service.minhas(user) };
  }

  @Get('corrida/:corridaId')
  @Roles(Role.PASSENGER)
  @ApiOperation({ summary: 'Contestação de uma corrida do passageiro (null se não houver)' })
  async daCorrida(@Param('corridaId', ParseUUIDPipe) corridaId: string, @CurrentUser() user: ContestacaoRequester) {
    return { success: true, data: await this.service.daCorridaComoPassageiro(corridaId, user) };
  }

  @Post('corrida/:corridaId')
  @Roles(Role.PASSENGER)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Abrir contestação de valor de uma corrida finalizada' })
  async abrir(@Param('corridaId', ParseUUIDPipe) corridaId: string, @Body() dto: AbrirContestacaoDto, @CurrentUser() user: ContestacaoRequester) {
    const data = await this.service.abrir(corridaId, dto, user);
    return { success: true, message: 'Contestação registrada', data };
  }

  /* ── Administração ── */

  @Get()
  @Roles(...LEITORES)
  @ApiOperation({ summary: 'Listar contestações (Matriz escolhe o tenant; franquia vê a própria)' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ContestacaoStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async listar(
    @CurrentUser() user: ContestacaoRequester,
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: ContestacaoStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const status_ = status && Object.values(ContestacaoStatus).includes(status) ? status : undefined;
    const result = await this.service.listar(user, { tenantId, status: status_, page: Number(page) || 1, limit: Number(limit) || 20 });
    return { success: true, ...result };
  }

  @Patch(':id/analise')
  @Roles(...DECISORES)
  @ApiOperation({ summary: 'Colocar contestação em análise' })
  async analise(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ContestacaoRequester) {
    return { success: true, data: await this.service.iniciarAnalise(id, user) };
  }

  @Patch(':id/decidir')
  @Roles(...DECISORES)
  @ApiOperation({ summary: 'Decidir contestação (procedente com reembolso ou improcedente)' })
  async decidir(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecidirContestacaoDto, @CurrentUser() user: ContestacaoRequester) {
    return { success: true, data: await this.service.decidir(id, dto, user) };
  }

  @Post(':id/reaplicar-efeito')
  @Roles(...DECISORES)
  @ApiOperation({ summary: 'Completa os lançamentos de uma contestação procedente (idempotente)' })
  async reaplicar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ContestacaoRequester) {
    return { success: true, data: await this.service.reaplicarEfeito(id, user) };
  }
}
