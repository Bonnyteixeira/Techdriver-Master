import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CitiesService } from './cities.service';
import { CreateCityDto } from './dto/create-city.dto';
import { UpdateCityDto } from './dto/update-city.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { CityStatus, CityType } from './entities/city.entity';

@ApiTags('Cities')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cities')
export class CitiesController {
  constructor(private readonly citiesService: CitiesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar cidades (GET /cities)' })
  @ApiQuery({ name: 'state', required: false })
  @ApiQuery({ name: 'cityType', required: false, enum: CityType })
  @ApiQuery({ name: 'status', required: false, enum: CityStatus })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @Query('state') state?: string,
    @Query('cityType') cityType?: CityType,
    @Query('status') status?: CityStatus,
    @Query('page') page = 1,
    @Query('limit') limit = 50,
  ) {
    const result = await this.citiesService.findAll(state, cityType, status, +page, +limit);
    return { success: true, ...result };
  }

  @Get('stats')
  @ApiOperation({ summary: 'Estatísticas de cidades' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getStats(@Query('tenantId') tenantId?: string) {
    const data = await this.citiesService.getStats(tenantId);
    return { success: true, data };
  }

  @Get('state/:uf')
  @ApiOperation({ summary: 'Listar cidades por estado (GET /cities/state/:uf)' })
  async findByState(@Param('uf') uf: string) {
    const data = await this.citiesService.findByState(uf);
    return { success: true, data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar cidade por ID (GET /cities/:id)' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.citiesService.findOne(id);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Criar cidade (POST /cities)' })
  async create(@Body() dto: CreateCityDto) {
    const data = await this.citiesService.create(dto);
    return { success: true, message: 'Cidade criada com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar cidade' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCityDto) {
    const data = await this.citiesService.update(id, dto);
    return { success: true, message: 'Cidade atualizada', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Ativar cidade' })
  async activate(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.citiesService.activate(id);
    return { success: true, message: 'Cidade ativada', data };
  }

  @Patch(':id/deactivate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Desativar cidade (requer motivo)' })
  async deactivate(@Param('id', ParseUUIDPipe) id: string, @Body('reason') reason: string) {
    const data = await this.citiesService.deactivate(id, reason);
    return { success: true, message: 'Cidade desativada', data };
  }

  @Patch(':id/transfer')
  @Roles(Role.MASTER_ADMIN)
  @ApiOperation({ summary: 'Transferir cidade para outro tenant (RN-PM-001)' })
  async transfer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('tenantId') tenantId: string,
    @Body('reason') reason: string,
    @CurrentUser('sub') userId: string,
  ) {
    const data = await this.citiesService.transfer(id, tenantId, reason, userId);
    return { success: true, message: 'Cidade transferida', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover cidade (soft delete — RN-035)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.citiesService.softDelete(id);
    return { success: true, message: 'Cidade removida' };
  }
}
