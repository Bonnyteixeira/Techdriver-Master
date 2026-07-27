import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { SettingsService } from '../settings/settings.service';

const mockSend = jest.fn().mockResolvedValue({ data: { id: 'email-1' }, error: null });
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send: mockSend } })),
}));

// RN: "E-mail Corporativo" (Plataforma & Integrações) — MASTER_ADMIN/SUPER_ADMIN podem
// configurar o remetente pela UI (settings globais) sem precisar de redeploy.
describe('EmailService — remetente configurável via settings (E-mail Corporativo)', () => {
  let service: EmailService;
  const mockSettingsService = { findOwn: jest.fn() };
  const mockConfigService = {
    get: jest.fn((key: string, fallback?: string) => {
      if (key === 'RESEND_API_KEY') return 're_fake_key_for_tests';
      if (key === 'EMAIL_FROM') return fallback;
      return fallback;
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailService,
        { provide: ConfigService, useValue: mockConfigService },
        { provide: SettingsService, useValue: mockSettingsService },
      ],
    }).compile();

    service = module.get<EmailService>(EmailService);
    jest.clearAllMocks();
    mockSend.mockResolvedValue({ data: { id: 'email-1' }, error: null });
  });

  it('usa o EMAIL_FROM configurado nas settings globais quando presente', async () => {
    mockSettingsService.findOwn.mockResolvedValue({ EMAIL_FROM: 'Minha Franquia <contato@minhafranquia.com.br>' });

    await service.resetSenha('user@td.com', 'Fulano', 'http://localhost:3000/reset?token=abc');

    expect(mockSettingsService.findOwn).toHaveBeenCalledWith(null);
    expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ from: 'Minha Franquia <contato@minhafranquia.com.br>' }));
  });

  it('cai no fallback do .env quando não há EMAIL_FROM configurado nas settings', async () => {
    mockSettingsService.findOwn.mockResolvedValue({});

    await service.resetSenha('user@td.com', 'Fulano', 'http://localhost:3000/reset?token=abc');

    expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ from: 'TechDriver <noreply@techdriver.com.br>' }));
  });

  it('não envia nada (nem lê settings) quando RESEND_API_KEY não está configurada', async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailService,
        { provide: ConfigService, useValue: { get: jest.fn((key: string, fallback?: string) => (key === 'RESEND_API_KEY' ? 'disabled' : fallback)) } },
        { provide: SettingsService, useValue: mockSettingsService },
      ],
    }).compile();
    const disabledService = module.get<EmailService>(EmailService);

    await disabledService.resetSenha('user@td.com', 'Fulano', 'http://localhost:3000/reset?token=abc');

    expect(mockSettingsService.findOwn).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });
});
