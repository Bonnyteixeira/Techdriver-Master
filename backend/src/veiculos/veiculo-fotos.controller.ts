import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Put, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { RequestingUser } from './veiculos.service';
import { VeiculoFotosService } from './veiculo-fotos.service';
import { EnviarVeiculoFotoDto } from './dto/enviar-veiculo-foto.dto';

// Mesmos papéis do GET/PATCH /veiculos/:id — quem vê e edita o cadastro vê e edita as fotos.
const VEICULO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Veículos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('veiculos')
@Controller('veiculos')
export class VeiculoFotosController {
  constructor(private readonly fotosService: VeiculoFotosService) {}

  // Rota de 3 segmentos fixos: não colide com GET /veiculos/:id nem com :id/fotos.
  // DRIVER também lê: o app monta a tela de fotos (TELA-40) pelas mesmas posições.
  @Get('fotos/posicoes')
  @Roles(...VEICULO_ROLES, Role.DRIVER)
  @ApiOperation({ summary: 'Posições de foto do veículo definidas pela plataforma (quantidade e ordem)' })
  posicoes() {
    return { success: true, data: VeiculoFotosService.posicoes() };
  }

  // ── TELA-40 — app do motorista: veículo sempre o do JWT. Rotas 'me/...'
  // registradas ANTES de ':id/fotos' (o ParseUUIDPipe recusaria 'me').
  @Get('me/fotos')
  @Roles(Role.DRIVER)
  @ApiOperation({ summary: 'Fotos da galeria do veículo do motorista logado' })
  async listarMinhas(@CurrentUser() user: RequestingUser) {
    const data = await this.fotosService.listarDoMotorista(user.sub!, user);
    return { success: true, data };
  }

  @Get('me/fotos/:fotoId')
  @Roles(Role.DRIVER)
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  @ApiOperation({ summary: 'Arquivo (base64) de uma foto do veículo do motorista logado' })
  async arquivoMeu(@Param('fotoId', ParseUUIDPipe) fotoId: string, @CurrentUser() user: RequestingUser) {
    const data = await this.fotosService.arquivoDoMotorista(user.sub!, fotoId, user);
    return { success: true, data };
  }

  @Put('me/fotos/:tipo')
  @Roles(Role.DRIVER)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Enviar ou substituir uma foto da galeria do veículo do motorista logado' })
  async enviarMinha(@Param('tipo') tipo: string, @Body() dto: EnviarVeiculoFotoDto, @CurrentUser() user: RequestingUser) {
    const data = await this.fotosService.enviarDoMotorista(user.sub!, VeiculoFotosService.tipoValido(tipo), dto.dataUrl, dto.nome, user);
    return { success: true, data };
  }

  @Get(':id/fotos')
  @Roles(...VEICULO_ROLES)
  @ApiOperation({ summary: 'Fotos adicionais do veículo (traseira, laterais, interna)' })
  async listar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.fotosService.listar(id, user);
    return { success: true, data };
  }

  @Get(':id/fotos/:fotoId/arquivo')
  @Roles(...VEICULO_ROLES)
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @ApiOperation({ summary: 'Arquivo de uma foto do veículo (autenticado)' })
  async arquivo(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fotoId', ParseUUIDPipe) fotoId: string,
    @CurrentUser() user: RequestingUser,
    @Res() res: Response,
  ) {
    const arquivo = await this.fotosService.arquivo(id, fotoId, user);
    // Foto de cadastro (placa visível): só no cache do próprio navegador.
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type(arquivo.mime).send(arquivo.buffer);
  }

  @Put(':id/fotos/:tipo')
  @Roles(...VEICULO_ROLES)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Enviar ou substituir a foto de uma posição da galeria (ver GET /veiculos/fotos/posicoes)' })
  async enviar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('tipo') tipo: string,
    @Body() dto: EnviarVeiculoFotoDto,
    @CurrentUser() user: RequestingUser,
  ) {
    const data = await this.fotosService.enviar(id, VeiculoFotosService.tipoValido(tipo), dto.dataUrl, dto.nome, user);
    return { success: true, data };
  }

  @Delete(':id/fotos/:tipo')
  @Roles(...VEICULO_ROLES)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover a foto de uma posição' })
  async remover(@Param('id', ParseUUIDPipe) id: string, @Param('tipo') tipo: string, @CurrentUser() user: RequestingUser) {
    await this.fotosService.remover(id, VeiculoFotosService.tipoValido(tipo), user);
    return { success: true };
  }
}
