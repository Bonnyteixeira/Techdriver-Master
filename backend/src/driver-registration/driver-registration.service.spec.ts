import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { BadRequestException } from '@nestjs/common';
import { DriverRegistrationService } from './driver-registration.service';
import { User } from '../users/entities/user.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { CnhCategoria, Motorista } from '../motoristas/entities/motorista.entity';
import { DriverDocument } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { ServiceCategory, VehicleType } from '../service-categories/entities/service-category.entity';
import { DriverBillingPlan } from '../billing-plans/entities/driver-billing-plan.entity';
import { Contract } from '../contracts/entities/contract.entity';
import { Tenant, TenantStatus, TenantType } from '../tenants/entities/tenant.entity';
import { CustomService, CustomServiceDisponibilidade, CustomServiceStatus } from '../custom-services/entities/custom-service.entity';
import { DriverServiceOption } from '../motoristas/entities/driver-service-option.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { DriverBankAccount } from '../motoristas/entities/driver-bank-account.entity';
import { AuthService } from '../auth/auth.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { ReferralsService } from '../referrals/referrals.service';
import { UsersService } from '../users/users.service';
import { ConsentRecord } from '../lgpd/entities/consent-record.entity';
import { LegalTermsService } from '../legal-terms/legal-terms.service';
import { PhoneVerificationService } from '../phone-verification/phone-verification.service';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { StorageService } from '../storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
const mockNotifications = { avisarCadastroMotoristaParaAnalise: jest.fn().mockResolvedValue(2) };
import { VeiculoFoto } from '../veiculos/entities/veiculo-foto.entity';
const mockStorage = { upload: jest.fn(async (i: any) => ({ url: `stored://${i.folder}/${i.fileName}`, key: `k-${i.fileName}`, provider: 's3' })), delete: jest.fn().mockResolvedValue(undefined) };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
const mockReadiness = { assertPronto: jest.fn() };
import { RegisterDriverDto, Sexo, TipoChavePix, TipoContaBancaria } from './dto/register-driver.dto';

// Etapa 05 do wizard (Serviços Personalizados) — cobre: (1) listagem filtrada
// por tenant e disponibilidade (nunca hardcoded, sempre do catálogo real
// CustomService/custom_services já usado pelo Painel Master), (2) persistência
// do vínculo motorista x serviço no autocadastro, (3) rejeição de ids
// inválidos/de outro tenant (payload manipulado).

const petFriendlyTenantA: Partial<CustomService> = {
  id: 'svc-pet', tenantId: 'tenant-A', nome: 'Pet Friendly', descricao: 'Transporte de animais domésticos',
  icone: 'PawPrint', status: CustomServiceStatus.ATIVO, disponibilidade: CustomServiceDisponibilidade.MOTORISTA,
  config: { precificacao: { tipo: 'FIXO', valor: 5 } },
};

const bagagemExtraTenantB: Partial<CustomService> = {
  id: 'svc-bagagem', tenantId: 'tenant-B', nome: 'Bagagem Extra', descricao: null,
  icone: 'Luggage', status: CustomServiceStatus.ATIVO, disponibilidade: CustomServiceDisponibilidade.AMBOS,
  config: { precificacao: { tipo: 'FIXO', valor: 6 } },
};

const mockCustomServiceRepo = { find: jest.fn() };
const mockDataSource = { getRepository: jest.fn(), transaction: jest.fn() };
const mockAuthService = { issueTokensForUser: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockReferralsService = { registrarIndicacao: jest.fn() };
const mockUsersService = { findOne: jest.fn() };
const mockPhone = { consumir: jest.fn().mockResolvedValue('+5511999999999') };
const mockLegalTerms = {
  validarAceites: jest.fn().mockResolvedValue([{ documentType: 'LGPD', versao: '1.0' }]),
  registrarAceites: jest.fn().mockResolvedValue(undefined),
};

describe('DriverRegistrationService — Serviços Personalizados (Etapa 05)', () => {
  let service: DriverRegistrationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DriverRegistrationService,
        { provide: getDataSourceToken(), useValue: mockDataSource },
        { provide: AuthService, useValue: mockAuthService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: ReferralsService, useValue: mockReferralsService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: LegalTermsService, useValue: mockLegalTerms },
        { provide: PhoneVerificationService, useValue: mockPhone },
        { provide: TenantReadinessService, useValue: mockReadiness },
        { provide: StorageService, useValue: mockStorage },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get(DriverRegistrationService);
    jest.clearAllMocks();
    mockPhone.consumir.mockResolvedValue('+5511999999999');
    mockLegalTerms.validarAceites.mockResolvedValue([{ documentType: 'LGPD', versao: '1.0' }]);
    mockLegalTerms.registrarAceites.mockResolvedValue(undefined);
    mockDataSource.getRepository.mockImplementation((entity: any) => (entity === CustomService ? mockCustomServiceRepo : undefined));
  });

  describe('listServiceOptions', () => {
    it('busca só serviços ATIVOS disponíveis para MOTORISTA/AMBOS do tenant informado — nunca hardcoded', async () => {
      mockCustomServiceRepo.find.mockResolvedValue([petFriendlyTenantA]);

      const result = await service.listServiceOptions('tenant-A');

      expect(mockCustomServiceRepo.find).toHaveBeenCalledWith(expect.objectContaining({
        where: [
          expect.objectContaining({ tenantId: 'tenant-A', status: CustomServiceStatus.ATIVO, disponibilidade: CustomServiceDisponibilidade.MOTORISTA }),
          expect.objectContaining({ tenantId: 'tenant-A', status: CustomServiceStatus.ATIVO, disponibilidade: CustomServiceDisponibilidade.AMBOS }),
        ],
      }));
      expect(result).toEqual([{
        id: 'svc-pet', name: 'Pet Friendly', description: 'Transporte de animais domésticos',
        icon: 'PawPrint', additionalValue: 5, pricingType: 'FIXO',
      }]);
    });

    it('isolamento multi-tenant: franquia A nunca vê serviço cadastrado pela franquia B', async () => {
      mockCustomServiceRepo.find.mockImplementation(({ where }: any) => {
        const tenantId = where[0].tenantId;
        return Promise.resolve([petFriendlyTenantA, bagagemExtraTenantB].filter((s) => s.tenantId === tenantId));
      });

      const resultA = await service.listServiceOptions('tenant-A');
      const resultB = await service.listServiceOptions('tenant-B');

      expect(resultA.map((s) => s.name)).toEqual(['Pet Friendly']);
      expect(resultB.map((s) => s.name)).toEqual(['Bagagem Extra']);
    });

    it('tenant sem nenhum serviço cadastrado retorna lista vazia (sem fallback fictício)', async () => {
      mockCustomServiceRepo.find.mockResolvedValue([]);
      const result = await service.listServiceOptions('tenant-sem-servicos');
      expect(result).toEqual([]);
    });
  });

  describe('register — persistência dos serviços selecionados', () => {
    const baseDto = (overrides: Partial<RegisterDriverDto> = {}): RegisterDriverDto => ({
      tenantId: 'tenant-A',
      name: 'Motorista Teste',
      email: 'motorista@test.com',
      phone: '11999999999',
      cpf: '52998224725', // CPF válido (checksum)
      birthDate: '1990-01-01',
      sexo: Sexo.MASCULINO,
      cnhNumero: '12345678901',
      cnhCategoria: CnhCategoria.B,
      cnhValidade: '2099-12-31',
      vehicle: { marca: 'Fiat', modelo: 'Uno', ano: 2020, cor: 'Branco', placa: 'ABC1D23', serviceCategoryId: 'cat-1' },
      documents: [],
      banking: { bank: 'Banco X', agency: '0001', account: '12345', accountType: TipoContaBancaria.CORRENTE, pixKeyType: TipoChavePix.CPF, pixKeyValue: '52998224725' },
      password: 'SenhaForte@123',
      contractId: 'contract-1',
      contractAccepted: true,
      lgpdAccepted: true,
      termos: [{ documentType: 'LGPD', versao: '1.0' }],
      billingPlanId: 'plan-1',
      ...overrides,
    } as RegisterDriverDto);

    function buildManagerMock() {
      const savedMotorista = { id: 'motorista-1', name: 'Motorista Teste' };
      const savedUser = { id: 'user-1', email: 'motorista@test.com' };
      const driverServiceOptionRepo = { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'dso-1', ...v })) };

      const repos = {
        user: { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue(savedUser) },
        veiculo: { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue({ id: 'veiculo-1' }) },
        motorista: { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue(savedMotorista) },
        documento: { create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue({}) },
        tipoDocumento: { find: jest.fn().mockResolvedValue([]) },
        categoria: { findOne: jest.fn().mockResolvedValue({ id: 'cat-1', vehicleType: VehicleType.CARRO }) },
        plano: { findOne: jest.fn().mockResolvedValue({ id: 'plan-1' }) },
        contrato: { findOne: jest.fn().mockResolvedValue({ id: 'contract-1', version: 3 }) },
        consent: { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve(v)) },
        foto: { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve(v)) },
        tenant: { findOne: jest.fn().mockResolvedValue({ id: 'tenant-A', city: 'Catanduva', state: 'SP', status: TenantStatus.ATIVO, tenantType: TenantType.FRANQUIA }) },
        customService: { find: jest.fn().mockResolvedValue([petFriendlyTenantA]) },
        driverServiceOption: driverServiceOptionRepo,
        pixKey: { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'pix-1', ...v })) },
        bankAccount: { create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve({ id: 'bank-1', ...v })) },
      };

      const manager = {
        getRepository: (entity: any) => {
          switch (entity) {
            case User: return repos.user;
            case Veiculo: return repos.veiculo;
            case Motorista: return repos.motorista;
            case DriverDocument: return repos.documento;
            case DriverDocumentType: return repos.tipoDocumento;
            case ServiceCategory: return repos.categoria;
            case DriverBillingPlan: return repos.plano;
            case Contract: return repos.contrato;
            case Tenant: return repos.tenant;
            case CustomService: return repos.customService;
            case DriverServiceOption: return repos.driverServiceOption;
            case DriverPixKey: return repos.pixKey;
            case DriverBankAccount: return repos.bankAccount;
            case ConsentRecord: return repos.consent;
            case VeiculoFoto: return repos.foto;
            default: throw new Error('entidade inesperada no mock de transação');
          }
        },
      };
      return { manager, repos, savedMotorista, savedUser, driverServiceOptionRepo };
    }

    beforeEach(() => {
      mockAuthService.issueTokensForUser.mockResolvedValue({ access_token: 'at', refresh_token: 'rt' });
    });

    // Pagamentos/carteiras: conta de recebimento obrigatória e utilizável pelo
    // gateway — o cadastro cria a chave Pix PRINCIPAL validada (o saque
    // automático usa esta tabela) e recusa chave inválida antes de criar nada.
    it('cria a chave Pix principal normalizada e a conta bancária do titular (o próprio motorista)', async () => {
      const { manager, repos } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await service.register(baseDto({ selectedServiceOptionIds: [] } as any));
      expect(repos.pixKey.save).toHaveBeenCalledWith(expect.objectContaining({ driverId: 'motorista-1', keyType: 'CPF', keyValue: '52998224725', isPrincipal: true }));
      expect(repos.bankAccount.save).toHaveBeenCalledWith(expect.objectContaining({ driverId: 'motorista-1', bankName: 'Banco X', holderCpf: expect.any(String), isPrincipal: true }));
    });

    it('chave Pix inválida no cadastro → 400 antes de abrir a transação', async () => {
      mockDataSource.transaction.mockClear();
      const dto = baseDto({ banking: { bank: 'Banco X', agency: '0001', account: '12345', accountType: TipoContaBancaria.CORRENTE, pixKeyType: TipoChavePix.CPF, pixKeyValue: '11111111111' } } as any);
      await expect(service.register(dto)).rejects.toThrow(/CPF inválida/);
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('persiste o sexo coletado na Etapa 02 (achado real: era validado mas nunca gravado no Motorista)', async () => {
      const { manager, repos } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

      await service.register(baseDto({ sexo: Sexo.FEMININO }));

      expect(repos.motorista.create).toHaveBeenCalledWith(expect.objectContaining({ sexo: Sexo.FEMININO }));
    });

    it('avisa a equipe que aprova (sino do painel) depois do cadastro concluído', async () => {
      const { manager } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      mockNotifications.avisarCadastroMotoristaParaAnalise.mockClear();

      await service.register(baseDto());

      expect(mockNotifications.avisarCadastroMotoristaParaAnalise).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'motorista-1', tenantId: 'tenant-A' }), 'AUTOCADASTRO',
      );
    });

    it('cadastro que falha não gera aviso', async () => {
      mockDataSource.transaction.mockRejectedValueOnce(new Error('falhou'));
      mockNotifications.avisarCadastroMotoristaParaAnalise.mockClear();
      await expect(service.register(baseDto())).rejects.toThrow('falhou');
      expect(mockNotifications.avisarCadastroMotoristaParaAnalise).not.toHaveBeenCalled();
    });

    it('cria um vínculo driver_service_options por serviço selecionado, escopado ao tenant do motorista', async () => {
      const { manager, driverServiceOptionRepo } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

      await service.register(baseDto({ selectedServiceOptions: ['svc-pet'] }));

      expect(driverServiceOptionRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-A', driverId: 'motorista-1', serviceOptionId: 'svc-pet', active: true,
      }));
    });

    it('nenhum serviço selecionado é um cadastro válido — não cria vínculo nenhum', async () => {
      const { manager, driverServiceOptionRepo } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

      const result = await service.register(baseDto({ selectedServiceOptions: [] }));

      expect(driverServiceOptionRepo.save).not.toHaveBeenCalled();
      expect(result.motorista).toBeDefined();
    });

    it('rejeita id de serviço que não pertence ao tenant do motorista (payload manipulado)', async () => {
      const { manager, repos, driverServiceOptionRepo } = buildManagerMock();
      repos.customService.find.mockResolvedValue([]); // busca escopada ao tenant não encontra o serviço de outro tenant
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

      await expect(service.register(baseDto({ selectedServiceOptions: ['svc-bagagem'] }))).rejects.toThrow(BadRequestException);
      expect(driverServiceOptionRepo.save).not.toHaveBeenCalled();
    });

    // O motorista pode escolher QUALQUER modalidade configurada pela franquia,
    // não só o "Plano Principal" (active) — a busca do plano não filtra por active.
    it('aceita uma modalidade não-principal (busca do plano só por id+tenant, sem active)', async () => {
      const { manager, repos } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

      await service.register(baseDto({ billingPlanId: 'plan-diaria' }));

      expect(repos.plano.findOne).toHaveBeenCalledWith({ where: { id: 'plan-diaria', tenantId: 'tenant-A' } });
      expect(repos.motorista.create).toHaveBeenCalledWith(expect.objectContaining({ billingPlanId: 'plan-1' }));
    });

  it('RN-036: tenant não pronto para motoristas → 409 e nenhuma transação', async () => {
    mockDataSource.transaction.mockClear();
    mockReadiness.assertPronto.mockRejectedValueOnce(new Error('TENANT_NOT_PRODUCTION_READY'));
    await expect(service.register(baseDto())).rejects.toThrow('TENANT_NOT_PRODUCTION_READY');
    expect(mockReadiness.assertPronto).toHaveBeenCalledWith('tenant-A', 'MOTORISTA');
    expect(mockDataSource.transaction).not.toHaveBeenCalled();
  });

  // F0-04 — origem do cadastro + imagens pelo StorageService + fotos do veículo.
  describe('F0-04 — origem e imagens do autocadastro', () => {
    it('grava origem AUTOCADASTRO', async () => {
      const { manager, repos } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await service.register(baseDto());
      expect(repos.motorista.create).toHaveBeenCalledWith(expect.objectContaining({ origem: 'AUTOCADASTRO' }));
    });

    it('selfie e fotos do veículo passam pelo StorageService; FRONTAL vira a foto principal, as demais vão para veiculo_fotos', async () => {
      const { manager, repos } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await service.register(baseDto({ selfieBase64: PNG, vehiclePhotos: [{ tipo: 'FRONTAL', dataUrl: PNG }, { tipo: 'TRASEIRA', dataUrl: PNG }] } as any));
      expect(mockStorage.upload).toHaveBeenCalledTimes(3);
      expect(repos.motorista.create).toHaveBeenCalledWith(expect.objectContaining({ profilePhotoUrl: expect.stringMatching(/^stored:\/\/.*selfie\.png$/) }));
      expect(repos.veiculo.create).toHaveBeenCalledWith(expect.objectContaining({ fotoUrl: expect.stringMatching(/frontal\.png$/) }));
      expect(repos.foto.save).toHaveBeenCalledTimes(1);
      expect(repos.foto.save).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'TRASEIRA', provider: 's3', storageKey: 'k-traseira.png' }));
    });

    it('posição de foto inválida → 400 antes de subir qualquer arquivo', async () => {
      mockDataSource.transaction.mockClear();
      await expect(service.register(baseDto({ vehiclePhotos: [{ tipo: 'TETO', dataUrl: PNG }] } as any))).rejects.toThrow(/Posição de foto/);
      expect(mockStorage.upload).not.toHaveBeenCalled();
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('arquivo que não é imagem é recusado pelos bytes', async () => {
      await expect(service.register(baseDto({ selfieBase64: 'data:image/png;base64,JVBERi0xLjQ=' } as any))).rejects.toThrow(/Formato não aceito/);
    });

    it('cadastro que falha na transação apaga os arquivos já enviados', async () => {
      const { manager, repos } = buildManagerMock();
      repos.user.save.mockRejectedValue(new Error('falha no banco'));
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await expect(service.register(baseDto({ selfieBase64: PNG } as any))).rejects.toThrow('falha no banco');
      expect(mockStorage.delete).toHaveBeenCalledWith('s3', 'k-selfie.png');
    });
  });

  // RN-075 / D8 — passageiro vira motorista com a mesma conta.
  describe('RN-075 — registerExistingAccount', () => {
    const conta = { id: 'pass-user', email: 'p@x.com', role: 'PASSENGER', tenantId: 'tenant-A', phone: '11999999999', phoneVerifiedAt: new Date() };

    it('não cria usuário novo: usa a conta, adiciona DRIVER a perfis_app e cria o motorista dela', async () => {
      const { manager, repos } = buildManagerMock();
      (manager as any).query = jest.fn();
      (mockDataSource.getRepository as jest.Mock).mockReturnValue({ findOne: jest.fn().mockResolvedValue(conta) });
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      const { email: _e, password: _p, tenantId: _t, phoneVerificationToken: _v, ...resto } = baseDto() as any;
      const r = await service.registerExistingAccount('pass-user', resto);
      expect(repos.user.save).not.toHaveBeenCalled();
      expect((manager as any).query).toHaveBeenCalledWith(expect.stringContaining('perfis_app'), ['pass-user']);
      expect(repos.motorista.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'pass-user', tenantId: 'tenant-A', email: 'p@x.com' }));
      // mesmo telefone já verificado na conta: sem novo OTP
      expect(mockPhone.consumir).not.toHaveBeenCalled();
      expect(mockAuthService.issueTokensForUser).not.toHaveBeenCalled();
      expect(r.motorista).toBeDefined();
    });

    it('telefone diferente do verificado exige o OTP do novo número', async () => {
      const { manager } = buildManagerMock();
      (manager as any).query = jest.fn();
      (mockDataSource.getRepository as jest.Mock).mockReturnValue({ findOne: jest.fn().mockResolvedValue(conta) });
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      const { email: _e, password: _p, tenantId: _t, ...resto } = baseDto({ phone: '11988887777', phoneVerificationToken: 'tok' } as any) as any;
      await service.registerExistingAccount('pass-user', resto);
      expect(mockPhone.consumir).toHaveBeenCalledWith(manager, 'tok', expect.objectContaining({ phone: '11988887777' }));
    });

    it('só conta de passageiro pode usar este caminho', async () => {
      (mockDataSource.getRepository as jest.Mock).mockReturnValue({ findOne: jest.fn().mockResolvedValue({ ...conta, role: 'TENANT_ADMIN' }) });
      await expect(service.registerExistingAccount('x', {} as any)).rejects.toThrow(/passageiro/);
    });
  });

  describe('RN-038 — telefone verificado por OTP no autocadastro do motorista', () => {
    it('consome a verificação com purpose CADASTRO_MOTORISTA antes de criar o usuário', async () => {
      const { manager, repos } = buildManagerMock();
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await service.register({ ...baseDto(), phoneVerificationToken: 'tok' } as any);
      expect(mockPhone.consumir).toHaveBeenCalledWith(manager, 'tok', expect.objectContaining({ tenantId: 'tenant-A', purpose: 'CADASTRO_MOTORISTA' }));
      expect(repos.user.create).toHaveBeenCalledWith(expect.objectContaining({ phoneVerifiedAt: expect.any(Date) }));
    });

    it('verificação inválida aborta o cadastro', async () => {
      const { manager, repos } = buildManagerMock();
      mockPhone.consumir.mockRejectedValue(new Error('PHONE_NOT_VERIFIED'));
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await expect(service.register(baseDto())).rejects.toThrow('PHONE_NOT_VERIFIED');
      expect(repos.user.save).not.toHaveBeenCalled();
    });
  });

    // P0-23 — o autocadastro gravava ZERO consentimentos (recordConsent só no
    // cadastro pelo admin). Agora: aceite LGPD obrigatório e os registros
    // nascem na mesma transação do usuário.
    describe('P0-23 — consentimento LGPD no autocadastro', () => {
      it('grava CONTRATO_PARCERIA (com a versão do contrato) e LGPD dentro da transação', async () => {
        const { manager, repos } = buildManagerMock();
        mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));

        await service.register(baseDto(), '10.0.0.1');

        expect(repos.consent.save).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-1', tenantId: 'tenant-A', documentType: 'CONTRATO_PARCERIA', termVersion: 'contract-1@v3', ip: '10.0.0.1' }));
        // RN-040 — LGPD na versão vigente, gravada com o mesmo manager da transação.
        expect(mockLegalTerms.validarAceites).toHaveBeenCalledWith('MOTORISTA', [{ documentType: 'LGPD', versao: '1.0' }], manager);
        expect(mockLegalTerms.registrarAceites).toHaveBeenCalledWith(manager, expect.objectContaining({ userId: 'user-1', tenantId: 'tenant-A', termos: [{ documentType: 'LGPD', versao: '1.0' }] }));
      });

      it('sem o aceite LGPD → 400 e nenhuma transação aberta', async () => {
        mockDataSource.transaction.mockClear();
        await expect(service.register(baseDto({ lgpdAccepted: false }))).rejects.toThrow(/LGPD/);
        expect(mockDataSource.transaction).not.toHaveBeenCalled();
      });

      it('falha ao gravar o consentimento desfaz o cadastro (propaga o erro da transação)', async () => {
        const { manager, repos } = buildManagerMock();
        repos.consent.save.mockRejectedValue(new Error('falha no banco'));
        mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
        await expect(service.register(baseDto())).rejects.toThrow('falha no banco');
        expect(mockAuthService.issueTokensForUser).not.toHaveBeenCalled();
      });
    });
  });

  // F0-06 — a Holding (Matriz) é um tenant ATIVO sem operação; nunca serve de
  // operação de cadastro, nem por fallback nem por payload manipulado.
  // RN-039 — a ativação exige CNH (assertDriverEligibility) e o autocadastro
  // não a coletava: todo motorista do app nascia impossível de ativar.
  describe('RN-039 — CNH no autocadastro', () => {
    function managerPara(vehicleType: VehicleType) {
      const motoristaRepo = { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue({ id: 'm-1', name: 'M' }) };
      const repos: Record<string, any> = {
        user: { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue({ id: 'user-1' }) },
        veiculo: { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((v: any) => v), save: jest.fn().mockResolvedValue({}) },
        motorista: motoristaRepo,
        categoria: { findOne: jest.fn().mockResolvedValue({ id: 'cat-1', vehicleType }) },
      };
      const generic = { find: jest.fn().mockResolvedValue([]), findOne: jest.fn().mockResolvedValue({ id: 'x', version: 1, city: 'C', state: 'SP', slug: 'f' }), create: jest.fn((v: any) => v), save: jest.fn((v: any) => Promise.resolve(v)) };
      const manager = { getRepository: (e: any) => (e === User ? repos.user : e === Veiculo ? repos.veiculo : e === Motorista ? repos.motorista : e === ServiceCategory ? repos.categoria : generic) };
      return { manager, motoristaRepo };
    }
    const dto = (over: Partial<RegisterDriverDto> = {}) => ({
      tenantId: 'tenant-A', name: 'Mot', email: 'm@t.com', phone: '11999999999', cpf: '52998224725', birthDate: '1990-01-01', sexo: Sexo.MASCULINO,
      cnhNumero: '12345678901', cnhCategoria: CnhCategoria.B, cnhValidade: '2099-12-31',
      vehicle: { marca: 'F', modelo: 'U', ano: 2020, cor: 'B', placa: 'ABC1D23', serviceCategoryId: 'cat-1' }, documents: [],
      banking: { bank: 'B', agency: '1', account: '2', accountType: TipoContaBancaria.CORRENTE, pixKeyType: TipoChavePix.CPF, pixKeyValue: '52998224725' },
      password: 'SenhaForte@123', contractId: 'c', contractAccepted: true, lgpdAccepted: true, termos: [{ documentType: 'LGPD', versao: '1.0' }], billingPlanId: 'p', ...over,
    } as RegisterDriverDto);

    beforeEach(() => mockAuthService.issueTokensForUser.mockResolvedValue({ access_token: 'a', refresh_token: 'r' }));

    it('grava número, categoria e validade da CNH no motorista', async () => {
      const { manager, motoristaRepo } = managerPara(VehicleType.CARRO);
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await service.register(dto());
      expect(motoristaRepo.create).toHaveBeenCalledWith(expect.objectContaining({ cnhNumber: '12345678901', cnhCategory: CnhCategoria.B, cnhExpiry: expect.any(Date) }));
    });

    it('CNH vencida → 400', async () => {
      const { manager } = managerPara(VehicleType.CARRO);
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await expect(service.register(dto({ cnhValidade: '2020-01-01' }))).rejects.toThrow(/CNH vencida/);
    });

    it('categoria A não habilita carro; B não habilita moto', async () => {
      const carro = managerPara(VehicleType.CARRO);
      mockDataSource.transaction.mockImplementation((cb: any) => cb(carro.manager));
      await expect(service.register(dto({ cnhCategoria: CnhCategoria.A }))).rejects.toThrow(/não habilita/);
      const moto = managerPara(VehicleType.MOTO);
      mockDataSource.transaction.mockImplementation((cb: any) => cb(moto.manager));
      await expect(service.register(dto({ cnhCategoria: CnhCategoria.B }))).rejects.toThrow(/não habilita/);
    });

    it('CNH já cadastrada → 409', async () => {
      const { manager, motoristaRepo } = managerPara(VehicleType.CARRO);
      motoristaRepo.findOne.mockImplementation(({ where }: any) => Promise.resolve(where.cnhNumber ? { id: 'outro' } : null));
      mockDataSource.transaction.mockImplementation((cb: any) => cb(manager));
      await expect(service.register(dto())).rejects.toThrow(/CNH já cadastrada/);
    });
  });

  describe('F0-06 — sem tenant padrão / Holding fora do cadastro', () => {
    it('getTenantById devolve null para a Holding mesmo ATIVA', async () => {
      (mockDataSource.getRepository as jest.Mock).mockReturnValue({ findOne: jest.fn().mockResolvedValue({ id: 'h', slug: 'techdriver-holding', status: TenantStatus.ATIVO }) });
      await expect(service.getTenantById('h')).resolves.toBeNull();
    });

    it('getTenantById devolve a franquia ATIVA', async () => {
      (mockDataSource.getRepository as jest.Mock).mockReturnValue({ findOne: jest.fn().mockResolvedValue({ id: 'f', slug: 'franquia-x', status: TenantStatus.ATIVO }) });
      await expect(service.getTenantById('f')).resolves.toEqual(expect.objectContaining({ id: 'f' }));
    });

    it('não existe mais getDefaultTenant (fallback "1º ATIVO")', () => {
      expect((service as any).getDefaultTenant).toBeUndefined();
    });
  });

  describe('listBillingModalities — todas as modalidades da franquia', () => {
    it('não filtra por active — devolve todas e liga o flag de cada tipo presente', async () => {
      const repo = {
        find: jest.fn().mockResolvedValue([
          { id: 'p1', billingType: 'MONTHLY_SUBSCRIPTION', active: true },
          { id: 'p2', billingType: 'DAILY_FEE', active: false },
          { id: 'p3', billingType: 'HYBRID', active: false },
          { id: 'p4', billingType: 'COMMISSION', active: false },
        ]),
      };
      (mockDataSource.getRepository as jest.Mock).mockReturnValue(repo);

      const { flags, plans } = await service.listBillingModalities('tenant-A');

      expect(repo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-A' } }));
      expect(plans).toHaveLength(4);
      expect(flags).toEqual({ mensal: true, diaria: true, hibrido: true, porcentagem: true });
    });
  });
});
