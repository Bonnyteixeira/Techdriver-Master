import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

const mockWebhooksService = {
  handleAsaas: jest.fn(),
};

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

    it('processa o payload sem checagem quando não há ASAAS_WEBHOOK_TOKEN configurado', async () => {
      mockConfigService.get.mockReturnValue('');
      mockWebhooksService.handleAsaas.mockResolvedValue(undefined);

      const result = await controller.asaas({ event: 'PAYMENT_CONFIRMED' } as any, 'qualquer-coisa');

      expect(mockWebhooksService.handleAsaas).toHaveBeenCalled();
      expect(result).toEqual({ received: true });
    });
  });
});
