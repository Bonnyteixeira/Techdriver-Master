import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { BadRequestException, Controller, Get, Patch, Post, Param, Body, UseGuards, HttpCode, HttpStatus, NotFoundException, ParseUUIDPipe, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { BrandingService } from './branding.service';
import { UpdateBrandingDto } from './dto/update-branding.dto';
import { EnviarBrandAssetDto } from './dto/enviar-brand-asset.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

const SEM_FRANQUIA = 'Usuário sem franquia vinculada — a Matriz configura a marca de uma operação White Label em /master/tenants/:id/branding';

@ApiTags('Branding')
@Controller('branding')
@ContextoRlsDaRota('rede', 'branding público por slug e imagens públicas da marca (tabela de rede)')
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

  // Imagem da marca (logo/ícone/splash) — pública como a própria marca: o app
  // a exibe antes do login. Id imutável → cache longo.
  @Get('public/assets/:id')
  @Throttle({ default: { limit: 600, ttl: 60000 } })
  @ApiOperation({ summary: 'Imagem da marca (logo, ícone, splash) — público, sem auth' })
  async imagemPublica(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const arquivo = await this.brandingService.arquivo(id);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (arquivo.redirect) return res.redirect(302, arquivo.redirect);
    res.type(arquivo.mime).send(arquivo.buffer);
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
  @ApiOperation({ summary: 'Atualizar identidade visual da própria operação — exclusivo White Label (RN-WL-005, versionado via auditoria)' })
  async update(
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('sub')      userId:   string,
    @Body() dto: UpdateBrandingDto,
  ) {
    if (!tenantId) throw new BadRequestException(SEM_FRANQUIA);
    const data = await this.brandingService.update(tenantId, userId, dto, { exigirWhiteLabel: true });
    return { success: true, data };
  }

  @Post('assets')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TENANT_ADMIN, Role.MASTER_ADMIN)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Enviar logo, ícone ou splash da própria operação — exclusivo White Label' })
  async enviarImagem(
    @CurrentUser('tenantId') tenantId: string,
    @CurrentUser('sub')      userId:   string,
    @Body() dto: EnviarBrandAssetDto,
  ) {
    if (!tenantId) throw new BadRequestException(SEM_FRANQUIA);
    const data = await this.brandingService.enviarImagem(tenantId, dto.tipo, dto.dataUrl, dto.nome, userId);
    return { success: true, data };
  }

  @Get('historico')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.TENANT_ADMIN, Role.MANAGER, Role.MASTER_ADMIN)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Histórico de alterações da marca da própria operação (RN-WL-005)' })
  async historico(@CurrentUser('tenantId') tenantId: string) {
    if (!tenantId) throw new BadRequestException(SEM_FRANQUIA);
    const data = await this.brandingService.historico(tenantId);
    return { success: true, data };
  }
}
