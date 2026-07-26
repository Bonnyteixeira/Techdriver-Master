import { Test, TestingModule } from '@nestjs/testing';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  testGoogleMaps: jest.fn(),
  testGoogleMapsApis: jest.fn(),
  testGateway: jest.fn(),
  testAI: jest.fn(),
  testWhatsApp: jest.fn(),
  createWhatsAppQr: jest.fn(),
  getWhatsAppStatus: jest.fn(),
};

describe('IntegrationsController', () => {
  let controller: IntegrationsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [IntegrationsController],
      providers: [{ provide: IntegrationsService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<IntegrationsController>(IntegrationsController);
    jest.clearAllMocks();
  });

  it('testGoogleMaps valida a chave via Geocoding real', async () => {
    mockSvc.testGoogleMaps.mockResolvedValue({ valid: true });
    const result = await controller.testGoogleMaps('chave-123');
    expect(mockSvc.testGoogleMaps).toHaveBeenCalledWith('chave-123');
    expect(result).toEqual({ success: true, data: { valid: true } });
  });

  it('testGoogleMapsApis valida contra cada API usada pelo painel', async () => {
    mockSvc.testGoogleMapsApis.mockResolvedValue({ geocoding: true, places: true, directions: false });
    const result = await controller.testGoogleMapsApis('chave-123');
    expect(mockSvc.testGoogleMapsApis).toHaveBeenCalledWith('chave-123');
    expect(result).toEqual({ success: true, data: { geocoding: true, places: true, directions: false } });
  });

  describe('testGateway', () => {
    it('usa "Sandbox" como ambiente padrão quando não informado', async () => {
      mockSvc.testGateway.mockResolvedValue({ connected: true });
      await controller.testGateway({ provider: 'asaas', apiKey: 'k1' });
      expect(mockSvc.testGateway).toHaveBeenCalledWith('asaas', 'k1', 'Sandbox');
    });

    it('repassa o ambiente informado', async () => {
      mockSvc.testGateway.mockResolvedValue({ connected: true });
      await controller.testGateway({ provider: 'stripe', apiKey: 'k1', ambiente: 'Produção' });
      expect(mockSvc.testGateway).toHaveBeenCalledWith('stripe', 'k1', 'Produção');
    });
  });

  it('testAI valida credenciais de provedor de IA', async () => {
    mockSvc.testAI.mockResolvedValue({ connected: true });
    const result = await controller.testAI({ provider: 'openai', apiKey: 'k1' });
    expect(mockSvc.testAI).toHaveBeenCalledWith('openai', 'k1');
    expect(result).toEqual({ success: true, data: { connected: true } });
  });

  describe('testWhatsApp', () => {
    it('usa string vazia como urlBase padrão quando não informado', async () => {
      mockSvc.testWhatsApp.mockResolvedValue({ connected: true });
      await controller.testWhatsApp({ provider: 'evolution', apiKey: 'k1' });
      expect(mockSvc.testWhatsApp).toHaveBeenCalledWith('evolution', '', 'k1');
    });

    it('repassa a urlBase informada', async () => {
      mockSvc.testWhatsApp.mockResolvedValue({ connected: true });
      await controller.testWhatsApp({ provider: 'z-api', urlBase: 'https://api.z-api.io', apiKey: 'k1' });
      expect(mockSvc.testWhatsApp).toHaveBeenCalledWith('z-api', 'https://api.z-api.io', 'k1');
    });
  });

  it('whatsappQr gera o QR usando instanceName padrão vazio', async () => {
    mockSvc.createWhatsAppQr.mockResolvedValue({ qr: 'data:image/png;base64,...' });
    const result = await controller.whatsappQr({ provider: 'evolution', urlBase: 'https://x', apiKey: 'k1' });
    expect(mockSvc.createWhatsAppQr).toHaveBeenCalledWith('evolution', 'https://x', 'k1', '');
    expect(result).toEqual({ success: true, data: { qr: 'data:image/png;base64,...' } });
  });

  it('whatsappQrStatus consulta o status da sessão', async () => {
    mockSvc.getWhatsAppStatus.mockResolvedValue({ connected: true });
    const result = await controller.whatsappQrStatus('evolution', 'https://x', 'k1', 'instancia1');
    expect(mockSvc.getWhatsAppStatus).toHaveBeenCalledWith('evolution', 'https://x', 'k1', 'instancia1');
    expect(result).toEqual({ success: true, data: { connected: true } });
  });
});
