import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JuridicoDocumentosService } from './juridico-documentos.service';
import { CreateJuridicoDocumentoDto } from './dto/create-juridico-documento.dto';
import { UpdateJuridicoDocumentoDto } from './dto/update-juridico-documento.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { TipoJuridicoDocumento } from './entities/juridico-documento.entity';
import { resolveTenantScope, assertTenantAccess, assertValidTenantIdParam, ScopedRequester, ADMIN_ROLES } from '../common/utils/tenant-scope.util';

// GATE IA & INSIGHTS (§13) — escrita continua só-Matriz (governança jurídica
// centralizada), mas LEITURA do próprio tenant precisa existir: sem isso, a
// franquia com "juridico-contratos" habilitado tomava 403 ao abrir a própria
// tela de Licenças/Autorizações, e o IA & Insights mascarava esse 403 como
// "nenhuma pendência" — mesmo defeito e mesma correção de backend/src/contracts.
const JURIDICO_DOC_READ_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN, Role.TENANT_ADMIN, Role.MANAGER, Role.FRANCHISEE];

@ApiTags('Juridico Documentos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('juridico-contratos')
@Controller('juridico-documentos')
export class JuridicoDocumentosController {
  constructor(private readonly svc: JuridicoDocumentosService) {}

  @Get()
  @Roles(...JURIDICO_DOC_READ_ROLES)
  @ApiOperation({ summary: 'Listar licenças/autorizações/assinaturas/documentos/procurações/termos — franquia só o próprio tenant' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'tipo', required: false, enum: TipoJuridicoDocumento })
  async findAll(@CurrentUser() user: ScopedRequester, @Query('tenantId') tenantId?: string, @Query('tipo') tipo?: TipoJuridicoDocumento) {
    // GATE IA & INSIGHTS (segurança): tenantId malformado de um papel Matriz → 400, não 500.
    if (ADMIN_ROLES.includes(user.role as Role)) assertValidTenantIdParam(tenantId);
    const scope = resolveTenantScope(user, tenantId);
    const data = await this.svc.findAll(scope, tipo);
    return { success: true, data };
  }

  @Get(':id')
  @Roles(...JURIDICO_DOC_READ_ROLES)
  @ApiOperation({ summary: 'Buscar por ID — franquia só o próprio (IDOR)' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: ScopedRequester) {
    const data = await this.svc.findOne(id);
    assertTenantAccess(data.tenantId, user);
    return { success: true, data };
  }

  @Post()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Criar registro' })
  async create(@Body() dto: CreateJuridicoDocumentoDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.create(dto, userId);
    return { success: true, message: 'Registro criado com sucesso', data };
  }

  @Patch(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Atualizar registro' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateJuridicoDocumentoDto, @CurrentUser('sub') userId?: string) {
    const data = await this.svc.update(id, dto, userId);
    return { success: true, message: 'Registro atualizado', data };
  }

  @Delete(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Excluir registro' })
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId?: string) {
    await this.svc.remove(id, userId);
    return { success: true, message: 'Registro removido' };
  }
}
