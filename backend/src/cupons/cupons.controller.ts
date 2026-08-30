import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, Query, UseGuards, ParseUUIDPipe, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { CuponsService, RequestingUser } from './cupons.service';
import { CreateCupomDto } from './dto/create-cupom.dto';
import { UpdateCupomDto } from './dto/update-cupom.dto';
import { ValidarCupomDto } from './dto/validar-cupom.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AllowAnyAuthenticated } from '../common/decorators/allow-any-authenticated.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { CupomStatus } from './entities/cupom.entity';

// RBAC Closure Audit (item 6 §10): listagem/detalhe de cupons é tela de
// Marketing & Promoções (Painel) — antes sem @Roles, um PASSENGER/DRIVER
// autenticado enumerava todos os códigos de desconto do tenant.
// TD-A02 (Remediação Go-Live): além do @Roles, todas as rotas agora resolvem
// o escopo de tenant no service (@CurrentUser) — franquia travada no próprio
// tenant, cupom de rede só Master. Ver cupons.service.ts.
const CUPONS_READ_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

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
  async create(@Body() dto: CreateCupomDto, @CurrentUser() user: RequestingUser) {
    const data = await this.service.create(dto, user);
    return { success: true, message: 'Cupom criado com sucesso', data };
  }

  @Get()
  @Roles(...CUPONS_READ_ROLES)
  @ApiOperation({ summary: 'Listar cupons' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status',   required: false, enum: CupomStatus })
  @ApiQuery({ name: 'page',     required: false })
  @ApiQuery({ name: 'limit',    required: false })
  async findAll(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('status')   status?: CupomStatus,
    @Query('page')     page = 1,
    @Query('limit')    limit = 20,
  ) {
    const result = await this.service.findAll({ user, tenantId, status, page: +page, limit: +limit });
    return { success: true, ...result };
  }

  @Get(':id')
  @Roles(...CUPONS_READ_ROLES)
  @ApiOperation({ summary: 'Buscar cupom por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.service.findOne(id, user);
    return { success: true, data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Atualizar cupom' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCupomDto, @CurrentUser() user: RequestingUser) {
    const data = await this.service.update(id, dto, user);
    return { success: true, message: 'Cupom atualizado', data };
  }

  @Patch(':id/ativar')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Ativar cupom' })
  async ativar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.service.ativar(id, user);
    return { success: true, message: 'Cupom ativado', data };
  }

  @Patch(':id/desativar')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: 'Desativar cupom' })
  async desativar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.service.desativar(id, user);
    return { success: true, message: 'Cupom desativado', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remover cupom' })
  async remover(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    await this.service.remover(id, user);
  }

  @Post('validar')
  @AllowAnyAuthenticated() // passageiro valida o código na tela de Solicitar Corrida (mobile CUPOM_VALIDAR)
  @ApiOperation({ summary: 'Validar cupom antes de aplicar na corrida' })
  async validar(@Body() dto: ValidarCupomDto, @CurrentUser() user: RequestingUser) {
    const result = await this.service.validar(dto, user);
    return { success: true, data: result };
  }
}
