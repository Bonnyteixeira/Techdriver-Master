import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { CompanyService } from './company.service';
import { UpsertCompanyProfileDto } from './dto/upsert-company-profile.dto';
import { UpsertSocialLinkDto } from './dto/upsert-social-link.dto';
import { UpsertAppVersionDto } from './dto/upsert-app-version.dto';
import { AppPlatform } from './entities/app-version.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';

interface RequestingUser {
  role: Role;
  tenantId?: string;
}

// Administração do conteúdo institucional exibido na tela Sobre do app
// (Painel Master). O app só lê — ver company-driver.controller.ts.
//
// Papéis de Matriz podem editar o padrão da rede (tenantId ausente) ou o de
// qualquer franquia via ?tenantId=; um admin de franquia só alcança o próprio
// tenant, nunca o padrão da rede — mesma regra do resolveScope já usado na
// Central de Ajuda.
const COMPANY_ADMIN_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Institucional / Sobre — Admin')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...COMPANY_ADMIN_ROLES)
@Controller('company')
export class CompanyController {
  constructor(private readonly svc: CompanyService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | undefined {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScope(user, tenantIdParam);
  }

  /* ─── Perfil institucional ────────────────────────────────────────────── */

  @Get('profile')
  @ApiOperation({ summary: 'Perfil institucional (sem tenantId = padrão da Matriz)' })
  @ApiQuery({ name: 'tenantId', required: false })
  async profile(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.findProfile(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Post('profile')
  @ApiOperation({ summary: 'Cria ou atualiza o perfil institucional' })
  async saveProfile(@CurrentUser() user: RequestingUser, @Body() dto: UpsertCompanyProfileDto) {
    const data = await this.svc.upsertProfile({ ...dto, tenantId: this.resolveScope(user, dto.tenantId) });
    return { success: true, data };
  }

  /* ─── Redes sociais ───────────────────────────────────────────────────── */

  @Get('social-links')
  @ApiQuery({ name: 'tenantId', required: false })
  async socialLinks(@CurrentUser() user: RequestingUser, @Query('tenantId') tenantId?: string) {
    const data = await this.svc.listSocialLinks(this.resolveScope(user, tenantId));
    return { success: true, data };
  }

  @Get('social-networks')
  @ApiOperation({ summary: 'Redes disponíveis para o seletor do Painel Master' })
  networks() {
    return { success: true, data: this.svc.listNetworks() };
  }

  @Post('social-links')
  @ApiOperation({ summary: 'Cria ou atualiza o link de uma rede' })
  async saveSocialLink(@CurrentUser() user: RequestingUser, @Body() dto: UpsertSocialLinkDto) {
    const data = await this.svc.upsertSocialLink({ ...dto, tenantId: this.resolveScope(user, dto.tenantId) });
    return { success: true, data };
  }

  @Delete('social-links/:id')
  async removeSocialLink(@CurrentUser() user: RequestingUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.svc.removeSocialLink(id, user);
    return { success: true, message: 'Link removido.' };
  }

  /* ─── Versões do aplicativo ───────────────────────────────────────────── */
  // Não é multi-tenant (o app é um só para a rede), então só a Matriz mexe.

  @Get('app-versions')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiQuery({ name: 'plataforma', required: false, enum: AppPlatform })
  async versions(@Query('plataforma') plataforma?: AppPlatform) {
    const data = await this.svc.listVersions(plataforma);
    return { success: true, data };
  }

  @Post('app-versions')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Registra a data de lançamento e as notas de uma versão publicada' })
  async saveVersion(@Body() dto: UpsertAppVersionDto) {
    const data = await this.svc.upsertVersion(dto);
    return { success: true, data };
  }

  @Delete('app-versions/:id')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  async removeVersion(@Param('id', ParseUUIDPipe) id: string) {
    await this.svc.removeVersion(id);
    return { success: true, message: 'Versão removida.' };
  }
}
