import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WebhooksService, GATEWAY_LAST_WEBHOOK_KEY } from './webhooks.service';
import { Payment, PaymentStatus } from '../payments/entities/payment.entity';
import { Setting } from '../settings/entities/setting.entity';

const mockPaymentRepo = { findOne: jest.fn(), update: jest.fn() };
const mockSettingsRepo = { findOne: jest.fn(), update: jest.fn(), create: jest.fn(), save: jest.fn() };

describe('WebhooksService', () => {
  let service: WebhooksService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebhooksService,
        { provide: getRepositoryToken(Payment), useValue: mockPaymentRepo },
        { provide: getRepositoryToken(Setting), useValue: mockSettingsRepo },
      ],
    }).compile();

    service = module.get(WebhooksService);
    jest.clearAllMocks();
  });

  it('handleAsaas atualiza o status do pagamento resolvido por externalReference', async () => {
    mockPaymentRepo.findOne.mockResolvedValue({ id: 'pay-1', status: PaymentStatus.PROCESSANDO });
    mockSettingsRepo.findOne.mockResolvedValue(null);

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-1', status: 'CONFIRMED', value: 100, netValue: 95, externalReference: 'pay-1' } });

    expect(mockPaymentRepo.update).toHaveBeenCalledWith('pay-1', { status: PaymentStatus.APROVADO });
  });

  it('handleAsaas não quebra quando o pagamento não é encontrado', async () => {
    mockPaymentRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.findOne.mockResolvedValue(null);

    await expect(service.handleAsaas({ event: 'PAYMENT_CONFIRMED', payment: { id: 'asaas-x', status: 'CONFIRMED', value: 100, netValue: 95 } })).resolves.toBeUndefined();
    expect(mockPaymentRepo.update).not.toHaveBeenCalled();
  });

  it('registra a data do último webhook recebido (cria a chave se não existir)', async () => {
    mockPaymentRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.create.mockImplementation((v) => v);

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED' });

    expect(mockSettingsRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: null, key: GATEWAY_LAST_WEBHOOK_KEY }));
    expect(mockSettingsRepo.save).toHaveBeenCalled();
  });

  it('atualiza a data do último webhook quando a chave já existe', async () => {
    mockPaymentRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'setting-1', key: GATEWAY_LAST_WEBHOOK_KEY });

    await service.handleAsaas({ event: 'PAYMENT_CONFIRMED' });

    expect(mockSettingsRepo.update).toHaveBeenCalledWith('setting-1', expect.objectContaining({ value: expect.any(String) }));
    expect(mockSettingsRepo.save).not.toHaveBeenCalled();
  });
});
