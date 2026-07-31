import {
  Controller, Get, Post, Patch, Body, Param, Query,
  UseGuards, ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEnum, IsOptional, IsString, IsNumber, IsUUID } from 'class-validator';
import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { CorridasService, RequestingUser, scopedTenantId } from './corridas.service';
import { CreateCorridaDto } from './dto/create-corrida.dto';
import { UpdateCorridaDto } from './dto/update-corrida.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { CorridaStatus, CancelamentoMotivo } from './entities/corrida.entity';

class AceitarCorridaDto {
  @ApiProperty() @IsUUID() motoristaId: string;
  @ApiProperty() @IsUUID() veiculoId: string;
}

class FinalizarCorridaDto {
  @ApiProperty() @IsNumber() distanciaKm: number;
  @ApiProperty() @IsNumber() duracaoMinutos: number;
  @ApiProperty() @IsNumber() valorTotal: number;
}

class CancelarCorridaDto {
  @ApiProperty({ enum: CancelamentoMotivo }) @IsEnum(CancelamentoMotivo) motivo: CancelamentoMotivo;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
}

@ApiTags('Corridas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('corridas')
@Controller('corridas')
export class CorridasController {
  constructor(private readonly corrService: CorridasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar corridas' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'passageiroId', required: false })
  @ApiQuery({ name: 'motoristaId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: CorridaStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('passageiroId') passageiroId?: string,
    @Query('motoristaId') motoristaId?: string,
    @Query('status') status?: CorridaStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.corrService.findAll(user, tenantId, passageiroId, motoristaId, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @ApiOperation({ summary: 'Estatísticas de corridas' })
  async getStats(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.corrService.getStats(scopedTenantId(user, tenantId));
    return { success: true, data };
  }

  // @RequireModule aqui sobrepõe o 'corridas' da classe — Mapa de Calor é um módulo do
  // wizard à parte (id 'mapa-calor'), habilitável/desabilitável independente de Corridas.
  @Get('heatmap')
  @RequireModule('mapa-calor')
  @ApiOperation({ summary: 'Agregação real de corridas por franquia + amostra de pontos — Mapa de Calor' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'dataInicial', required: false })
  @ApiQuery({ name: 'dataFinal', required: false })
  @ApiQuery({ name: 'status', required: false, enum: CorridaStatus })
  async getHeatmap(
    @Query('tenantId') tenantId?: string,
    @Query('dataInicial') dataInicial?: string,
    @Query('dataFinal') dataFinal?: string,
    @Query('status') status?: CorridaStatus,
  ) {
    const data = await this.corrService.getHeatmapData({ tenantId, dataInicial, dataFinal, status });
    return { success: true, data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar corrida por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.corrService.findOne(id, user);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.PASSENGER)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar corrida' })
  async create(@Body() dto: CreateCorridaDto) {
    const data = await this.corrService.create(dto);
    return { success: true, message: 'Corrida solicitada com sucesso', data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar corrida' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCorridaDto) {
    const data = await this.corrService.update(id, dto);
    return { success: true, message: 'Corrida atualizada', data };
  }

  @Patch(':id/aceitar')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Motorista aceita a corrida' })
  async aceitar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AceitarCorridaDto) {
    const data = await this.corrService.aceitar(id, dto.motoristaId, dto.veiculoId);
    return { success: true, message: 'Corrida aceita', data };
  }

  @Patch(':id/iniciar')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Iniciar corrida' })
  async iniciar(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.corrService.iniciar(id);
    return { success: true, message: 'Corrida iniciada', data };
  }

  @Patch(':id/status')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Atualizar status da corrida (apenas transições intermediárias sem efeito colateral)' })
  async atualizarStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: CorridaStatus },
    @CurrentUser() requester: RequestingUser,
  ) {
    const data = await this.corrService.atualizarStatus(id, body.status, requester);
    return { success: true, message: 'Status atualizado', data };
  }

  @Patch(':id/finalizar')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Finalizar corrida' })
  async finalizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FinalizarCorridaDto) {
    const data = await this.corrService.finalizar(id, dto.distanciaKm, dto.duracaoMinutos, dto.valorTotal);
    return { success: true, message: 'Corrida finalizada', data };
  }

  @Patch(':id/cancelar')
  @ApiOperation({ summary: 'Cancelar corrida' })
  async cancelar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelarCorridaDto) {
    const data = await this.corrService.cancelar(id, dto.motivo, dto.descricao);
    return { success: true, message: 'Corrida cancelada', data };
  }
}
