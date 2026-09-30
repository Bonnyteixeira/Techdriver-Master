import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { BadRequestException, Controller, Get, Patch, Param, Body, UseGuards, HttpCode, HttpStatus, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { BrandingService } from './branding.service';
import { UpdateBrandingDto } from './dto/update-branding.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Branding')
@Controller('branding')
@ContextoRlsDaRota('rede', 'branding público por slug (tabela de rede)')
export class BrandingController {
  constructor(private readonly brandingService: BrandingService) {}

  // Endpoint público — sem autenticação — app e painel carregam a marca do tenant pelo slug
  @Get('public/:slug')
  @Throttle({ default: { limit: 300, ttl: 60000 } })
  @ApiOperation({ summary: 'Retorna identidade visual da operação pelo slug (público, sem auth)' })
  async findPublic(@Param('slug') slug: string) {
    const data = await this.brandingService.findBySlug(slug);
    return { success: true, data };
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Retorna identidade visual do tenant do usuário logado' })
  async findOwn(@CurrentUser('tenantId') tenantId: string | null) {
    // Papel sem franquia (Matriz, contador de escritório global): não existe
    // "marca própria" — antes o null chegava ao `where` e dava 500.
    if (!tenantId) throw new NotFoundException('Usuário sem franquia vinculada — use GET /branding/public/:slug');
    const data = await this.brandingService.findByTenantId(tenantId);
    return { success: true, data };
  }

  @Patch()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TENANT_ADMIN, Role.MASTER_ADMIN)
  @ApiBearerAuth('JWT')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Atualizar identidade visual do tenant — RN-WL-005 (versionado via auditoria)' })
  async update(
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('sub')      userId:   string,
    @Body() dto: UpdateBrandingDto,
  ) {
    if (!tenantId) throw new BadRequestException('Usuário sem franquia vinculada — a Matriz altera a marca de uma franquia em PATCH /master/tenants/:id/branding');
    const data = await this.brandingService.update(tenantId, userId, dto);
    return { success: true, data };
  }
}
