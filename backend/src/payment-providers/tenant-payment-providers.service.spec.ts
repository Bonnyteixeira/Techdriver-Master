import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { TenantPaymentProvidersService } from './tenant-payment-providers.service';
import { TenantPaymentProvider } from './entities/tenant-payment-provider.entity';
import { IntegrationsService } from '../integrations/integrations.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ForbiddenException } from '@nestjs/common';
import { Role } from '../roles/roles.enum';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockIntegrationsService = { testGateway: jest.fn() };
const mockAuditLogs = { log: jest.fn() };

const master = { sub: 'user-1', role: Role.MASTER_ADMIN, tenantId: null };
const franqueadoA = { sub: 'a1', role: Role.TENANT_ADMIN, tenantId: 'tenant-1' };
const _franqueadoB = { sub: 'b1', role: Role.TENANT_ADMIN, tenantId: 'tenant-2' }; // reservado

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

    await service.testar('tpp-1', master);

    expect(mockIntegrationsService.testGateway).toHaveBeenCalledWith('ASAAS', 'chave', 'Sandbox');
    expect(mockRepo.update).toHaveBeenCalledWith('tpp-1', expect.objectContaining({ status: 'ATIVO' }));
  });

  it('testar() marca ERRO quando a chave é inválida', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', fornecedor: 'ASAAS', ambiente: 'Sandbox', secretKey: 'chave-ruim' });
    mockIntegrationsService.testGateway.mockResolvedValue({ valid: false, message: 'erro' });

    await service.testar('tpp-1', master);

    expect(mockRepo.update).toHaveBeenCalledWith('tpp-1', expect.objectContaining({ status: 'ERRO' }));
  });

  it('findOne() lança NotFoundException quando não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('remove() apaga e audita', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', tenantId: 'tenant-1' });
    await service.remove('tpp-1', master);
    expect(mockRepo.delete).toHaveBeenCalledWith('tpp-1');
    expect(mockAuditLogs.log).toHaveBeenCalled();
  });

  describe('TD-A05 — verificação de posse de tenant', () => {
    it('franquia A NÃO pode remover gateway da franquia B', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'tpp-2', tenantId: 'tenant-2' });
      await expect(service.remove('tpp-2', franqueadoA)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });

    it('franquia A NÃO pode testar gateway da franquia B (não aciona credenciais alheias)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'tpp-2', tenantId: 'tenant-2', fornecedor: 'ASAAS', secretKey: 'k' });
      await expect(service.testar('tpp-2', franqueadoA)).rejects.toThrow(ForbiddenException);
      expect(mockIntegrationsService.testGateway).not.toHaveBeenCalled();
    });

    it('franquia A NÃO pode editar gateway da franquia B', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'tpp-2', tenantId: 'tenant-2' });
      await expect(service.update('tpp-2', { secretKey: 'x' } as any, franqueadoA)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('franquia A opera normalmente no próprio gateway', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', tenantId: 'tenant-1' });
      await expect(service.remove('tpp-1', franqueadoA)).resolves.toBeUndefined();
    });
  });

  describe('update() — alinhado a criar/excluir: papel de gestão + posse do tenant, sem MFA', () => {
    it('atualiza o gateway e audita (confirmação de senha é no cliente)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', tenantId: 'tenant-1' });

      await service.update('tpp-1', { secretKey: 'nova-chave' } as any, master, '1.2.3.4');

      expect(mockRepo.update).toHaveBeenCalledWith('tpp-1', { secretKey: 'nova-chave' });
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PAYMENT_GATEWAY_EDICAO', resourceId: 'tpp-1', ip: '1.2.3.4' }));
    });

    it('descarta mfaCode legado do corpo sem gravar como coluna', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', tenantId: 'tenant-1' });
      await service.update('tpp-1', { nome: 'Novo Nome', mfaCode: '123456' } as any, master);
      expect(mockRepo.update).toHaveBeenCalledWith('tpp-1', { nome: 'Novo Nome' });
    });

    it('credencial vazia ou mascarada ("••••••••") não sobrescreve o valor salvo', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'tpp-1', tenantId: 'tenant-1' });
      await service.update('tpp-1', { ambiente: 'Produção', secretKey: '••••••••', webhookSecret: '' } as any, master);
      expect(mockRepo.update).toHaveBeenCalledWith('tpp-1', { ambiente: 'Produção' });
    });

    it('rejeita edição de gateway de outro tenant antes de qualquer escrita', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'tpp-2', tenantId: 'tenant-2' });
      await expect(service.update('tpp-2', { secretKey: 'x' } as any, franqueadoA)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });
  });

  // Certificação de produção (achado CRÍTICO real — Secrets Exposure):
  // secretKey/accessToken/webhookSecret/certificado/chavePix são
  // criptografados em repouso, mas o Repository já devolve DEcriptografado —
  // list()/create()/update()/testar() nunca podem devolver o valor de
  // verdade pro cliente HTTP, senão qualquer TENANT_ADMIN/MANAGER que abre a
  // tela "Gateways" lê a credencial real (inclusive webhookSecret, que
  // anularia a verificação de assinatura de webhook).
  describe('sanitização de credenciais na resposta HTTP (achado crítico — Secrets Exposure)', () => {
    const providerComSegredos: any = {
      id: 'tpp-1', tenantId: 'tenant-1', nome: 'Asaas', fornecedor: 'ASAAS', ambiente: 'Produção',
      publicKey: 'pub-123', secretKey: 'sk_live_super_secreto', accessToken: 'tok_super_secreto',
      webhookSecret: 'whsec_super_secreto', certificado: 'MIIB...certificado-mtls', chavePix: 'chave-pix@banco.com',
      status: 'ATIVO',
    };

    it('list() nunca devolve secretKey/accessToken/webhookSecret/certificado/chavePix em texto puro', async () => {
      mockRepo.find.mockResolvedValue([providerComSegredos]);
      const [result] = await service.list('tenant-1');

      expect(result.secretKey).not.toBe('sk_live_super_secreto');
      expect(result.accessToken).not.toBe('tok_super_secreto');
      expect(result.webhookSecret).not.toBe('whsec_super_secreto');
      expect(result.certificado).not.toBe('MIIB...certificado-mtls');
      expect(result.chavePix).not.toBe('chave-pix@banco.com');
      // publicKey não é sensível (é público por natureza) — segue exposto normalmente
      expect(result.publicKey).toBe('pub-123');
    });

    it('create() devolve o registro criado sem ecoar as credenciais em texto puro', async () => {
      mockRepo.create.mockReturnValue(providerComSegredos);
      mockRepo.save.mockResolvedValue(providerComSegredos);

      const result = await service.create('tenant-1', { nome: 'Asaas', fornecedor: 'ASAAS', secretKey: 'sk_live_super_secreto' } as any, 'user-1');

      expect(result.secretKey).not.toBe('sk_live_super_secreto');
    });

    it('update() devolve o registro atualizado sem ecoar as credenciais em texto puro', async () => {
      mockRepo.findOne.mockResolvedValue(providerComSegredos);
      const result = await service.update('tpp-1', { secretKey: 'nova-chave' } as any, master);
      expect(result.secretKey).not.toBe('sk_live_super_secreto');
      expect(result.secretKey).not.toBe('nova-chave');
    });

    it('testar() devolve o registro sem ecoar as credenciais em texto puro (mesmo tendo lido o valor real internamente pro teste)', async () => {
      mockRepo.findOne.mockResolvedValue(providerComSegredos);
      mockIntegrationsService.testGateway.mockResolvedValue({ valid: true, message: 'ok' });

      const result = await service.testar('tpp-1', master);

      // internamente USA a chave real pra testar de verdade...
      expect(mockIntegrationsService.testGateway).toHaveBeenCalledWith('ASAAS', 'sk_live_super_secreto', 'Produção');
      // ...mas NUNCA devolve ela pro chamador HTTP
      expect(result.provider.secretKey).not.toBe('sk_live_super_secreto');
      expect(result.teste).toEqual({ valid: true, message: 'ok' });
    });

    it('campo mascarado ainda sinaliza "configurado" (não vira undefined/vazio) para a UI mostrar o estado', async () => {
      mockRepo.find.mockResolvedValue([providerComSegredos]);
      const [result] = await service.list('tenant-1');
      expect(result.secretKey).toBeTruthy(); // placeholder mascarado, não string vazia
    });

    it('campo nunca configurado (null) continua null — não vira um placeholder mascarado falso', async () => {
      mockRepo.find.mockResolvedValue([{ ...providerComSegredos, secretKey: null, webhookSecret: null }]);
      const [result] = await service.list('tenant-1');
      expect(result.secretKey).toBeNull();
      expect(result.webhookSecret).toBeNull();
    });
  });
});
