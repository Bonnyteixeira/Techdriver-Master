import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, ParseUUIDPipe, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { DriverDocumentsService } from './driver-documents.service';
import { CreateDriverDocumentDto } from './dto/create-driver-document.dto';
import { DecideDriverDocumentDto } from './dto/decide-driver-document.dto';
import { SubmitOwnDriverDocumentDto } from './dto/submit-own-driver-document.dto';
import { DriverDocumentStatus } from './entities/driver-document.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RequireModule } from '../common/decorators/require-module.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';
import { resolveTenantScopeOrNull } from '../common/utils/tenant-scope.util';
import { RequestingUser } from './motoristas.service';

const MOTORISTA_MGMT_ROLES = [Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.MANAGER];

@ApiTags('Motoristas — Documentos')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard)
@Roles(...MOTORISTA_MGMT_ROLES)
@RequireModule('motoristas')
@Controller('motoristas/documentos')
export class DriverDocumentsController {
  constructor(private readonly svc: DriverDocumentsService) {}

  private resolveScope(user: { role: string; tenantId?: string | null }, tenantIdParam?: string): string | null {
    // RBAC Closure Audit (item 3 §10): helper único fail-CLOSED — papel de
    // franquia sem tenant vinculado agora recebe 403 em vez de "escopo de rede".
    return resolveTenantScopeOrNull(user, tenantIdParam);
  }

  // Central de Documentação (app mobile, tela Informações do Veículo) — rotas
  // de UM segmento fixo ("minhas"), precisam vir ANTES de qualquer rota com
  // parâmetro no mesmo controller (mesmo achado real documentado em
  // MotoristasModule sobre ordem de registro de rotas no Express).
  @Get('minhas')
  @Roles(Role.DRIVER)
  async listMinhas(@CurrentUser('sub') userId: string) {
    const data = await this.svc.listMinhas(userId);
    return { success: true, data };
  }

  @Post('minhas')
  @Roles(Role.DRIVER)
  async enviarMeu(@Body() dto: SubmitOwnDriverDocumentDto, @CurrentUser('sub') userId: string) {
    const data = await this.svc.enviarMeu(userId, dto);
    return { success: true, message: 'Documento enviado para análise', data };
  }

  @Get('minhas/:id/arquivo')
  @Roles(Role.DRIVER)
  async getMeuArquivo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') userId: string) {
    const data = await this.svc.getMeuArquivo(userId, id);
    return { success: true, data };
  }

  // Painel — situação documental de um motorista (tipos exigidos × enviados), sem o conteúdo dos arquivos.
  @Get('motorista/:motoristaId')
  async situacao(@Param('motoristaId', ParseUUIDPipe) motoristaId: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.situacaoDoMotorista(motoristaId, user);
    return { success: true, data };
  }

  // Painel — arquivo de um documento, entregue só ao abrir. Tipo pelos bytes;
  // PDF/imagem inline (visualização), o resto só como download.
  @Get(':id/arquivo')
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  async arquivo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser, @Res() res: Response) {
    const arq = await this.svc.arquivoParaPainel(id, user);
    const visualizavel = arq.mime === 'application/pdf' || arq.mime.startsWith('image/');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Documento pessoal: nunca executa nada, mesmo se aberto direto na aba.
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data: blob:; style-src 'unsafe-inline'; sandbox");
    res.setHeader('Content-Disposition', `${visualizavel ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(arq.nome)}`);
    res.type(arq.mime).send(arq.buffer);
  }

  @Get()
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: DriverDocumentStatus })
  @ApiQuery({ name: 'motoristaId', required: false })
  async list(
    @CurrentUser() user: { role: string; tenantId?: string | null },
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: DriverDocumentStatus,
    @Query('motoristaId') motoristaId?: string,
  ) {
    const data = await this.svc.list(this.resolveScope(user, tenantId), status, motoristaId);
    return { success: true, data };
  }

  @Post()
  async create(@Body() dto: CreateDriverDocumentDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.create(dto, user);
    return { success: true, message: 'Documento enviado para análise', data };
  }

  @Patch(':id/decidir')
  async decidir(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideDriverDocumentDto, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.decidir(id, dto.status, dto.motivoReprovacao, user);
    return { success: true, message: `Documento ${dto.status.toLowerCase()}`, data };
  }

  @Patch(':id/solicitar-reenvio')
  async solicitarReenvio(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestingUser) {
    const data = await this.svc.solicitarReenvio(id, user);
    return { success: true, message: 'Reenvio solicitado', data };
  }
}
