import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { TenantPaymentProvidersService } from './tenant-payment-providers.service';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { IntegrationsService } from '../integrations/integrations.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockIntegrationsService = { testGateway: jest.fn() };
const mockAuditLogs = { log: jest.fn() };

describe('TenantPaymentProvidersService', () => {
  let service: TenantPaymentProvidersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantPaymentProvidersService,
        { provide: getRepositoryToken(TenantPaymentProvider), useValue: mockRepo },
        { provide: IntegrationsService, useValue: mockIntegrationsService },
        { provide: AuditLogsService, useValue: mockAuditLogs },
      ],
    }).compile();

    service = module.get(TenantPaymentProvidersService);
    jest.clearAllMocks();
  });

  it('create() salva com status INATIVO por padrão e audita', async () => {
    const dto = { nome: 'Mercado Pago', fornecedor: 'MERCADO_PAGO' } as any;
    mockRepo.create.mockReturnValue({ ...dto, tenantId: 'tenant-1', servicos: [], status: 'INATIVO' });
    mockRepo.save.mockResolvedValue({ id: 'tpp-1', ...dto, tenantId: 'tenant-1', status: 'INATIVO' });

    const result = await service.create('tenant-1', dto, 'user-1');

    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', status: 'INATIVO' }));
    expect(mockAuditLogs.log).toHaveBeenCalled();
    expect(result.id).toBe('tpp-1');
  });

  it('testar() chama IntegrationsService.testGateway e atualiza status ATIVO quando válido', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', fornecedor: 'ASAAS', ambiente: 'Sandbox', secretKey: 'chave' });
    mockIntegrationsService.testGateway.mockResolvedValue({ valid: true, message: 'ok' });

    await service.testar('tpp-1');

    expect(mockIntegrationsService.testGateway).toHaveBeenCalledWith('ASAAS', 'chave', 'Sandbox');
    expect(mockRepo.update).toHaveBeenCalledWith('tpp-1', expect.objectContaining({ status: 'ATIVO' }));
  });

  it('testar() marca ERRO quando a chave é inválida', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', fornecedor: 'ASAAS', ambiente: 'Sandbox', secretKey: 'chave-ruim' });
    mockIntegrationsService.testGateway.mockResolvedValue({ valid: false, message: 'erro' });

    await service.testar('tpp-1');

    expect(mockRepo.update).toHaveBeenCalledWith('tpp-1', expect.objectContaining({ status: 'ERRO' }));
  });

  it('findOne() lança NotFoundException quando não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('remove() apaga e audita', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', tenantId: 'tenant-1' });
    await service.remove('tpp-1', 'user-1');
    expect(mockRepo.delete).toHaveBeenCalledWith('tpp-1');
    expect(mockAuditLogs.log).toHaveBeenCalled();
  });
});
