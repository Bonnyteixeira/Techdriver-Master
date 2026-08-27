import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';
import { IntegrationsService } from './integrations.service';

@ApiTags('Plataforma & Integrações — Testes reais de conectividade')
@ApiBearerAuth('JWT')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.MASTER_ADMIN, Role.SUPER_ADMIN)
@Controller('master/integrations')
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Post('google-maps/test')
  @ApiOperation({ summary: 'Validar uma chave do Google Maps chamando o Geocoding API real' })
  async testGoogleMaps(@Body('apiKey') apiKey: string) {
    const data = await this.integrationsService.testGoogleMaps(apiKey);
    return { success: true, data };
  }

  @Post('google-maps/test-apis')
  @ApiOperation({ summary: 'Validar a chave contra as 18 APIs do Google Maps Platform (as testáveis via API key chamadas de verdade; SDKs/OAuth-only reportados como não aplicável)' })
  async testGoogleMapsApis(@Body('apiKey') apiKey: string) {
    const data = await this.integrationsService.testGoogleMapsApis(apiKey);
    return { success: true, data };
  }

  @Post('weather/test')
  @ApiOperation({ summary: 'Validar uma chave de Clima (OpenWeatherMap) chamando o Current Weather real' })
  async testWeather(@Body('apiKey') apiKey: string) {
    const data = await this.integrationsService.testWeather(apiKey);
    return { success: true, data };
  }

  @Post('gateway/test')
  @ApiOperation({ summary: 'Validar credenciais de gateway de pagamento contra a API real do provedor' })
  async testGateway(@Body() body: { provider: string; apiKey: string; ambiente?: string }) {
    const data = await this.integrationsService.testGateway(body.provider, body.apiKey, body.ambiente ?? 'Sandbox');
    return { success: true, data };
  }

  @Post('ai/test')
  @ApiOperation({ summary: 'Validar credenciais de provedor de IA contra a API real do provedor' })
  async testAI(@Body() body: { provider: string; apiKey: string }) {
    const data = await this.integrationsService.testAI(body.provider, body.apiKey);
    return { success: true, data };
  }

  @Post('whatsapp/test')
  @ApiOperation({ summary: 'Validar credenciais de WhatsApp (Evolution API / Z-API / Meta Cloud API)' })
  async testWhatsApp(@Body() body: { provider: string; urlBase?: string; apiKey: string }) {
    const data = await this.integrationsService.testWhatsApp(body.provider, body.urlBase ?? '', body.apiKey);
    return { success: true, data };
  }

  @Post('whatsapp/qr')
  @ApiOperation({ summary: 'Gerar QR Code real de pareamento (Evolution API / Z-API)' })
  async whatsappQr(@Body() body: { provider: string; urlBase: string; apiKey: string; instanceName?: string }) {
    const data = await this.integrationsService.createWhatsAppQr(body.provider, body.urlBase, body.apiKey, body.instanceName ?? '');
    return { success: true, data };
  }

  @Get('whatsapp/qr-status')
  @ApiOperation({ summary: 'Consultar status da sessão WhatsApp (conectado/aguardando leitura)' })
  async whatsappQrStatus(
    @Query('provider') provider: string,
    @Query('urlBase') urlBase: string,
    @Query('apiKey') apiKey: string,
    @Query('instanceName') instanceName?: string,
  ) {
    const data = await this.integrationsService.getWhatsAppStatus(provider, urlBase, apiKey, instanceName ?? '');
    return { success: true, data };
  }
}
