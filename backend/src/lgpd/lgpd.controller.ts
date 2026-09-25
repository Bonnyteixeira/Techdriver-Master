import { Controller, ForbiddenException, Get, Post, Patch, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { LgpdService } from './lgpd.service';
import { CreateLgpdRequestDto } from './dto/create-lgpd-request.dto';
import { UpdateLgpdRequestDto } from './dto/update-lgpd-request.dto';
import { LgpdRequestStatus } from './entities/lgpd-request.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

// Leitura/registro/triagem de solicitações — AUDITOR_ADMIN incluído (observa o
// cumprimento da LGPD).
const LGPD_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.AUDITOR_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN];

// RBAC Closure Audit (item 2 §10): EXECUÇÃO de direito do titular — exportação
// de PII (portabilidade) e anonimização (irreversível). AUDITOR_ADMIN é papel de
// observação e NÃO executa essas ações; fica só na leitura/triagem acima.
const LGPD_EXECUCAO_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_ADMIN, Role.TENANT_ADMIN];

// Solicitações de titulares de dados (acesso/correção/portabilidade/revogação/exclusão)
// registradas e processadas pela equipe de suporte/compliance. A portabilidade também
// existe em AUTOATENDIMENTO (POST /lgpd/me/export — lgpd-self-export.controller.ts) e a
// exclusão pelo "Excluir Conta" dos apps. Franquia (TENANT_ADMIN) só enxerga/processa
// solicitações do próprio tenant; Matriz/Auditor opera globalmente.
@ApiTags('LGPD')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('lgpd/requests')
export class LgpdController {
  constructor(private readonly svc: LgpdService) {}

  private assertTenantAccess(tenantId: string | null | undefined, user: RequestingUser): void {
    if (ADMIN_ROLES.includes(user.role)) return;
    if ((tenantId ?? null) !== (user.tenantId ?? null)) {
      throw new ForbiddenException('Acesso negado a solicitação LGPD de outro tenant');
    }
  }

  @Get()
  @Roles(...LGPD_ROLES)
  @ApiOperation({ summary: 'Listar solicitações LGPD' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async findAll(
    @CurrentUser() user: RequestingUser,
    @Query('tenantId') tenantId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const scoped = resolveTenantScope(user, tenantId); // item 3 §10: fail-CLOSED
    const data = await this.svc.findRequests(undefined, scoped, page ? +page : 1, limit ? +limit : 20);
    return { success: true, ...data };
  }

  @Post()
  @Roles(...LGPD_ROLES)
  @ApiOperation({ summary: 'Registrar solicitação de titular (acesso/correção/portabilidade/revogação/exclusão)' })
  async create(@Body() dto: CreateLgpdRequestDto, @CurrentUser() user: RequestingUser) {
    this.assertTenantAccess(dto.tenantId, user);
    const data = await this.svc.createRequest(dto, user);
    return { success: true, message: 'Solicitação registrada com sucesso', data };
  }

  @Patch(':id')
  @Roles(...LGPD_ROLES)
  @ApiOperation({ summary: 'Atualizar status/observações de uma solicitação LGPD' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLgpdRequestDto,
    @CurrentUser() user: RequestingUser,
  ) {
    const req = await this.svc.findRequestById(id);
    this.assertTenantAccess(req.tenantId, user);
    const data = await this.svc.updateRequestStatus(id, user.sub, dto.status, dto.responseNotes);
    return { success: true, data };
  }

  @Post(':id/export')
  @Roles(...LGPD_EXECUCAO_ROLES)
  @ApiOperation({ summary: 'Exportar dados do titular (portabilidade — RN-LGPD-004) e concluir a solicitação — exige status APROVADO' })
  async export(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const req = await this.svc.findRequestById(id);
    this.assertTenantAccess(req.tenantId, user);
    const data = await this.svc.exportUserData(req, user, user.sub);
    await this.svc.updateRequestStatus(id, user.sub, LgpdRequestStatus.CONCLUIDO);
    return { success: true, data };
  }

  @Post(':id/anonymize')
  @Roles(...LGPD_EXECUCAO_ROLES)
  @ApiOperation({ summary: 'Anonimizar dados do titular (exclusão — RN-LGPD-005) e concluir a solicitação — exige status APROVADO' })
  async anonymize(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const req = await this.svc.findRequestById(id);
    this.assertTenantAccess(req.tenantId, user);
    await this.svc.anonymizeUser(req, user, user.sub);
    const data = await this.svc.updateRequestStatus(id, user.sub, LgpdRequestStatus.CONCLUIDO);
    return { success: true, message: 'Titular anonimizado com sucesso', data };
  }
}
