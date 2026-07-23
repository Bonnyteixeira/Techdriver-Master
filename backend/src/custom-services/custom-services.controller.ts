import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CustomServicesService } from './custom-services.service';
import { CreateCustomServiceDto, UpdateCustomServiceDto, CreateCustomServiceCategoryDto, UpdateCustomServiceCategoryDto } from './dto/custom-service.dto';
import { CustomServiceStatus } from './entities/custom-service.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Serviços Personalizados')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('servicos-personalizados')
@Controller('custom-services')
export class CustomServicesController {
  constructor(private readonly svc: CustomServicesService) {}

  @Get('categories')
  @ApiQuery({ name: 'tenantId', required: false })
  async listCategories(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.listCategories(tenantId);
    return { success: true, data };
  }

  @Post(':tenantId/categories')
  async createCategory(@Param('tenantId') tenantId: string, @Body() dto: CreateCustomServiceCategoryDto) {
    const data = await this.svc.createCategory(tenantId, dto);
    return { success: true, message: 'Categoria criada com sucesso', data };
  }

  @Patch('categories/:id')
  async updateCategory(@Param('id') id: string, @Body() dto: UpdateCustomServiceCategoryDto) {
    const data = await this.svc.updateCategory(id, dto);
    return { success: true, message: 'Categoria atualizada', data };
  }

  @Delete('categories/:id')
  async removeCategory(@Param('id') id: string) {
    await this.svc.removeCategory(id);
    return { success: true, message: 'Categoria removida' };
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  async list(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.list(tenantId);
    return { success: true, data };
  }

  @Get('resumo')
  @ApiOperation({ summary: 'Métricas consolidadas (Dashboard/Relatórios de Serviços Personalizados)' })
  @ApiQuery({ name: 'tenantId', required: false })
  async resumo(@Query('tenantId') tenantId?: string) {
    const data = await this.svc.resumo(tenantId);
    return { success: true, data };
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    const data = await this.svc.get(id);
    return { success: true, data };
  }

  @Post(':tenantId')
  async create(@Param('tenantId') tenantId: string, @Body() dto: CreateCustomServiceDto, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.create(tenantId, dto, userId);
    return { success: true, message: 'Serviço criado com sucesso', data };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateCustomServiceDto, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.update(id, dto, userId);
    return { success: true, message: 'Serviço atualizado', data };
  }

  @Patch(':id/status')
  async setStatus(@Param('id') id: string, @Body('status') status: CustomServiceStatus, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.setStatus(id, status, userId);
    return { success: true, message: 'Status atualizado', data };
  }

  @Post(':id/duplicate')
  async duplicate(@Param('id') id: string, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.duplicate(id, userId);
    return { success: true, message: 'Serviço duplicado', data };
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser('sub') userId?: string) {
    await this.svc.remove(id, userId);
    return { success: true, message: 'Serviço removido' };
  }
}
