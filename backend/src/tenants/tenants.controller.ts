import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TenantsService } from './tenants.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { TenantStatus } from './entities/tenant.entity';

@ApiTags('Tenants / Operações')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Listar operações/tenants' })
  async findAll(
    @Query('status') status?: TenantStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    const result = await this.tenantsService.findAll(status, +page, +limit);
    return { success: true, ...result };
  }

  @Get(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Buscar operação por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.tenantsService.findOne(id);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Criar nova operação/tenant' })
  async create(@Body() dto: CreateTenantDto) {
    const data = await this.tenantsService.create(dto);
    return { success: true, message: 'Operação criada com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar operação' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTenantDto) {
    const data = await this.tenantsService.update(id, dto);
    return { success: true, message: 'Operação atualizada', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Encerrar operação (soft delete)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.tenantsService.softDelete(id);
    return { success: true, message: 'Operação encerrada' };
  }

  @Post(':id/activate')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Ativar operação' })
  async activate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') requesterId: string) {
    const data = await this.tenantsService.activate(id, requesterId);
    return { success: true, message: 'Operação ativada', data };
  }

  @Post(':id/suspend')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Suspender operação' })
  async suspend(@Param('id', ParseUUIDPipe) id: string, @Body('reason') reason: string) {
    const data = await this.tenantsService.suspend(id, reason);
    return { success: true, message: 'Operação suspensa', data };
  }

  @Post(':id/block')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Bloquear operação' })
  async block(@Param('id', ParseUUIDPipe) id: string, @Body('reason') reason: string) {
    const data = await this.tenantsService.block(id, reason);
    return { success: true, message: 'Operação bloqueada', data };
  }
}
