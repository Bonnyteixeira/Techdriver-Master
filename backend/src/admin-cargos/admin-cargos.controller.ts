import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AdminCargosService } from './admin-cargos.service';
import { CreateAdminCargoDto, UpdateAdminCargoDto } from './dto/admin-cargo.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Cargos Administrativos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN)
@Controller('admin-cargos')
export class AdminCargosController {
  constructor(private readonly svc: AdminCargosService) {}

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(tenantId);
    return { success: true, data };
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const data = await this.svc.findOne(id);
    return { success: true, data };
  }

  @Post(':tenantId')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  async create(@Param('tenantId') tenantId: string, @Body() dto: CreateAdminCargoDto) {
    const data = await this.svc.create(tenantId, dto);
    return { success: true, message: 'Cargo criado com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  async update(@Param('id') id: string, @Body() dto: UpdateAdminCargoDto) {
    const data = await this.svc.update(id, dto);
    return { success: true, message: 'Cargo atualizado', data };
  }

  @Post(':id/duplicate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  async duplicate(@Param('id') id: string) {
    const data = await this.svc.duplicate(id);
    return { success: true, message: 'Cargo duplicado com sucesso', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  async remove(@Param('id') id: string) {
    await this.svc.remove(id);
    return { success: true, message: 'Cargo removido' };
  }
}
