import { Controller, Get, Put, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SettingsService } from './settings.service';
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
  async findAll(@CurrentUser('tenantId') tenantId: string) {
    const data = await this.settingsService.findAll(tenantId);
    return { success: true, data };
  }

  @Put()
  @ApiOperation({ summary: 'Atualizar configurações do tenant (ou globais da plataforma, se MASTER_ADMIN/SUPER_ADMIN sem tenant)' })
  async update(
    @CurrentUser('tenantId') tenantId: string,
    @Body() updates: Record<string, string>,
    @CurrentUser('sub') userId?: string,
    @CurrentUser('role') role?: string,
  ) {
    const data = await this.settingsService.upsertMany(tenantId, updates, userId, role);
    return { success: true, data };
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
}
