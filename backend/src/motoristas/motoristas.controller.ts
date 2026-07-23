import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query,
  UseGuards, ParseUUIDPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MotoristasService } from './motoristas.service';
import { CreateMotoristaDto } from './dto/create-motorista.dto';
import { UpdateMotoristaDto } from './dto/update-motorista.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Role } from '../roles/roles.enum';
import { MotoristaSatus } from './entities/motorista.entity';

@ApiTags('Motoristas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('motoristas')
@Controller('motoristas')
export class MotoristasController {
  constructor(private readonly motoService: MotoristasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar motoristas' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: MotoristaSatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: MotoristaSatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.motoService.findAll(tenantId, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @ApiOperation({ summary: 'Estatísticas de motoristas' })
  async getStats(@Query('tenantId') tenantId?: string) {
    const data = await this.motoService.getStats(tenantId);
    return { success: true, data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar motorista por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.motoService.findOne(id);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Cadastrar motorista' })
  async create(@Body() dto: CreateMotoristaDto) {
    const data = await this.motoService.create(dto);
    return { success: true, message: 'Motorista cadastrado com sucesso', data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar motorista' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMotoristaDto) {
    const data = await this.motoService.update(id, dto);
    return { success: true, message: 'Motorista atualizado', data };
  }

  @Patch(':id/approve')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Aprovar motorista' })
  async approve(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.motoService.approve(id);
    return { success: true, message: 'Motorista aprovado', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Ativar motorista' })
  async activate(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.motoService.activate(id);
    return { success: true, message: 'Motorista ativado', data };
  }

  @Patch(':id/suspend')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Suspender motorista' })
  async suspend(@Param('id', ParseUUIDPipe) id: string, @Body() body: { reason: string }) {
    const data = await this.motoService.suspend(id, body.reason);
    return { success: true, message: 'Motorista suspenso', data };
  }

  @Patch(':id/block')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Bloquear motorista' })
  async block(@Param('id', ParseUUIDPipe) id: string, @Body() body: { reason: string }) {
    const data = await this.motoService.block(id, body.reason);
    return { success: true, message: 'Motorista bloqueado', data };
  }

  @Post(':id/status')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Alterar status online do motorista — POST /drivers/status (ONLINE/OFFLINE/BUSY)' })
  async setOnlineStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { status: 'ONLINE' | 'OFFLINE' | 'BUSY' },
  ) {
    const data = await this.motoService.setOnlineStatus(id, body.status);
    return { success: true, message: `Motorista ${body.status.toLowerCase()}`, data };
  }

  @Post(':id/documents')
  @Roles(Role.DRIVER, Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Enviar documentos do motorista — POST /drivers/documents' })
  async submitDocuments(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { documentType: string; documentUrl: string },
  ) {
    const data = await this.motoService.addDocument(id, body.documentType, body.documentUrl);
    return { success: true, message: 'Documento enviado para análise', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover motorista (soft delete)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.motoService.softDelete(id);
    return { success: true, message: 'Motorista removido' };
  }
}
