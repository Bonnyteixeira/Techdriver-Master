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

// Mesmo escopo de acesso de Contratos (backend/src/contracts) — governança jurídica
// é centralizada na Matriz, sem TENANT_ADMIN (ver comentário no mock que este módulo substitui).
@ApiTags('Juridico Documentos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@RequireModule('juridico-contratos')
@Controller('juridico-documentos')
export class JuridicoDocumentosController {
  constructor(private readonly svc: JuridicoDocumentosService) {}

  @Get()
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Listar licenças/autorizações/assinaturas/documentos/procurações/termos' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'tipo', required: false, enum: TipoJuridicoDocumento })
  async findAll(@Query('tenantId') tenantId?: string, @Query('tipo') tipo?: TipoJuridicoDocumento) {
    const data = await this.svc.findAll(tenantId, tipo);
    return { success: true, data };
  }

  @Get(':id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.FINANCIAL_ADMIN, Role.AUDITOR_ADMIN)
  @ApiOperation({ summary: 'Buscar por ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.svc.findOne(id);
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
