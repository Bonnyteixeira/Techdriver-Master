import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MarketplaceService } from './marketplace.service';
import { CreatePartnerDto } from './dto/create-partner.dto';
import { UpdatePartnerDto } from './dto/update-partner.dto';
import { PartnerCategory, PartnerStatus } from './entities/marketplace-partner.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

// RBAC Closure Audit (item 6 §10): CRUD de parceiros do marketplace é tela de
// Painel (não há consumidor mobile). Antes o GET não tinha @Roles — qualquer
// autenticado (inclusive DRIVER/PASSENGER) listava a carteira de parceiros.
const MARKETPLACE_READ_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Marketplace — Parceiros')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('marketplace')
@Controller('marketplace/partners')
export class MarketplaceController {
  constructor(private readonly marketplaceService: MarketplaceService) {}

  @Get()
  @Roles(...MARKETPLACE_READ_ROLES)
  @ApiOperation({ summary: 'Listar parceiros do marketplace — doc/17 §Fase 7' })
  @ApiQuery({ name: 'tenantId', required: false, description: 'Somente Matriz pode filtrar por franquia específica ou omitir para ver toda a rede' })
  @ApiQuery({ name: 'category', required: false, enum: PartnerCategory })
  @ApiQuery({ name: 'status',   required: false, enum: PartnerStatus })
  @ApiQuery({ name: 'cidade',   required: false })
  @ApiQuery({ name: 'estado',   required: false })
  @ApiQuery({ name: 'page',     required: false })
  @ApiQuery({ name: 'limit',    required: false })
  async findAll(
    @CurrentUser('tenantId') callerTenantId: string,
    @CurrentUser('role') role: string,
    @Query('tenantId') queryTenantId?: string,
    @Query('category') category?: PartnerCategory,
    @Query('status')   status?: PartnerStatus,
    @Query('cidade')   cidade?: string,
    @Query('estado')   estado?: string,
    @Query('page')     page  = 1,
    @Query('limit')    limit = 20,
  ) {
    const isMaster = MASTER_ROLES.includes(role as Role);
    // Franquia/demais papéis nunca escapam do próprio tenant; Matriz pode
    // filtrar por uma franquia específica ou ver toda a rede (sem filtro).
    const tenantId = isMaster ? (queryTenantId || undefined) : callerTenantId;
    const result = await this.marketplaceService.findAll(tenantId, category, status, cidade, estado, +page, +limit);
    return { success: true, ...result };
  }

  @Get(':id')
  @Roles(...MARKETPLACE_READ_ROLES)
  @ApiOperation({ summary: 'Buscar parceiro por ID' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('tenantId') tenantId: string,
  ) {
    const data = await this.marketplaceService.findOne(id, tenantId);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Cadastrar parceiro no marketplace' })
  async create(
    @CurrentUser('tenantId') callerTenantId: string,
    @CurrentUser('role')     role:     string,
    @CurrentUser('sub')      userId:   string,
    @Body() dto: CreatePartnerDto,
  ) {
    const isMaster = MASTER_ROLES.includes(role as Role);
    const tenantId = isMaster && dto.tenantId ? dto.tenantId : callerTenantId;
    const data = await this.marketplaceService.create(tenantId, userId, dto);
    return { success: true, message: 'Parceiro cadastrado com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Atualizar parceiro' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('sub')      userId:   string,
    @Body() dto: UpdatePartnerDto,
  ) {
    const data = await this.marketplaceService.update(id, tenantId, userId, dto);
    return { success: true, message: 'Parceiro atualizado', data };
  }

  @Patch(':id/activate')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ativar parceiro' })
  async activate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('sub')      userId:   string,
  ) {
    const data = await this.marketplaceService.activate(id, tenantId, userId);
    return { success: true, message: 'Parceiro ativado', data };
  }

  @Patch(':id/suspend')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspender parceiro' })
  async suspend(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('sub')      userId:   string,
  ) {
    const data = await this.marketplaceService.suspend(id, tenantId, userId);
    return { success: true, message: 'Parceiro suspenso', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remover parceiro (soft delete)' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('sub')      userId:   string,
  ) {
    await this.marketplaceService.remove(id, tenantId, userId);
  }
}
