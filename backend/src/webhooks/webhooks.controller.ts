import { Controller, Post, Body, Headers, UnauthorizedException, HttpCode } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { WebhooksService, AsaasWebhookPayload } from './webhooks.service';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly webhooksService: WebhooksService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('asaas')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receber webhook do Asaas' })
  async asaas(
    @Body() payload: AsaasWebhookPayload,
    @Headers('asaas-access-token') token: string,
  ) {
    // Fail-closed: ASAAS_WEBHOOK_TOKEN não configurado é erro de configuração, não
    // "aceitar tudo" — sem isso, qualquer payload forjado seria processado como se
    // viesse do Asaas (ex.: confirmar pagamento falso).
    const expected = this.config.get<string>('ASAAS_WEBHOOK_TOKEN', '');
    if (!expected || token !== expected) {
      throw new UnauthorizedException('Token de webhook inválido');
    }
    await this.webhooksService.handleAsaas(payload);
    return { received: true };
  }
}
