import { Test, TestingModule } from '@nestjs/testing';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { EmailService } from '../email/email.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

const allowGuard = { canActivate: () => true };

const mockSettingsService = {
  findAll: jest.fn(),
  sanitizeForRole: jest.fn((data: Record<string, string>) => data),
  upsertMany: jest.fn(),
  createIaIntegration: jest.fn(),
  testarIaIntegration: jest.fn(),
  removeIaIntegration: jest.fn(),
};

const mockEmailService = {
  enviarTeste: jest.fn(),
};

describe('SettingsController', () => {
  let controller: SettingsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettingsController],
      providers: [
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: EmailService, useValue: mockEmailService },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .compile();

    controller = module.get<SettingsController>(SettingsController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('retorna as configurações do tenant do usuário atual, passadas pelo filtro de segredos por papel', async () => {
      mockSettingsService.findAll.mockResolvedValue({ GOOGLE_MAPS_API_KEY: 'abc' });
      mockSettingsService.sanitizeForRole.mockReturnValue({ GOOGLE_MAPS_API_KEY: 'abc' });

      const result = await controller.findAll('t1', 'TENANT_ADMIN');

      expect(mockSettingsService.findAll).toHaveBeenCalledWith('t1');
      expect(mockSettingsService.sanitizeForRole).toHaveBeenCalledWith({ GOOGLE_MAPS_API_KEY: 'abc' }, 'TENANT_ADMIN');
      expect(result).toEqual({ success: true, data: { GOOGLE_MAPS_API_KEY: 'abc' } });
    });

    // Achado real (Auditoria Identity/Access/Governance): GET /settings
    // mesclava as credenciais globais de IA (Matriz) em qualquer resposta,
    // inclusive pra TENANT_ADMIN — este teste prova que o controller sempre
    // repassa pelo sanitizeForRole antes de devolver ao cliente, não só nos
    // casos "felizes" onde o mock devolve o dado como veio.
    it('nunca devolve o retorno cru de findAll sem passar por sanitizeForRole', async () => {
      mockSettingsService.findAll.mockResolvedValue({ PLATFORM_AI_INTEGRATIONS: '[{"apiKey":"sk-secreta-de-verdade"}]' });
      mockSettingsService.sanitizeForRole.mockReturnValue({ PLATFORM_AI_INTEGRATIONS: '[{"apiKey":"••••••••erdade"}]' });

      const result = await controller.findAll('t1', 'TENANT_ADMIN');

      expect(result.data.PLATFORM_AI_INTEGRATIONS).not.toContain('sk-secreta-de-verdade');
    });
  });

  describe('update', () => {
    it('repassa tenantId, updates, userId e role ao service', async () => {
      mockSettingsService.upsertMany.mockResolvedValue({ GOOGLE_MAPS_API_KEY: 'nova-chave' });

      const result = await controller.update('t1', { GOOGLE_MAPS_API_KEY: 'nova-chave' }, 'u1', 'TENANT_ADMIN');

      expect(mockSettingsService.upsertMany).toHaveBeenCalledWith('t1', { GOOGLE_MAPS_API_KEY: 'nova-chave' }, 'u1', 'TENANT_ADMIN');
      expect(result).toEqual({ success: true, data: { GOOGLE_MAPS_API_KEY: 'nova-chave' } });
    });

    it('funciona sem tenantId (configuração global da Matriz)', async () => {
      mockSettingsService.upsertMany.mockResolvedValue({ FEATURE_X: 'on' });

      await controller.update(undefined as any, { FEATURE_X: 'on' }, 'u1', 'MASTER_ADMIN');

      expect(mockSettingsService.upsertMany).toHaveBeenCalledWith(undefined, { FEATURE_X: 'on' }, 'u1', 'MASTER_ADMIN');
    });
  });

  describe('testEmail', () => {
    it('repassa o destinatário ao EmailService e retorna o resultado real do envio', async () => {
      mockEmailService.enviarTeste.mockResolvedValue({ sent: true, from: 'TechDriver <noreply@techdriver.com.br>' });

      const result = await controller.testEmail('admin@techdriver.com.br');

      expect(mockEmailService.enviarTeste).toHaveBeenCalledWith('admin@techdriver.com.br');
      expect(result).toEqual({ success: true, data: { sent: true, from: 'TechDriver <noreply@techdriver.com.br>' } });
    });

    it('retorna success:false quando o envio falha (nunca finge sucesso)', async () => {
      mockEmailService.enviarTeste.mockResolvedValue({ sent: false, from: 'TechDriver <noreply@techdriver.com.br>', error: 'RESEND_API_KEY não está configurada' });

      const result = await controller.testEmail('admin@techdriver.com.br');

      expect(result.success).toBe(false);
    });
  });

  // Achado real de concorrência (Auditoria Enterprise Platinum): create/
  // testar/remove de integração de IA saíram do padrão GET+PUT no cliente
  // pra endpoints dedicados — mutação atômica no backend.
  describe('createIaIntegration', () => {
    it('repassa tenantId, dto, userId e role ao service', async () => {
      const dto = { nome: 'OpenAI Prod', fornecedor: 'OpenAI', apiKey: 'sk-x', modelo: 'gpt-4o' };
      mockSettingsService.createIaIntegration.mockResolvedValue({ id: 'ia-1', ...dto, status: 'INATIVO' });

      const result = await controller.createIaIntegration('t1', 'u1', 'MASTER_ADMIN', dto as any);

      expect(mockSettingsService.createIaIntegration).toHaveBeenCalledWith('t1', dto, 'u1', 'MASTER_ADMIN');
      expect(result).toEqual({ success: true, message: 'Integração de IA cadastrada', data: { id: 'ia-1', ...dto, status: 'INATIVO' } });
    });

    it('normaliza tenantId ausente (Matriz) para null', async () => {
      mockSettingsService.createIaIntegration.mockResolvedValue({ id: 'ia-1' });
      await controller.createIaIntegration(null as any, 'u1', 'MASTER_ADMIN', {} as any);
      expect(mockSettingsService.createIaIntegration).toHaveBeenCalledWith(null, {}, 'u1', 'MASTER_ADMIN');
    });
  });

  describe('testarIaIntegration', () => {
    it('repassa id, tenantId, userId e role ao service', async () => {
      mockSettingsService.testarIaIntegration.mockResolvedValue({ id: 'ia-1', status: 'ATIVO' });
      const result = await controller.testarIaIntegration('ia-1', 't1', 'u1', 'TENANT_ADMIN');
      expect(mockSettingsService.testarIaIntegration).toHaveBeenCalledWith('t1', 'ia-1', 'u1', 'TENANT_ADMIN');
      expect(result).toEqual({ success: true, data: { id: 'ia-1', status: 'ATIVO' } });
    });
  });

  describe('removeIaIntegration', () => {
    it('repassa id, tenantId, userId e role ao service', async () => {
      mockSettingsService.removeIaIntegration.mockResolvedValue(undefined);
      const result = await controller.removeIaIntegration('ia-1', 't1', 'u1', 'TENANT_ADMIN');
      expect(mockSettingsService.removeIaIntegration).toHaveBeenCalledWith('t1', 'ia-1', 'u1', 'TENANT_ADMIN');
      expect(result).toEqual({ success: true, message: 'Integração de IA removida' });
    });
  });
});
