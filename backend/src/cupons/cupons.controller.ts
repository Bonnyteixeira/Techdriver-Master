import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CuponsService } from './cupons.service';
import { CreateCupomDto } from './dto/create-cupom.dto';
import { UpdateCupomDto } from './dto/update-cupom.dto';
import { ValidarCupomDto } from './dto/validar-cupom.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { Role } from '../roles/roles.enum';
import { CupomStatus } from './entities/cupom.entity';

@ApiTags('Cupons')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('marketing-promocoes')
@Controller('cupons')
export class CuponsController {
  constructor(private readonly service: CuponsService) {}

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Criar cupom de desconto' })
  async create(@Body() dto: CreateCupomDto) {
    const data = await this.service.create(dto);
    return { success: true, message: 'Cupom criado com sucesso', data };
  }

  @Get()
  @ApiOperation({ summary: 'Listar cupons' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status',   required: false, enum: CupomStatus })
  @ApiQuery({ name: 'page',     required: false })
  @ApiQuery({ name: 'limit',    required: false })
  async findAll(
    @Query('tenantId') tenantId?: string,
    @Query('status')   status?: CupomStatus,
    @Query('page')     page = 1,
    @Query('limit')    limit = 20,
  ) {
    const result = await this.service.findAll({ tenantId, status, page: +page, limit: +limit });
    return { success: true, ...result };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar cupom por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.service.findOne(id);
    return { success: true, data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Atualizar cupom' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCupomDto) {
    const data = await this.service.update(id, dto);
    return { success: true, message: 'Cupom atualizado', data };
  }

  @Patch(':id/ativar')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Ativar cupom' })
  async ativar(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.service.ativar(id);
    return { success: true, message: 'Cupom ativado', data };
  }

  @Patch(':id/desativar')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Desativar cupom' })
  async desativar(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.service.desativar(id);
    return { success: true, message: 'Cupom desativado', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remover cupom' })
  async remover(@Param('id', ParseUUIDPipe) id: string) {
    await this.service.remover(id);
  }

  @Post('validar')
  @ApiOperation({ summary: 'Validar cupom antes de aplicar na corrida' })
  async validar(@Body() dto: ValidarCupomDto) {
    const result = await this.service.validar(dto);
    return { success: true, data: result };
  }
}
