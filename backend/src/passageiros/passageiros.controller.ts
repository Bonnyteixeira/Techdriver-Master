import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query,
  UseGuards, ParseUUIDPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PassageirosService } from './passageiros.service';
import { CreatePassageiroDto } from './dto/create-passageiro.dto';
import { UpdatePassageiroDto } from './dto/update-passageiro.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Role } from '../roles/roles.enum';
import { PassageiroStatus } from './entities/passageiro.entity';

@ApiTags('Passageiros')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('passageiros')
@Controller('passageiros')
export class PassageirosController {
  constructor(private readonly passService: PassageirosService) {}

  @Get()
  @ApiOperation({ summary: 'Listar passageiros' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: PassageiroStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: PassageiroStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.passService.findAll(tenantId, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @ApiOperation({ summary: 'Estatísticas de passageiros' })
  async getStats(@Query('tenantId') tenantId?: string) {
    const data = await this.passService.getStats(tenantId);
    return { success: true, data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar passageiro por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.passService.findOne(id);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Cadastrar passageiro' })
  async create(@Body() dto: CreatePassageiroDto) {
    const data = await this.passService.create(dto);
    return { success: true, message: 'Passageiro cadastrado com sucesso', data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar passageiro' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePassageiroDto) {
    const data = await this.passService.update(id, dto);
    return { success: true, message: 'Passageiro atualizado', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Ativar passageiro' })
  async activate(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.passService.activate(id);
    return { success: true, message: 'Passageiro ativado', data };
  }

  @Patch(':id/block')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'Bloquear passageiro' })
  async block(@Param('id', ParseUUIDPipe) id: string, @Body() body: { reason: string }) {
    const data = await this.passService.block(id, body.reason);
    return { success: true, message: 'Passageiro bloqueado', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover passageiro (soft delete)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.passService.softDelete(id);
    return { success: true, message: 'Passageiro removido' };
  }
}
