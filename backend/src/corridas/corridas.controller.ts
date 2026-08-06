import {
  Controller, Get, Post, Patch, Body, Param, Query,
  UseGuards, ParseUUIDPipe, ParseIntPipe,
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
import { CorridaMensagemTexto } from './entities/corrida-mensagem.entity';

class AceitarCorridaDto {
  @ApiProperty() @IsUUID() motoristaId: string;
  @ApiProperty() @IsUUID() veiculoId: string;
  // Card 02 — posição real do motorista no momento do aceite (best-effort;
  // ausente quando o app ainda não tem permissão de localização concedida —
  // nunca bloqueia o aceite por isso).
  @ApiPropertyOptional() @IsOptional() @IsNumber() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() longitude?: number;
}

class MensagemRapidaDto {
  @ApiProperty({ enum: CorridaMensagemTexto }) @IsEnum(CorridaMensagemTexto) texto: CorridaMensagemTexto;
}

class FinalizarCorridaDto {
  @ApiProperty() @IsNumber() distanciaKm: number;
  @ApiProperty() @IsNumber() duracaoMinutos: number;
  @ApiProperty() @IsNumber() valorTotal: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() pedagios?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() taxaEspera?: number;
}

class CancelarCorridaDto {
  @ApiProperty({ enum: CancelamentoMotivo }) @IsEnum(CancelamentoMotivo) motivo: CancelamentoMotivo;
  @ApiPropertyOptional() @IsOptional() @IsString() descricao?: string;
}

class AtualizarStatusDto {
  @ApiProperty({ enum: CorridaStatus }) @IsEnum(CorridaStatus) status: CorridaStatus;
  @ApiPropertyOptional() @IsOptional() @IsNumber() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() longitude?: number;
}

class AvaliarPassageiroDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsNumber() score: number;
  @ApiPropertyOptional() @IsOptional() @IsString() comentario?: string;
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

  // Split 2 — Card de Oferta de Corrida. Rota de UM segmento (igual 'stats'/
  // 'heatmap' acima) — precisa vir ANTES de GET ':id' no registro, senão o
  // Express casa "oferta-pendente" como se fosse um :id (mesmo achado real
  // documentado em MotoristasModule).
  @Get('oferta-pendente')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Oferta de corrida pendente pro motorista logado (Card de Oferta) — null quando não há nenhuma' })
  async getOfertaPendente(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.getOfertaPendente(user.sub);
    return { success: true, data };
  }

  // Card 02 — Corrida Aceita. Rota de UM segmento, mesmo motivo já
  // documentado acima em 'oferta-pendente': precisa vir ANTES de GET ':id'.
  @Get('aceita-atual')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Corrida em andamento já aceita pelo motorista logado (Card 02) — null quando não há nenhuma' })
  async getCorridaAceita(@CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.getCorridaAceita(user.sub);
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
    const data = await this.corrService.aceitar(id, dto.motoristaId, dto.veiculoId, dto.latitude, dto.longitude);
    return { success: true, message: 'Corrida aceita', data };
  }

  // Card 02 — Mensagem Rápida (unidirecional, ver CreateCorridaMensagens).
  @Patch(':id/mensagem-rapida')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Motorista envia uma mensagem rápida pro passageiro (Estou chegando / etc.)' })
  async mensagemRapida(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MensagemRapidaDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.enviarMensagemRapida(id, user.sub, dto.texto);
    return { success: true, message: 'Mensagem enviada', data };
  }

  // Split 2 — Recusar a OFERTA (antes de aceitar), não cancelar a corrida já
  // aceita — só remove o motorista logado da lista de convocados; em
  // OFERTA_ABERTA os demais continuam podendo aceitar normalmente.
  @Patch(':id/recusar')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Motorista recusa a oferta de corrida (remove só ele dos convocados)' })
  async recusar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser & { sub: string }) {
    const data = await this.corrService.recusarComoMotorista(id, user.sub);
    return { success: true, message: 'Oferta recusada', data };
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
  @ApiOperation({ summary: 'Atualizar status da corrida (transições intermediárias: a caminho / chegou)' })
  async atualizarStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AtualizarStatusDto,
    @CurrentUser() requester: RequestingUser,
  ) {
    const data = await this.corrService.atualizarStatus(id, body.status, requester, body.latitude, body.longitude);
    return { success: true, message: 'Status atualizado', data };
  }

  // Dinâmica de paradas — sub-estado dentro de EM_ANDAMENTO (não um
  // CorridaStatus novo, ver corrida.entity.ts). Duas etapas por parada,
  // mesmo espírito do "CHEGUEI"/"Iniciar" no embarque: chegar() marca que o
  // motorista está na parada; concluir() libera a próxima parada (ou o
  // destino final, se essa era a última).
  @Patch(':id/paradas/:index/chegar')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Marca chegada numa parada intermediária da corrida' })
  async chegarNaParada(@Param('id', ParseUUIDPipe) id: string, @Param('index', ParseIntPipe) index: number) {
    const data = await this.corrService.chegarNaParada(id, index);
    return { success: true, message: 'Chegada na parada registrada', data };
  }

  @Patch(':id/paradas/:index/concluir')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Conclui uma parada intermediária e libera a próxima etapa da corrida' })
  async concluirParada(@Param('id', ParseUUIDPipe) id: string, @Param('index', ParseIntPipe) index: number) {
    const data = await this.corrService.concluirParada(id, index);
    return { success: true, message: 'Parada concluída', data };
  }

  @Patch(':id/finalizar')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Finalizar corrida' })
  async finalizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FinalizarCorridaDto) {
    const data = await this.corrService.finalizar(id, dto.distanciaKm, dto.duracaoMinutos, dto.valorTotal, dto.pedagios, dto.taxaEspera);
    return { success: true, message: 'Corrida finalizada', data };
  }

  @Patch(':id/cancelar')
  @ApiOperation({ summary: 'Cancelar corrida' })
  async cancelar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelarCorridaDto) {
    const data = await this.corrService.cancelar(id, dto.motivo, dto.descricao);
    return { success: true, message: 'Corrida cancelada', data };
  }

  // Estado 10 — Avaliação do Passageiro pelo motorista.
  @Patch(':id/avaliar')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Motorista avalia o passageiro ao final da corrida (1–5)' })
  async avaliar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AvaliarPassageiroDto,
    @CurrentUser() user: RequestingUser & { sub: string },
  ) {
    const data = await this.corrService.avaliarComoMotorista(id, user.sub, dto.score, dto.comentario);
    return { success: true, message: 'Avaliação registrada', data };
  }

  // Painel Master — linha do tempo completa do ciclo operacional.
  @Get(':id/eventos')
  @ApiOperation({ summary: 'Linha do tempo de eventos operacionais da corrida (oferta→aceite→chegada→início→andamento→finalização)' })
  async eventos(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.corrService.listarEventos(id, user);
    return { success: true, data };
  }
}
