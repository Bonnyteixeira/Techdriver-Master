import { Controller, Get, Put, Post, Delete, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SettingsService } from './settings.service';
import { CreateIaIntegrationDto } from './dto/create-ia-integration.dto';
import { EmailService } from '../email/email.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Role } from '../roles/roles.enum';

// Settings guarda chaves de API/credenciais de integração (Google Maps, WhatsApp,
// gateways de pagamento, IA) — nunca DRIVER/PASSENGER/FRANCHISEE. A checagem extra de
// MASTER_ADMIN/SUPER_ADMIN para escrita GLOBAL (tenantId null) já existe em
// SettingsService.upsertMany (PAPEIS_CONFIG_GLOBAL).
@ApiTags('Settings')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN, Role.TENANT_ADMIN)
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly emailService: EmailService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Listar configurações do tenant' })
  async findAll(@CurrentUser('tenantId') tenantId: string, @CurrentUser('role') role?: string) {
    // Achados reais de segurança: sem isto, um TENANT_ADMIN (papel de franquia)
    // lia em texto puro as credenciais de IA da Matriz (sanitizeForRole) e a
    // chave privada Firebase da plataforma (FCM_PRIVATE_KEY, só filtrada a
    // partir de 2026-09-30) — ver SettingsService.findAllParaResposta.
    return { success: true, data: await this.settingsService.findAllParaResposta(tenantId, role) };
  }

  @Put()
  @ApiOperation({ summary: 'Atualizar configurações do tenant (ou globais da plataforma, se MASTER_ADMIN/SUPER_ADMIN sem tenant)' })
  async update(
    @CurrentUser('tenantId') tenantId: string,
    @Body() updates: Record<string, string>,
    @CurrentUser('sub') userId?: string,
    @CurrentUser('role') role?: string,
  ) {
    await this.settingsService.upsertMany(tenantId, updates, userId, role);
    // A resposta passa pelo MESMO filtro do GET — antes devolvia a mescla crua.
    return { success: true, data: await this.settingsService.findAllParaResposta(tenantId, role) };
  }

  // E-mail Corporativo (Plataforma & Integrações) — chamada real ao Resend com o
  // remetente atualmente salvo, mesmo padrão de "Testar Conexão" do Asaas/Google Maps
  // (nunca simula sucesso). Só MASTER_ADMIN/SUPER_ADMIN: é config global da plataforma.
  @Post('test-email')
  @Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Enviar e-mail de teste com o remetente configurado — POST /settings/test-email' })
  async testEmail(@Body('to') to: string) {
    const result = await this.emailService.enviarTeste(to);
    return { success: result.sent, data: result };
  }

  // Achado real de concorrência (Auditoria Enterprise Platinum — Inteligência
  // Artificial): create/testar/remove eram feitos pelo FRONTEND via
  // GET+PUT /settings (lê a lista inteira, muta localmente, grava a lista
  // inteira de volta) — 2 cadastros concorrentes podiam apagar um ao outro
  // silenciosamente. Agora o backend recebe só o item que mudou e faz a
  // leitura+mutação+escrita atomicamente (SettingsService.mutateJsonList).
  @Post('ia-integrations')
  @ApiOperation({ summary: 'Cadastrar uma integração de IA (Plataforma & Integrações)' })
  async createIaIntegration(
    @CurrentUser('tenantId') tenantId: string | null,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: string,
    @Body() dto: CreateIaIntegrationDto,
  ) {
    const data = await this.settingsService.createIaIntegration(tenantId ?? null, dto, userId, role);
    return { success: true, message: 'Integração de IA cadastrada', data };
  }

  @Post('ia-integrations/:id/testar')
  @ApiOperation({ summary: 'Testar a credencial de uma integração de IA contra a API real do provedor' })
  async testarIaIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('tenantId') tenantId: string | null,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: string,
  ) {
    const data = await this.settingsService.testarIaIntegration(tenantId ?? null, id, userId, role);
    return { success: true, data };
  }

  @Delete('ia-integrations/:id')
  @ApiOperation({ summary: 'Remover uma integração de IA' })
  async removeIaIntegration(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('tenantId') tenantId: string | null,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: string,
  ) {
    await this.settingsService.removeIaIntegration(tenantId ?? null, id, userId, role);
    return { success: true, message: 'Integração de IA removida' };
  }
}
