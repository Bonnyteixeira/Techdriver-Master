import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PassengerPaymentMethodsService } from './passenger-payment-methods.service';
import { PassengerPixKey } from '../security/entities/passenger-pix-key.entity';
import { PassengerCardToken } from '../security/entities/passenger-card-token.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { TenantPaymentProvider } from '../payment-providers/entities/tenant-payment-provider.entity';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SiemService } from '../siem/siem.service';
import { NotificationsService } from '../notifications/notifications.service';

const mockPixRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn(), manager: { transaction: jest.fn() } };
const mockCardRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn(), manager: { transaction: jest.fn() } };
const mockPassageirosRepo = { findOne: jest.fn(), update: jest.fn() };
const mockProvidersRepo = { findOne: jest.fn() };
const mockAsaasAdapter = { tokenizeCard: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockSiemService = { emit: jest.fn() };
const mockNotificationsService = { create: jest.fn() };

const passageiro = { id: 'passageiro-1', userId: 'user-1', tenantId: 'tenant-A', name: 'Maria', cpf: '52998224725', email: 'maria@test.com', aceitaDinheiro: true } as Passageiro;

describe('PassengerPaymentMethodsService', () => {
  let service: PassengerPaymentMethodsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PassengerPaymentMethodsService,
        { provide: getRepositoryToken(PassengerPixKey), useValue: mockPixRepo },
        { provide: getRepositoryToken(PassengerCardToken), useValue: mockCardRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageirosRepo },
        { provide: getRepositoryToken(TenantPaymentProvider), useValue: mockProvidersRepo },
        { provide: AsaasAdapter, useValue: mockAsaasAdapter },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: SiemService, useValue: mockSiemService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get(PassengerPaymentMethodsService);
    jest.clearAllMocks();
    mockPassageirosRepo.findOne.mockResolvedValue(passageiro);
    mockCardRepo.create.mockImplementation((v: any) => v);
    mockCardRepo.count.mockResolvedValue(0);
  });

  it('lança ForbiddenException quando o usuário logado não corresponde a um passageiro', async () => {
    mockPassageirosRepo.findOne.mockResolvedValue(null);
    await expect(service.listPixKeys('user-x')).rejects.toThrow(ForbiddenException);
  });

  describe('tokenizeCard — resolução do gateway', () => {
    const cardDto = { holderName: 'MARIA S', number: '4111111111111111', expiryMonth: '12', expiryYear: '2030', ccv: '123', holderDocument: '52998224725' };

    it('lança BadRequestException quando não há gateway ASAAS configurado (nem por tenant, nem global) — nunca finge sucesso', async () => {
      mockProvidersRepo.findOne.mockResolvedValue(null);
      await expect(service.tokenizeCard('user-1', cardDto)).rejects.toThrow(BadRequestException);
      expect(mockAsaasAdapter.tokenizeCard).not.toHaveBeenCalled();
    });

    it('prioriza o gateway ASAAS do próprio tenant sobre o default global', async () => {
      const providerTenant = { id: 'provider-tenant', tenantId: 'tenant-A', fornecedor: 'ASAAS', status: 'ATIVO', ambiente: 'Sandbox' };
      mockProvidersRepo.findOne.mockResolvedValueOnce(providerTenant); // 1ª busca: escopada ao tenant, já encontra
      mockCardRepo.findOne.mockResolvedValue(null);
      mockAsaasAdapter.tokenizeCard.mockResolvedValue({ customerId: 'cus_1', creditCardToken: 'tok_1', creditCardNumber: '**** 1111', creditCardBrand: 'VISA' });
      mockCardRepo.save.mockResolvedValue({ id: 'card-1', tenantPaymentProviderId: 'provider-tenant', gatewayToken: 'tok_1', brand: 'VISA', last4: '1111' });

      await service.tokenizeCard('user-1', cardDto);

      expect(mockProvidersRepo.findOne).toHaveBeenCalledTimes(1);
      expect(mockCardRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantPaymentProviderId: 'provider-tenant' }));
    });

    it('cai pro gateway ASAAS global (tenantId NULL) quando a franquia não tem o próprio', async () => {
      const providerGlobal = { id: 'provider-global', tenantId: null, fornecedor: 'ASAAS', status: 'ATIVO', ambiente: 'Sandbox' };
      mockProvidersRepo.findOne
        .mockResolvedValueOnce(null) // busca escopada ao tenant não encontra
        .mockResolvedValueOnce(providerGlobal); // fallback global encontra
      mockCardRepo.findOne.mockResolvedValue(null);
      mockAsaasAdapter.tokenizeCard.mockResolvedValue({ customerId: 'cus_1', creditCardToken: 'tok_1', creditCardNumber: '**** 1111', creditCardBrand: 'VISA' });
      mockCardRepo.save.mockResolvedValue({ id: 'card-1' });

      await service.tokenizeCard('user-1', cardDto);

      expect(mockProvidersRepo.findOne).toHaveBeenCalledTimes(2);
    });

    it('reaproveita o gatewayCustomerId de um cartão anterior no mesmo provedor, sem criar customer novo', async () => {
      const provider = { id: 'provider-1', tenantId: 'tenant-A', fornecedor: 'ASAAS', status: 'ATIVO', ambiente: 'Sandbox' };
      mockProvidersRepo.findOne.mockResolvedValue(provider);
      mockCardRepo.findOne.mockResolvedValue({ gatewayCustomerId: 'cus_existente' });
      mockAsaasAdapter.tokenizeCard.mockResolvedValue({ customerId: 'cus_existente', creditCardToken: 'tok_2', creditCardNumber: '**** 1111', creditCardBrand: 'VISA' });
      mockCardRepo.save.mockResolvedValue({ id: 'card-2' });

      await service.tokenizeCard('user-1', cardDto);

      expect(mockAsaasAdapter.tokenizeCard).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ customerId: 'cus_existente' }));
    });

    it('nunca devolve gatewayToken na resposta — só o service interno de cobrança lê essa coluna', async () => {
      const provider = { id: 'provider-1', tenantId: 'tenant-A', fornecedor: 'ASAAS', status: 'ATIVO', ambiente: 'Sandbox' };
      mockProvidersRepo.findOne.mockResolvedValue(provider);
      mockCardRepo.findOne.mockResolvedValue(null);
      mockAsaasAdapter.tokenizeCard.mockResolvedValue({ customerId: 'cus_1', creditCardToken: 'segredo-nao-pode-vazar', creditCardNumber: '**** 1111', creditCardBrand: 'VISA' });
      mockCardRepo.save.mockResolvedValue({ id: 'card-1', gatewayToken: 'segredo-nao-pode-vazar', brand: 'VISA', last4: '1111' });

      const result = await service.tokenizeCard('user-1', cardDto);

      expect(result).not.toHaveProperty('gatewayToken');
    });
  });

  describe('listAll', () => {
    it('nunca inclui gatewayToken na listagem de cartões', async () => {
      mockPixRepo.find.mockResolvedValue([]);
      mockCardRepo.find.mockResolvedValue([{ id: 'card-1', gatewayToken: 'segredo', brand: 'VISA', last4: '1111' }]);

      const result = await service.listAll('user-1');

      expect(result.cards[0]).not.toHaveProperty('gatewayToken');
      expect(result.aceitaDinheiro).toBe(true);
    });
  });
});
