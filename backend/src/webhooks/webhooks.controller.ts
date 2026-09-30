import { ContextoRlsDaRota } from '../common/rls/rls.interceptor';
import { Controller, Post, Body, Headers, Param, Query, Req, UnauthorizedException, HttpCode, RawBodyRequest } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { WebhooksService, AsaasWebhookPayload } from './webhooks.service';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('webhooks')
@Controller('webhooks')
@ContextoRlsDaRota('rede', 'webhook do gateway localiza o pagamento pelo id externo, em qualquer franquia')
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
  @ApiOperation({ summary: 'Receber webhook de um gateway configurado por um tenant (Asaas, Mercado Pago, Pagar.me, Stripe, PagBank, Efí)' })
  async provider(
    @Param('provider') _provider: string,
    @Param('tenantPaymentProviderId') tenantPaymentProviderId: string,
    @Body() payload: unknown,
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-signature') xSignature: string | undefined,
    @Headers('x-request-id') xRequestId: string | undefined,
    @Headers('asaas-access-token') asaasToken: string | undefined,
    @Headers('stripe-signature') stripeSignature: string | undefined,
    @Headers('x-authenticity-token') pagbankToken: string | undefined,
    @Headers('authorization') authHeader: string | undefined,
    @Query('hmac') efiHmac: string | undefined,
  ) {
    // Cada gateway manda seu próprio header (ou query param) distintivo de
    // assinatura — dá pra escolher o formato certo só olhando qual chegou,
    // sem precisar saber o fornecedor aqui (quem resolve o adapter de verdade
    // é o tenant_payment_provider_id, no service). Stripe/PagBank assinam os
    // bytes crus do corpo (HMAC sobre rawBody), não o JSON reparseado — exige
    // rawBody:true habilitado em main.ts. Efí manda um hmac fixo na query
    // string da URL cadastrada, não um header. Pagar.me não manda nenhuma
    // assinatura (v5 não documenta esse mecanismo — ver
    // PagarmeAdapter.validateWebhook); `signature` fica undefined e o adapter
    // aceita de qualquer forma, contando com a URL por tenant.
    const rawBody = req.rawBody?.toString('utf8') ?? '';
    const body = payload as { data?: { id?: string } };
    let signature: string | undefined;
    if (asaasToken) signature = asaasToken;
    else if (stripeSignature) signature = `${stripeSignature}|${rawBody}`;
    else if (pagbankToken) signature = `${pagbankToken}|${rawBody}`;
    else if (efiHmac) signature = efiHmac;
    else if (xSignature) signature = `${xSignature}|${xRequestId ?? ''}|${body?.data?.id ?? ''}`;
    // TD-A10: Pagar.me v5 não assina o payload, mas manda Basic Auth se
    // configurado na URL do endpoint. PagarmeAdapter.validateWebhook agora
    // exige o webhookSecret do tenant (fail-closed).
    else if (authHeader) signature = authHeader;

    await this.webhooksService.handleProvider(tenantPaymentProviderId, payload, signature);
    return { received: true };
  }
}
