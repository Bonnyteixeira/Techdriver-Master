import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DynamicFaresService } from './dynamic-fares.service';
import { CreateDynamicFareRuleDto, UpdateDynamicFareRuleDto } from './dto/dynamic-fare-rule.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { RequireModule } from '../common/decorators/require-module.decorator';

@ApiTags('Tarifas Dinâmicas')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('tarifas-dinamicas')
@Controller('dynamic-fares')
export class DynamicFaresController {
  constructor(private readonly svc: DynamicFaresService) {}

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
  async create(@Param('tenantId') tenantId: string, @Body() dto: CreateDynamicFareRuleDto) {
    const data = await this.svc.create(tenantId, dto);
    return { success: true, message: 'Regra criada com sucesso', data };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateDynamicFareRuleDto) {
    const data = await this.svc.update(id, dto);
    return { success: true, message: 'Regra atualizada com sucesso', data };
  }

  @Patch(':id/toggle-active')
  async toggleActive(@Param('id') id: string) {
    const data = await this.svc.toggleActive(id);
    return { success: true, message: 'Status atualizado', data };
  }

  @Post(':id/duplicate')
  async duplicate(@Param('id') id: string) {
    const data = await this.svc.duplicate(id);
    return { success: true, message: 'Regra duplicada com sucesso', data };
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.svc.remove(id);
    return { success: true, message: 'Regra removida' };
  }
}
