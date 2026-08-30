import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

const mockWebhooksService = {
  handleAsaas: jest.fn(),
  handleProvider: jest.fn(),
};

function reqComRawBody(rawBody: string) {
  return { rawBody: Buffer.from(rawBody, 'utf8') } as any;
}

const mockConfigService = {
  get: jest.fn(),
};

describe('WebhooksController', () => {
  let controller: WebhooksController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WebhooksController],
      providers: [
        { provide: WebhooksService, useValue: mockWebhooksService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    controller = module.get<WebhooksController>(WebhooksController);
    jest.clearAllMocks();
  });

  describe('asaas', () => {
    it('processa o payload quando o token bate com o configurado', async () => {
      mockConfigService.get.mockReturnValue('token-secreto');
      mockWebhooksService.handleAsaas.mockResolvedValue(undefined);

      const result = await controller.asaas({ event: 'PAYMENT_CONFIRMED' } as any, 'token-secreto');

      expect(mockWebhooksService.handleAsaas).toHaveBeenCalledWith({ event: 'PAYMENT_CONFIRMED' });
      expect(result).toEqual({ received: true });
    });

    it('rejeita com 401 quando o token não bate com o configurado', async () => {
      mockConfigService.get.mockReturnValue('token-secreto');

      await expect(controller.asaas({ event: 'PAYMENT_CONFIRMED' } as any, 'token-errado')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockWebhooksService.handleAsaas).not.toHaveBeenCalled();
    });

    it('rejeita (fail-closed) quando ASAAS_WEBHOOK_TOKEN não está configurado — nunca aceita tudo', async () => {
      mockConfigService.get.mockReturnValue('');

      await expect(controller.asaas({ event: 'PAYMENT_CONFIRMED' } as any, 'qualquer-coisa')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockWebhooksService.handleAsaas).not.toHaveBeenCalled();
    });
  });

  describe('provider', () => {
    beforeEach(() => {
      mockWebhooksService.handleProvider.mockResolvedValue(undefined);
    });

    it('Asaas: passa o token direto como assinatura', async () => {
      await controller.provider('asaas', 'tpp-1', { payment: { id: 'p1' } }, reqComRawBody('{}'), undefined, undefined, 'token-do-tenant', undefined, undefined, undefined, undefined);
      expect(mockWebhooksService.handleProvider).toHaveBeenCalledWith('tpp-1', { payment: { id: 'p1' } }, 'token-do-tenant');
    });

    it('Mercado Pago: monta x-signature|x-request-id|data.id', async () => {
      await controller.provider('mercado_pago', 'tpp-2', { data: { id: '123' } }, reqComRawBody('{}'), 'ts=1,v1=abc', 'req-1', undefined, undefined, undefined, undefined, undefined);
      expect(mockWebhooksService.handleProvider).toHaveBeenCalledWith('tpp-2', { data: { id: '123' } }, 'ts=1,v1=abc|req-1|123');
    });

    it('Stripe: monta stripe-signature|rawBody', async () => {
      const req = reqComRawBody('{"type":"payment_intent.succeeded"}');
      await controller.provider('stripe', 'tpp-3', { type: 'payment_intent.succeeded' }, req, undefined, undefined, undefined, 't=1,v1=xyz', undefined, undefined, undefined);
      expect(mockWebhooksService.handleProvider).toHaveBeenCalledWith('tpp-3', { type: 'payment_intent.succeeded' }, `t=1,v1=xyz|{"type":"payment_intent.succeeded"}`);
    });

    it('Pagar.me: sem Authorization → signature undefined (o adapter rejeita — TD-A10 fail-closed)', async () => {
      const req = reqComRawBody('{"data":{"id":"ch_1"}}');
      await controller.provider('pagarme', 'tpp-4', { data: { id: 'ch_1' } }, req, undefined, undefined, undefined, undefined, undefined, undefined, undefined);
      expect(mockWebhooksService.handleProvider).toHaveBeenCalledWith('tpp-4', { data: { id: 'ch_1' } }, undefined);
    });

    it('PagBank: monta x-authenticity-token|rawBody', async () => {
      const req = reqComRawBody('{"id":"CHAR_1"}');
      await controller.provider('pagbank', 'tpp-6', { id: 'CHAR_1' }, req, undefined, undefined, undefined, undefined, 'abc123hash', undefined, undefined);
      expect(mockWebhooksService.handleProvider).toHaveBeenCalledWith('tpp-6', { id: 'CHAR_1' }, `abc123hash|{"id":"CHAR_1"}`);
    });

    it('Efí: repassa o hmac da query string direto como assinatura', async () => {
      await controller.provider('efi', 'tpp-7', { pix: [{ txid: 't1' }] }, reqComRawBody('{}'), undefined, undefined, undefined, undefined, undefined, undefined, 'hmac-da-url');
      expect(mockWebhooksService.handleProvider).toHaveBeenCalledWith('tpp-7', { pix: [{ txid: 't1' }] }, 'hmac-da-url');
    });

    it('sem nenhum header de assinatura conhecido, repassa signature undefined', async () => {
      await controller.provider('outro', 'tpp-5', {}, reqComRawBody(''), undefined, undefined, undefined, undefined, undefined, undefined, undefined);
      expect(mockWebhooksService.handleProvider).toHaveBeenCalledWith('tpp-5', {}, undefined);
    });
  });
});
