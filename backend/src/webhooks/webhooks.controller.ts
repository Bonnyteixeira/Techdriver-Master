import { Controller, Post, Body, Headers, Param, UnauthorizedException, HttpCode } from '@nestjs/common';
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

  // Arquitetura multi-gateway: cada tenant_payment_provider (o gateway
  // configurado por uma franquia ou pela Matriz na tela de Gateways) tem sua
  // própria URL de callback — .../webhooks/:provider/:tenantPaymentProviderId
  // — pra não depender de um único token global por provedor (cada tenant
  // tem seu próprio webhookSecret). `:provider` no path é só documentação da
  // rota; quem decide o adapter de verdade é o fornecedor salvo na linha.
  @Public()
  @Post(':provider/:tenantPaymentProviderId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receber webhook de um gateway configurado por um tenant (Asaas, Mercado Pago, ...)' })
  async provider(
    @Param('provider') _provider: string,
    @Param('tenantPaymentProviderId') tenantPaymentProviderId: string,
    @Body() payload: unknown,
    @Headers('x-signature') xSignature: string | undefined,
    @Headers('x-request-id') xRequestId: string | undefined,
    @Headers('asaas-access-token') asaasToken: string | undefined,
  ) {
    // Mercado Pago valida com x-signature+x-request-id+data.id combinados; Asaas
    // com o header de token direto — o adapter certo sabe interpretar o que
    // chegar aqui (ver AsaasAdapter/MercadoPagoAdapter.validateWebhook).
    const body = payload as { data?: { id?: string } };
    const signature = asaasToken ?? (xSignature ? `${xSignature}|${xRequestId ?? ''}|${body?.data?.id ?? ''}` : undefined);
    await this.webhooksService.handleProvider(tenantPaymentProviderId, payload, signature);
    return { received: true };
  }
}
