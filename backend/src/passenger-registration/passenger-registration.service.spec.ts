import { StorageService } from '../storage/storage.service';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { PassengerRegistrationService } from './passenger-registration.service';
import { User } from '../users/entities/user.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { PassengerEmergencyContact } from '../security/entities/passenger-emergency-contact.entity';
import { PassengerPixKey, PixKeyType } from '../security/entities/passenger-pix-key.entity';
import { Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { AuthService } from '../auth/auth.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { LgpdService } from '../lgpd/lgpd.service';
import { LegalTermsService } from '../legal-terms/legal-terms.service';
import { PhoneVerificationService } from '../phone-verification/phone-verification.service';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
const mockReadiness = { assertPronto: jest.fn() };
import { ReferralsService } from '../referrals/referrals.service';
import { UsersService } from '../users/users.service';
import { RegisterPassengerDto } from './dto/register-passenger.dto';

// Cobre os gaps encontrados ao auditar este service antes de ligar o wizard
// mobile: (1) userId nunca era gravado no Passageiro (bloqueava qualquer
// self-service futuro), (2) referralCode nunca era gerado pro novo
// passageiro, (3) dto.referralCode nunca era consumido (referredBy sempre
// ficava vazio), (4) paymentPreferences/pix key (Etapa 05) não existiam.

const mockDataSource = { getRepository: jest.fn(), transaction: jest.fn() };
const mockAuthService = { issueTokensForUser: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockLgpdService = { recordConsent: jest.fn() };
const VIGENTES_PASSAGEIRO = ['TERMOS_USO', 'POLITICA_PRIVACIDADE', 'LGPD', 'REGRAS_USO'].map((documentType) => ({ documentType, versao: '1.0' }));
const mockPhone = { consumir: jest.fn() };
const mockLegalTerms = { validarAceites: jest.fn(), registrarAceites: jest.fn() };
const mockReferralsService = { registrarIndicacaoPassageiro: jest.fn() };
const mockUsersService = { findOne: jest.fn() };

// Selfie passa pelo StorageService (provider local devolve a própria data URL).
const mockStorage = {
  upload: jest.fn(async (i: any) => ({ url: i.dataUrl, key: null, provider: 'local' })),
  delete: jest.fn(async () => undefined),
};

describe('PassengerRegistrationService', () => {
  let service: PassengerRegistrationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PassengerRegistrationService,
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: AuthService, useValue: mockAuthService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: LgpdService, useValue: mockLgpdService },
        { provide: LegalTermsService, useValue: mockLegalTerms },
        { provide: PhoneVerificationService, useValue: mockPhone },
        { provide: TenantReadinessService, useValue: mockReadiness },
        { provide: ReferralsService, useValue: mockReferralsService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    service = module.get(PassengerRegistrationService);
    jest.clearAllMocks();
    mockAuthService.issueTokensForUser.mockResolvedValue({ access_token: 'at', refresh_token: 'rt' });
    mockUsersService.findOne.mockResolvedValue({ id: 'user-1', email: 'maria@test.com' });
    mockLegalTerms.validarAceites.mockResolvedValue(VIGENTES_PASSAGEIRO);
    mockLegalTerms.registrarAceites.mockResolvedValue(undefined);
    mockPhone.consumir.mockResolvedValue('+5511999999999');
  });

  const baseDto = (overrides: Partial<RegisterPassengerDto> = {}): RegisterPassengerDto => ({
    tenantId: 'tenant-A',
    name: 'Maria',
    lastName: 'Silva',
    email: 'maria@test.com',
    phone: '11999999999',
    cpf: '52998224725', // CPF válido (checksum)
    birthDate: '1990-01-01',
    password: 'SenhaForte@123',
    biometricOptIn: false,
    paymentPreferences: { aceitaDinheiro: true },
    consents: { termosUso: true, politicaPrivacidade: true, lgpd: true, regrasUso: true, marketing: false },
    termos: VIGENTES_PASSAGEIRO,
    ...overrides,
  } as RegisterPassengerDto);

  function buildManagerMock() {
    const savedUser = { id: 'user-1', email: 'maria@test.com' };
    const passageiroSaveMock = jest.fn().mockResolvedValue({ id: 'passageiro-1', name: 'Maria Silva' });
    const pixKeySaveMock = jest.fn().mockResolvedValue({ id: 'pix-1' });

    const repos = {
      user: { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue(savedUser) },
      passageiro: {
        findOne: jest.fn().mockResolvedValue(null), // sem duplicata de e-mail/CPF, sem indicador encontrado por padrão
        create: jest.fn((v: any) => v),
        save: passageiroSaveMock,
      },
      emergencyContact: { create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue({}) },
      pixKey: { create: jest.fn((v: any) => v), save: pixKeySaveMock },
      tenant: { findOne: jest.fn().mockResolvedValue({ id: 'tenant-A', city: 'Catanduva', state: 'SP', status: TenantStatus.ATIVO }) },
    };

    const manager = {
      getRepository: (entity: any) => {
        switch (entity) {
          case User: return repos.user;
          case Passageiro: return repos.passageiro;
          case PassengerEmergencyContact: return repos.emergencyContact;
          case PassengerPixKey: return repos.pixKey;
          case Tenant: return repos.tenant;
          default: throw new Error('entidade inesperada no mock de transação');
        }
      },
    };
    return { manager, repos, passageiroSaveMock, pixKeySaveMock };
  }

  it('gera um referralCode pro novo passageiro (gap real: antes ficava sempre null)', async () => {
    const { manager, repos } = buildManagerMock();
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await service.register(baseDto());

    expect(repos.passageiro.create).toHaveBeenCalledWith(expect.objectContaining({
      referralCode: expect.stringMatching(/^[A-Z0-9]{6}$/),
    }));
  });

  // Teste ponta a ponta (2026-11-18): selfie era base64 cru gravado à mão no
  // banco, sem validar a imagem — agora passa pelo StorageService.
  describe('selfie', () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    it('sobe pelo StorageService e grava a url devolvida', async () => {
      const { manager, repos } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      mockStorage.upload.mockResolvedValueOnce({ url: 'https://cdn.exemplo/selfie.png', key: 'k1', provider: 's3' });

      await service.register(baseDto({ selfieBase64: PNG }));

      expect(mockStorage.upload).toHaveBeenCalledWith(expect.objectContaining({ mimeType: 'image/png', folder: expect.stringMatching(/^passageiros\//) }));
      expect(repos.passageiro.create).toHaveBeenCalledWith(expect.objectContaining({ profilePhotoUrl: 'https://cdn.exemplo/selfie.png' }));
    });

    it('arquivo que não é imagem é recusado antes de qualquer gravação', async () => {
      await expect(service.register(baseDto({ selfieBase64: 'data:image/png;base64,' + Buffer.from('nao sou imagem').toString('base64') })))
        .rejects.toThrow();
      expect(mockStorage.upload).not.toHaveBeenCalled();
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('cadastro recusado na transação apaga a selfie já enviada (sem arquivo órfão)', async () => {
      const { manager, repos } = buildManagerMock();
      repos.tenant.findOne.mockResolvedValue(null);
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      mockStorage.upload.mockResolvedValueOnce({ url: 'https://cdn.exemplo/s.png', key: 'k2', provider: 's3' });

      await expect(service.register(baseDto({ selfieBase64: PNG }))).rejects.toThrow();
      expect(mockStorage.delete).toHaveBeenCalledWith('s3', 'k2');
    });
  });

  it('grava userId do Passageiro apontando pro User recém-criado (gap real: Passageiro não tinha vínculo com a conta de login)', async () => {
    const { manager, repos } = buildManagerMock();
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await service.register(baseDto());

    expect(repos.passageiro.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-1' }));
  });

  it('consome dto.referralCode: acha o indicador no mesmo tenant e grava referredBy (gap real: campo nunca era usado)', async () => {
    const { manager, repos } = buildManagerMock();
    repos.passageiro.findOne.mockImplementation(({ where }: any) =>
      Promise.resolve(where.referralCode === 'ABC123' ? { id: 'indicador-1', referralCode: 'ABC123' } : null));
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await service.register(baseDto({ referralCode: 'abc123' }));

    expect(repos.passageiro.create).toHaveBeenCalledWith(expect.objectContaining({ referredBy: 'ABC123' }));
  });

  it('código de indicação inexistente não bloqueia o cadastro — só não grava referredBy', async () => {
    const { manager, repos } = buildManagerMock();
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await service.register(baseDto({ referralCode: 'NAOEXISTE' }));

    expect(repos.passageiro.create).toHaveBeenCalledWith(expect.objectContaining({ referredBy: undefined }));
  });

  it('persiste aceitaDinheiro vindo da Etapa 05 (paymentPreferences)', async () => {
    const { manager, repos } = buildManagerMock();
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await service.register(baseDto({ paymentPreferences: { aceitaDinheiro: false } as any }));

    expect(repos.passageiro.create).toHaveBeenCalledWith(expect.objectContaining({ aceitaDinheiro: false }));
  });

  it('cria a chave Pix de reembolso quando informada na Etapa 05', async () => {
    const { manager, repos } = buildManagerMock();
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await service.register(baseDto({
      paymentPreferences: { aceitaDinheiro: true, pixKeyType: PixKeyType.EMAIL, pixKeyValue: 'maria@test.com' } as any,
    }));

    expect(repos.pixKey.save).toHaveBeenCalledWith(expect.objectContaining({
      passengerId: 'passageiro-1', keyType: PixKeyType.EMAIL, keyValue: 'maria@test.com', isPrincipal: true,
    }));
  });

  it('sem chave Pix informada, nenhum PassengerPixKey é criado', async () => {
    const { manager, repos } = buildManagerMock();
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await service.register(baseDto());

    expect(repos.pixKey.save).not.toHaveBeenCalled();
  });

  // Achado de auditoria (paridade com M-15 de DriverRegistrationService):
  // sem o filtro `status: ATIVO`, um tenantId de payload manipulado apontava
  // pra uma operação PENDENTE/SUSPENSA/BLOQUEADA/ENCERRADA e o autocadastro
  // completava assim mesmo — nunca deveria, essas operações nunca aparecem
  // na tela pública de Localização (GET /public/franchise-locations só lista
  // ATIVO).
  it('rejeita autocadastro quando o tenant existe mas não está ATIVO (SUSPENSO/BLOQUEADO/PENDENTE/ENCERRADO)', async () => {
    const { manager, repos } = buildManagerMock();
    repos.tenant.findOne.mockResolvedValue(null); // TypeORM: where com status que não bate não acha a linha
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await expect(service.register(baseDto())).rejects.toThrow('Operação inválida ou indisponível para autocadastro');
    expect(repos.passageiro.save).not.toHaveBeenCalled();
  });

  // RN-036 — cadastro só em operação pronta para passageiros.
  it('RN-036: tenant não pronto → 409 e nenhuma transação', async () => {
    mockDataSource.transaction.mockClear();
    mockReadiness.assertPronto.mockRejectedValueOnce(new Error('TENANT_NOT_PRODUCTION_READY'));
    await expect(service.register(baseDto())).rejects.toThrow('TENANT_NOT_PRODUCTION_READY');
    expect(mockReadiness.assertPronto).toHaveBeenCalledWith('tenant-A', 'PASSAGEIRO');
    expect(mockDataSource.transaction).not.toHaveBeenCalled();
  });

  // RN-038 / COMP-F0-02 — passageiro nascia ATIVO sem verificar o telefone.
  describe('RN-038 — telefone verificado por OTP no cadastro do passageiro', () => {
    it('consome a verificação do telefone na transação e marca phoneVerifiedAt', async () => {
      const { manager, repos } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await service.register(baseDto({ phoneVerificationToken: 'tok' } as any));
      expect(mockPhone.consumir).toHaveBeenCalledWith(manager, 'tok', { tenantId: 'tenant-A', phone: '11999999999', purpose: 'CADASTRO_PASSAGEIRO' });
      expect(repos.user.create).toHaveBeenCalledWith(expect.objectContaining({ phoneVerifiedAt: expect.any(Date) }));
    });

    it('sem telefone verificado o usuário não é criado', async () => {
      const { manager, repos } = buildManagerMock();
      mockPhone.consumir.mockRejectedValue(new Error('PHONE_NOT_VERIFIED'));
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await expect(service.register(baseDto())).rejects.toThrow('PHONE_NOT_VERIFIED');
      expect(repos.user.save).not.toHaveBeenCalled();
    });
  });

  // RN-040 / F0-10 — versão dos termos vem do backend (antes '1.0' fixo,
  // gravado fora da transação com void).
  describe('RN-040 — termos versionados no cadastro do passageiro', () => {
    it('valida as versões vigentes e grava os aceites na mesma transação', async () => {
      const { manager } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await service.register(baseDto(), '10.0.0.2');
      expect(mockLegalTerms.validarAceites).toHaveBeenCalledWith('PASSAGEIRO', VIGENTES_PASSAGEIRO, manager);
      expect(mockLegalTerms.registrarAceites).toHaveBeenCalledWith(manager, expect.objectContaining({
        userId: 'user-1', tenantId: 'tenant-A', ip: '10.0.0.2', termos: VIGENTES_PASSAGEIRO,
      }));
      expect(mockLgpdService.recordConsent).not.toHaveBeenCalled();
    });

    it('marketing marcado entra como opt-in avulso', async () => {
      const { manager } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await service.register(baseDto({ consents: { termosUso: true, politicaPrivacidade: true, lgpd: true, regrasUso: true, marketing: true } as any }));
      const termos = mockLegalTerms.registrarAceites.mock.calls[0][1].termos;
      expect(termos).toEqual(expect.arrayContaining([{ documentType: 'MARKETING', versao: 'opt-in' }]));
    });

    it('versão defasada (409 do LegalTermsService) aborta antes de criar o usuário', async () => {
      const { manager, repos } = buildManagerMock();
      mockLegalTerms.validarAceites.mockRejectedValue(Object.assign(new Error('TERMS_VERSION_OUTDATED'), { status: 409 }));
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await expect(service.register(baseDto())).rejects.toThrow('TERMS_VERSION_OUTDATED');
      expect(repos.user.save).not.toHaveBeenCalled();
    });
  });

  it('consulta o tenant filtrando por status ATIVO (nunca aceita qualquer status)', async () => {
    const { manager, repos } = buildManagerMock();
    mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

    await service.register(baseDto());

    expect(repos.tenant.findOne).toHaveBeenCalledWith({ where: { id: 'tenant-A', status: TenantStatus.ATIVO } });
  });
});
