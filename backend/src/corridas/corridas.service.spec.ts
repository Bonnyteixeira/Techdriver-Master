import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CorridasService } from './corridas.service';
import { Corrida, CorridaStatus, CancelamentoMotivo, PagamentoMetodo } from './entities/corrida.entity';
import { CorridaMensagem, CorridaMensagemTexto } from './entities/corrida-mensagem.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { User } from '../users/entities/user.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { EmailService } from '../email/email.service';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { TenantsService } from '../tenants/tenants.service';
import { Role } from '../roles/roles.enum';
import { DispatchService } from '../dispatch/dispatch.service';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TrackingService } from '../tracking/tracking.service';
import { EventsGateway } from '../events/events.gateway';
import { RideEventsService } from '../ride-events/ride-events.service';
import { WalletsService } from '../wallets/wallets.service';
import { OperationalRulesService } from '../operational-rules/operational-rules.service';
import { SettingsService } from '../settings/settings.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PaymentsService } from '../payments/payments.service';
import { MarketingService } from '../marketing/marketing.service';
import { PaymentStatus as GatewayPaymentStatus } from '../payments/entities/payment.entity';
import { Rating } from '../ratings/entities/rating.entity';

const tenantAdmin = { tenantId: 'tenant-A', role: Role.TENANT_ADMIN };
const otherTenantAdmin = { tenantId: 'tenant-B', role: Role.TENANT_ADMIN };
const masterAdmin = { tenantId: undefined, role: Role.MASTER_ADMIN };

// RN-QA-003: testes do fluxo crítico de corridas

const makeCorrida = (status: CorridaStatus, overrides: Partial<Corrida> = {}): Partial<Corrida> => ({
  id: 'corrida-1',
  tenantId: 'tenant-A',
  passageiroId: 'pass-1',
  motoristaId: null as any,
  status,
  origemEndereco: 'Rua A, 1',
  destinoEndereco: 'Rua B, 2',
  createdAt: new Date(), // recente por padrão — dentro da janela de aceite (BR-CORRIDA-EXP-001/2/3)
  ...overrides,
});

// Mesmo mock de QueryBuilder serve tanto motoristasOcupados() (select/where/
// andWhere/getRawMany) quanto findAll() (andWhere/skip/take/orderBy/getCount/
// getMany) — createQueryBuilder() sempre devolve este objeto compartilhado.
const mockOcupadosQB: any = {
  select: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  setParameter: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getRawMany: jest.fn().mockResolvedValue([]),
  getRawOne: jest.fn().mockResolvedValue({ corridas: '0', ganho: '0' }),
  getCount: jest.fn().mockResolvedValue(0),
  getMany: jest.fn().mockResolvedValue([]),
  getOne: jest.fn().mockResolvedValue(null),
};

const mockCorridasRepo = {
  findOne: jest.fn(),
  find: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockOcupadosQB),
  manager: { query: jest.fn() },
};

const mockMotoristasRepo = { findOne: jest.fn(), find: jest.fn(), increment: jest.fn(), update: jest.fn() };
const mockUsersRepo = { find: jest.fn() };
const mockPassageirosRepo = { findOne: jest.fn(), find: jest.fn(), increment: jest.fn(), update: jest.fn(), manager: { query: jest.fn() } };
const mockVeiculosRepo = { findOne: jest.fn() };
const mockServiceCategoriesRepo = { findOne: jest.fn(), find: jest.fn() };
const mockCustomServicesRepo = { find: jest.fn() };
const mockCorridaMensagensRepo = { create: jest.fn((v) => v), save: jest.fn((v) => Promise.resolve({ id: 'msg-1', ...v })) };
const mockRatingsRepo = { find: jest.fn().mockResolvedValue([]) };
const mockEmailService   = { corridaFinalizada: jest.fn() };
const mockPricingService = { calculateFare: jest.fn() };
const mockBillingService = { calculateCommission: jest.fn() };
const mockTenantsService = { findByIds: jest.fn().mockResolvedValue([]) };
const mockDispatchService = { resolve: jest.fn(), getGerais: jest.fn() };
const mockDynamicFaresService = { calcularAcrescimoTotal: jest.fn() };
const mockNotificationsService = {
  notifyRideAccepted: jest.fn(),
  notifyDriverArrived: jest.fn(),
  notifyRideStarted: jest.fn(),
  notifyRideFinished: jest.fn(),
  notifyRideCancelled: jest.fn(),
  notifyEarnings: jest.fn(),
  notifyNewRideOffer: jest.fn(),
};
const mockTrackingService = { getDriverPositions: jest.fn() };
const mockEventsGateway = { broadcastToRide: jest.fn() };
const mockRideEventsService = { registrar: jest.fn().mockResolvedValue(undefined), listByRide: jest.fn().mockResolvedValue([]) };
const mockWalletsService = { creditSettlement: jest.fn().mockResolvedValue(null), registrarRoyalty: jest.fn().mockResolvedValue(null) };
const mockOperationalRulesService = { resolve: jest.fn().mockResolvedValue({ percentualFranquia: 15, percentualMatriz: 5, modeloOperacao: 'PERCENTUAL' }) };
const mockSettingsService = { findAll: jest.fn().mockResolvedValue({}) };
const mockMotoristasService = { somaTempoOnline: jest.fn().mockResolvedValue(0) };
const mockPaymentsService = { create: jest.fn(), reverterPorCancelamentoCorrida: jest.fn() };
const mockMarketingService = { aplicarCashbackSeElegivel: jest.fn().mockResolvedValue(undefined) };

describe('CorridasService — fluxo crítico (RN-QA-003)', () => {
  let service: CorridasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CorridasService,
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageirosRepo },
        { provide: getRepositoryToken(Veiculo), useValue: mockVeiculosRepo },
        { provide: getRepositoryToken(ServiceCategory), useValue: mockServiceCategoriesRepo },
        { provide: getRepositoryToken(CustomService), useValue: mockCustomServicesRepo },
        { provide: getRepositoryToken(CorridaMensagem), useValue: mockCorridaMensagensRepo },
        { provide: getRepositoryToken(User), useValue: mockUsersRepo },
        { provide: getRepositoryToken(Rating), useValue: mockRatingsRepo },
        { provide: EmailService, useValue: mockEmailService },
        { provide: PricingRulesService, useValue: mockPricingService },
        { provide: BillingPlansService, useValue: mockBillingService },
        { provide: TenantsService, useValue: mockTenantsService },
        { provide: DispatchService, useValue: mockDispatchService },
        { provide: DynamicFaresService, useValue: mockDynamicFaresService },
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: TrackingService, useValue: mockTrackingService },
        { provide: EventsGateway, useValue: mockEventsGateway },
        { provide: RideEventsService, useValue: mockRideEventsService },
        { provide: WalletsService, useValue: mockWalletsService },
        { provide: OperationalRulesService, useValue: mockOperationalRulesService },
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: MotoristasService, useValue: mockMotoristasService },
        { provide: PaymentsService, useValue: mockPaymentsService },
        { provide: MarketingService, useValue: mockMarketingService },
      ],
    }).compile();

    service = module.get<CorridasService>(CorridasService);
    jest.clearAllMocks();
    mockCorridasRepo.update.mockResolvedValue({ affected: 1 });
    mockCorridasRepo.createQueryBuilder.mockReturnValue(mockOcupadosQB);
    mockCorridasRepo.manager.query.mockResolvedValue([]);
    mockOcupadosQB.getRawMany.mockResolvedValue([]);
    mockOcupadosQB.getOne.mockResolvedValue(null);
    mockMotoristasService.somaTempoOnline.mockResolvedValue(0);
    mockMotoristasRepo.find.mockResolvedValue([]);
    mockMotoristasRepo.increment.mockResolvedValue({ affected: 1 });
    mockMotoristasRepo.update.mockResolvedValue({ affected: 1 });
    mockPassageirosRepo.increment.mockResolvedValue({ affected: 1 });
    mockPassageirosRepo.update.mockResolvedValue({ affected: 1 });
    mockDispatchService.resolve.mockResolvedValue({ metodo: 'PROXIMIDADE', convocados: [] });
    mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
    mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0); // sem regra ativa por padrão
    mockVeiculosRepo.findOne.mockResolvedValue(null);
    mockServiceCategoriesRepo.find.mockResolvedValue([]);
    mockServiceCategoriesRepo.findOne.mockResolvedValue(null);
    mockCustomServicesRepo.find.mockResolvedValue([]);
    mockTrackingService.getDriverPositions.mockResolvedValue([]);
    mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 0, valorMotorista: 0 });
    mockNotificationsService.notifyRideAccepted.mockResolvedValue(undefined);
    mockNotificationsService.notifyDriverArrived.mockResolvedValue(undefined);
    mockNotificationsService.notifyRideStarted.mockResolvedValue(undefined);
    mockNotificationsService.notifyRideFinished.mockResolvedValue(undefined);
    mockNotificationsService.notifyRideCancelled.mockResolvedValue(undefined);
    mockNotificationsService.notifyEarnings.mockResolvedValue(undefined);
    mockNotificationsService.notifyNewRideOffer.mockResolvedValue(undefined);
    mockPassageirosRepo.findOne.mockResolvedValue(null);
    mockPassageirosRepo.find.mockResolvedValue([]);
    mockUsersRepo.find.mockResolvedValue([]);
  });

  describe('create', () => {
    it('cria corrida com status SOLICITADA', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);

      const result = await service.create(dto);
      expect(result.status).toBe(CorridaStatus.SOLICITADA);
    });

    it('chama o Dispatch Engine e mantém SOLICITADA quando nenhum motorista é convocado (P3 — hardening)', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolve.mockResolvedValue({ metodo: 'PROXIMIDADE', convocados: [] });

      await service.create(dto);

      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', expect.objectContaining({
        status: CorridaStatus.SOLICITADA, metodoDespacho: 'PROXIMIDADE', motoristasConvocados: [],
      }));
    });

    it('move para BUSCANDO_MOTORISTA e grava os convocados quando o Dispatch Engine encontra candidatos', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolve.mockResolvedValue({ metodo: 'OFERTA_ABERTA', convocados: ['driver-1', 'driver-2'] });

      await service.create(dto);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', expect.objectContaining({
        status: CorridaStatus.BUSCANDO_MOTORISTA, metodoDespacho: 'OFERTA_ABERTA', motoristasConvocados: ['driver-1', 'driver-2'],
      }));
    });

    it('envia push de Nova Corrida (BR-SOUND-003) pra cada motorista convocado, usando o newRideSoundId dele', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolve.mockResolvedValue({ metodo: 'OFERTA_ABERTA', convocados: ['driver-1', 'driver-2'] });
      mockMotoristasRepo.find.mockResolvedValue([
        { id: 'driver-1', userId: 'user-1', fcmToken: 'token-1' },
        { id: 'driver-2', userId: 'user-2', fcmToken: null }, // sem token — não deve tentar enviar
      ]);
      mockUsersRepo.find.mockResolvedValue([{ id: 'user-1', newRideSoundId: 'crystal' }]);

      await service.create(dto);

      expect(mockNotificationsService.notifyNewRideOffer).toHaveBeenCalledTimes(1);
      expect(mockNotificationsService.notifyNewRideOffer).toHaveBeenCalledWith('token-1', 'user-1', 'tenant-A', 'new-1', 'crystal');
    });

    it('não derruba a criação da corrida se o Dispatch Engine falhar', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolve.mockRejectedValue(new Error('tracking indisponível'));

      const result = await service.create(dto);
      expect(result.status).toBe(CorridaStatus.SOLICITADA);
    });

    // Split 2 — Card de Oferta de Corrida
    it('repassa categoriaId e serviceOptionIds pro Dispatch Engine (matchDriverCategories/matchDriverServices)', async () => {
      const dto = {
        tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B',
        categoriaId: 'cat-go', serviceOptionIds: ['pet', 'cadeirinha'],
      } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);

      await service.create(dto);

      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({
        categoriaId: 'cat-go', serviceOptionIds: ['pet', 'cadeirinha'],
      }));
    });

    // Decisão revertida (Central de Som de Notificação, BR-SOUND-003/008): a
    // versão anterior deste teste assumia que o Card de Oferta em tela cheia
    // (polling de GET /corridas/oferta-pendente) já era suficiente e que um
    // push seria redundante — premissa válida só com o app aberto/vivo. Com
    // o app fechado ou a tela bloqueada por tempo suficiente o polling para,
    // e não existia NENHUM aviso; por isso o push passou a ser necessário
    // (ver notificarMotoristasConvocados). Motorista sem fcmToken/userId
    // continua sem tentativa de envio (nada mudou aí).
    it('notifica só os motoristas convocados que têm fcmToken (motorista sem app não recebe tentativa de envio)', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'Shopping Catanduva', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'corrida-nova', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolve.mockResolvedValue({ metodo: 'OFERTA_ABERTA', convocados: ['d-com-app', 'd-sem-app'] });
      mockMotoristasRepo.find.mockResolvedValue([
        { id: 'd-com-app', userId: 'user-1', fcmToken: 'token-1' },
        { id: 'd-sem-app', userId: null, fcmToken: null },
      ]);
      mockUsersRepo.find.mockResolvedValue([{ id: 'user-1', newRideSoundId: 'priority_ring' }]);

      await service.create(dto);

      expect(mockNotificationsService.notifyNewRideOffer).toHaveBeenCalledTimes(1);
      expect(mockNotificationsService.notifyNewRideOffer).toHaveBeenCalledWith('token-1', 'user-1', 'tenant-A', 'corrida-nova', 'priority_ring');
    });
  });

  describe('getOfertaPendente — Card de Oferta de Corrida (Split 2)', () => {
    beforeEach(() => {
      // elapsed é lido via Postgres (segundosDesdeCriacao) — mesma regra do
      // reforço em aceitar(); por padrão dentro da janela.
      mockCorridasRepo.manager.query.mockResolvedValue([{ elapsed: 3 }]);
    });

    it('retorna null quando o userId não corresponde a nenhum motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      expect(await service.getOfertaPendente('user-fantasma')).toBeNull();
    });

    it('retorna null quando o motorista não está convocado em nenhuma corrida', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockOcupadosQB.getOne.mockResolvedValue(null);
      expect(await service.getOfertaPendente('user-1')).toBeNull();
    });

    it('retorna null quando o tempo de aceite já expirou (elapsed > tempoAceiteSeg)', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockOcupadosQB.getOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1',
        createdAt: new Date(Date.now() - 60_000), // criada há 60s
        status: CorridaStatus.BUSCANDO_MOTORISTA,
      });
      mockCorridasRepo.manager.query.mockResolvedValue([{ elapsed: 60 }]); // 60s > janela de 15s
      mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 }); // já venceu

      expect(await service.getOfertaPendente('user-1')).toBeNull();
    });

    it('monta o RideOfferDto completo com passageiro, categoria, serviços e resumo financeiro reais', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockOcupadosQB.getOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1',
        categoriaId: 'cat-go', serviceOptionIds: ['pet'],
        origemEndereco: 'Shopping Catanduva', destinoEndereco: 'Hospital Emílio Carlos',
        origemLat: -21.1376, origemLng: -48.9764, destinoLat: -21.14, destinoLng: -48.98,
        paradas: [{ endereco: 'Padaria Central', lat: -21.138, lng: -48.977 }],
        observacaoPassageiro: 'Favor tocar a campainha.',
        pagamentoMetodo: PagamentoMetodo.PIX,
        createdAt: new Date(),
      });
      mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', name: 'Carlos Silva', rating: 4.9, totalRides: 124 });
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-go', name: 'GO', iconUrl: null, baseFare: 5, pricePerKm: 1.8, pricePerMinute: 0.25, minimumFare: 8 });
      mockServiceCategoriesRepo.find.mockResolvedValue([
        { id: 'cat-go', name: 'GO', iconUrl: null },
        { id: 'cat-black', name: 'BLACK', iconUrl: null },
      ]);
      mockCustomServicesRepo.find.mockResolvedValue([{ id: 'pet', nome: 'Pet Friendly', icone: 'PawPrint', config: { precificacao: { valor: 5 } } }]);
      mockTrackingService.getDriverPositions.mockResolvedValue([{ driverId: 'motorista-1', lat: -21.14, lng: -48.98, recordedAt: new Date(), onlineSinceMinutes: 5 }]);
      mockVeiculosRepo.findOne.mockResolvedValue({ id: 'veiculo-1' });
      mockPricingService.calculateFare.mockResolvedValue(28);
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 6.6, valorMotorista: 26.4 });

      const oferta = await service.getOfertaPendente('user-1');

      expect(oferta).not.toBeNull();
      expect(oferta!.corridaId).toBe('corrida-1');
      expect(oferta!.motoristaId).toBe('motorista-1');
      expect(oferta!.veiculoId).toBe('veiculo-1');
      expect(oferta!.passageiro).toEqual(expect.objectContaining({ name: 'Carlos Silva', rating: 4.9, totalRides: 124, badges: ['CLIENTE_FREQUENTE'] }));
      expect(oferta!.categoria).toEqual(expect.objectContaining({ id: 'cat-go', name: 'GO' }));
      expect(oferta!.categoriasDisponiveis).toEqual([
        { id: 'cat-go', name: 'GO', iconUrl: null },
        { id: 'cat-black', name: 'BLACK', iconUrl: null },
      ]);
      expect(oferta!.servicos).toEqual([{ id: 'pet', nome: 'Pet Friendly', icone: 'PawPrint', valorAdicional: 5 }]);
      expect(oferta!.paradas).toEqual([{ endereco: 'Padaria Central' }]);
      expect(oferta!.observacao).toBe('Favor tocar a campainha.');
      expect(oferta!.formaPagamento).toBe(PagamentoMetodo.PIX);
      expect(oferta!.financeiro).toEqual({ tarifaBase: 28, servicosPersonalizados: 5, taxasAdicionais: 0, total: 33 });
      expect(mockBillingService.calculateCommission).toHaveBeenCalledWith('tenant-A', 33);
      expect(oferta!.ganhoMotorista).toEqual({ comissaoPlataforma: 6.6, valorMotorista: 26.4 });
      // Mini mapa da oferta — coords reais repassadas (origem/destino da
      // corrida + posição real do motorista, mesma fonte de
      // metricas.distanciaEmbarqueKm) e tipo de corrida derivado da
      // categoria (sem allowsIntercity/allowsInterstate aqui → 'URBANA').
      expect(oferta!.origemLat).toBe(-21.1376);
      expect(oferta!.origemLng).toBe(-48.9764);
      expect(oferta!.destinoLat).toBe(-21.14);
      expect(oferta!.destinoLng).toBe(-48.98);
      expect(oferta!.motoristaLat).toBe(-21.14);
      expect(oferta!.motoristaLng).toBe(-48.98);
      expect(oferta!.tipoCorrida).toBe('URBANA');
    });

    it('tipoCorrida sobe pra INTERMUNICIPAL/INTERESTADUAL quando a categoria permite', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockOcupadosQB.getOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1', categoriaId: 'cat-exec',
        origemEndereco: 'A', destinoEndereco: 'B', createdAt: new Date(),
      });
      mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', name: 'Carlos Silva', rating: 4.9, totalRides: 124 });
      mockServiceCategoriesRepo.findOne.mockResolvedValue({
        id: 'cat-exec', name: 'Executivo', iconUrl: null, baseFare: 5, pricePerKm: 1.8, pricePerMinute: 0.25, minimumFare: 8,
        allowsIntercity: true, allowsInterstate: true,
      });
      mockPricingService.calculateFare.mockResolvedValue(28);

      const oferta = await service.getOfertaPendente('user-1');
      expect(oferta!.tipoCorrida).toBe('INTERESTADUAL');
    });

    it('paradas/observacao/formaPagamento ausentes viram [] / null / null (nenhum fluxo os preenche ainda)', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockOcupadosQB.getOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1',
        origemEndereco: 'A', destinoEndereco: 'B', createdAt: new Date(),
      });
      mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', name: 'Carlos Silva', rating: 4.9, totalRides: 124 });
      mockPricingService.calculateFare.mockResolvedValue(28);

      const oferta = await service.getOfertaPendente('user-1');

      expect(oferta!.paradas).toEqual([]);
      expect(oferta!.observacao).toBeNull();
      expect(oferta!.formaPagamento).toBeNull();
      expect(oferta!.categoriasDisponiveis).toEqual([]);
    });

    it('badge PRIMEIRA_CORRIDA quando o passageiro nunca andou (totalRides = 0)', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockOcupadosQB.getOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-novo',
        origemEndereco: 'A', destinoEndereco: 'B', createdAt: new Date(),
      });
      mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-novo', name: 'Novo Passageiro', rating: 0, totalRides: 0 });
      mockPricingService.calculateFare.mockResolvedValue(10);

      const oferta = await service.getOfertaPendente('user-1');
      expect(oferta!.passageiro.badges).toEqual(['PRIMEIRA_CORRIDA']);
    });
  });

  describe('recusar / recusarComoMotorista — Split 2', () => {
    it('remove só o motorista logado dos convocados, corrida segue disponível pros demais', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['d1', 'd2'] });

      await service.recusar('corrida-1', 'd1');

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        motoristasConvocados: ['d2'], status: CorridaStatus.BUSCANDO_MOTORISTA,
      }));
    });

    it('volta pra SOLICITADA quando o último convocado recusa', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['d1'] });

      await service.recusar('corrida-1', 'd1');

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        motoristasConvocados: [], status: CorridaStatus.SOLICITADA,
      }));
    });

    it('rejeita recusar de um motorista que não está convocado', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['d1'] });
      await expect(service.recusar('corrida-1', 'd-estranho')).rejects.toThrow(BadRequestException);
    });

    it('recusarComoMotorista resolve o motorista pelo userId antes de aplicar', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['motorista-1'] });

      await service.recusarComoMotorista('corrida-1', 'user-1');

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ motoristasConvocados: [] }));
    });

    it('recusarComoMotorista rejeita quando o userId não corresponde a motorista nenhum', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.recusarComoMotorista('corrida-1', 'user-fantasma')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('aceitar — RN-10 Leilão / trava de concorrência (P3 — hardening)', () => {
    beforeEach(() => {
      mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
      mockCorridasRepo.manager.query.mockResolvedValue([{ elapsed: 5 }]); // dentro da janela de 15s por padrão
    });

    it('aceita corrida com status SOLICITADA → MOTORISTA_ACEITO via UPDATE condicional atômico', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA)); // pre-check de expiração
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce({ ...makeCorrida(CorridaStatus.MOTORISTA_ACEITO) });

      const result = await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');

      expect(result.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ status: CorridaStatus.MOTORISTA_ACEITO, motoristaId: 'driver-1', veiculoId: 'veiculo-1' }),
      );
    });

    it('segundo motorista a tentar aceitar a mesma corrida recebe BadRequestException (affected=0)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA)); // pre-check
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 }); // já foi aceita por outro motorista
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));

      await expect(service.aceitar('corrida-1', 'driver-2', 'veiculo-2')).rejects.toThrow(BadRequestException);
    });

    it('lança NotFoundException quando a corrida não existe', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(null); // pre-check já não encontra a corrida

      await expect(service.aceitar('inexistente', 'driver-1', 'veiculo-1')).rejects.toThrow(NotFoundException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('lança BadRequestException ao aceitar corrida já finalizada', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.FINALIZADA)); // pre-check
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.FINALIZADA));
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao aceitar corrida cancelada', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.CANCELADA)); // pre-check
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.CANCELADA));
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toThrow(BadRequestException);
    });

    it('Card 02 — persiste aceitoLat/aceitoLng quando o app envia a posição do motorista', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce({ ...makeCorrida(CorridaStatus.MOTORISTA_ACEITO) });

      await service.aceitar('corrida-1', 'driver-1', 'veiculo-1', -21.14, -48.98);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ aceitoLat: -21.14, aceitoLng: -48.98 }),
      );
    });

    it('Card 02 — aceita sem posição (best-effort, nunca bloqueia o aceite)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce({ ...makeCorrida(CorridaStatus.MOTORISTA_ACEITO) });

      await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');

      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ aceitoLat: null, aceitoLng: null }),
      );
    });

    it('Card 02 — emite ride.accepted via EventsGateway ao aceitar com sucesso', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce({ ...makeCorrida(CorridaStatus.MOTORISTA_ACEITO) });

      await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');

      expect(mockEventsGateway.broadcastToRide).toHaveBeenCalledWith(
        'corrida-1', 'ride.accepted', expect.objectContaining({ corridaId: 'corrida-1', motoristaId: 'driver-1' }),
      );
    });

    it('Split 2 — notifica o passageiro (push) quando o motorista aceita', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce({ ...makeCorrida(CorridaStatus.MOTORISTA_ACEITO) });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', fcmToken: 'token-pass-1' });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-1', name: 'João Silva' });

      await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');
      await new Promise((resolve) => setImmediate(resolve)); // notificarPassageiroAceite roda em background (void)

      expect(mockNotificationsService.notifyRideAccepted).toHaveBeenCalledWith(
        'token-pass-1', 'pass-1', 'tenant-A', 'corrida-1', 'João Silva',
      );
    });

    it('Card 02 — não emite ride.accepted quando o aceite falha (affected=0)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO)); // pre-check
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));

      await expect(service.aceitar('corrida-1', 'driver-2', 'veiculo-2')).rejects.toThrow(BadRequestException);
      expect(mockEventsGateway.broadcastToRide).not.toHaveBeenCalled();
    });
  });

  describe('aceitar — BR-CORRIDA-EXP-001/2/3/4/5 (expiração de oferta reforçada no backend)', () => {
    beforeEach(() => {
      mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
    });

    // O tempo decorrido é sempre lido via manager.query (EXTRACT(EPOCH FROM
    // (now() - created_at)) — ver comentário em corridas.service.ts sobre por
    // que NÃO comparamos corrida.createdAt (lido via TypeORM) contra
    // Date.now() do Node diretamente: achado ao vivo desta mesma correção —
    // a coluna é `timestamp without time zone` numa sessão Postgres com
    // TIMEZONE America/Sao_Paulo, e o driver pg lê o valor de volta como se
    // já fosse UTC, sem reaplicar o offset, atrasando qualquer Date lido
    // assim em ~3h. Computar os dois lados dentro do mesmo Postgres cancela
    // esse desvio; os testes abaixo mockam diretamente o resultado dessa
    // query, não createdAt.

    it('aceita normalmente uma oferta dentro da janela (5s desde a criação)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: 5 }]);
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));

      const result = await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');

      expect(result.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
      expect(mockCorridasRepo.update).toHaveBeenCalled();
    });

    it('rejeita com 409/OFFER_EXPIRED uma oferta com 16s (passou dos 15s configurados)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: 16 }]);

      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toMatchObject({
        status: 409,
        response: { code: 'OFFER_EXPIRED' },
      });
      // BR-CORRIDA-EXP-004 — não altera status/motorista/fila.
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('rejeita com 409/OFFER_EXPIRED uma oferta muito expirada (60s)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: 60 }]);

      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toMatchObject({
        status: 409,
        response: { code: 'OFFER_EXPIRED' },
      });
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('BR-CORRIDA-EXP-005 — registra a tentativa de aceite fora da janela via RideEventsService', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { tenantId: 'tenant-A' }));
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: 20 }]);

      await expect(service.aceitar('corrida-1', 'driver-9', 'veiculo-9')).rejects.toThrow(ConflictException);

      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
        rideId: 'corrida-1', tenantId: 'tenant-A', event: 'OFFER_EXPIRED_ACCEPT_ATTEMPT',
        metadata: expect.objectContaining({ motoristaId: 'driver-9', elapsedSeconds: 20, tempoAceiteSeg: 15 }),
      }));
    });

    it('respeita tempoPadraoAceiteSeg customizado do tenant em vez de um valor fixo', async () => {
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: 20 }]); // expirada nos 15s padrão, válida nos 30s deste tenant
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));

      const result = await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');
      expect(result.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
    });

    it('lança NotFoundException quando a corrida não existe, antes mesmo de checar a expiração', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.aceitar('inexistente', 'driver-1', 'veiculo-1')).rejects.toThrow(NotFoundException);
      expect(mockCorridasRepo.manager.query).not.toHaveBeenCalled();
    });
  });

  describe('getCorridaAceita — Card 02 (Corrida Aceita)', () => {
    it('retorna null quando o userId não corresponde a nenhum motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      expect(await service.getCorridaAceita('user-fantasma')).toBeNull();
    });

    it('retorna null quando o motorista não tem corrida aceita ativa', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue(null);
      expect(await service.getCorridaAceita('user-1')).toBeNull();
    });

    it('monta o RideAcceptedDto com telefone do passageiro e coordenadas reais', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', motoristaId: 'motorista-1', passageiroId: 'pass-1',
        status: CorridaStatus.MOTORISTA_ACEITO, aceitoAt: new Date('2026-01-01T10:00:00Z'),
        categoriaId: 'cat-go', serviceOptionIds: [],
        origemEndereco: 'Shopping Catanduva', destinoEndereco: 'Hospital Emílio Carlos',
        origemLat: -21.1376, origemLng: -48.9764, destinoLat: -21.14, destinoLng: -48.98,
      });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', name: 'Carlos Silva', rating: 4.9, totalRides: 124, phone: '11999998888' });
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-go', name: 'GO', iconUrl: null, baseFare: 5, pricePerKm: 1.8, pricePerMinute: 0.25, minimumFare: 8 });
      mockPricingService.calculateFare.mockResolvedValue(28);

      const aceita = await service.getCorridaAceita('user-1');

      expect(aceita).not.toBeNull();
      expect(aceita!.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
      expect(aceita!.passageiro).toEqual(expect.objectContaining({ name: 'Carlos Silva', phone: '11999998888' }));
      expect(aceita!.origemLat).toBe(-21.1376);
      expect(aceita!.financeiro.tarifaBase).toBe(28);
      expect(aceita!.tempoEsperaGratuitoMinutos).toBe(5); // sem CORRIDAS_CONFIG salvo, cai no padrão
      expect(aceita!.tempoCardAceitoSegundos).toBe(6); // idem
    });

    // Item 05 — tempo de espera configurável por franquia (Painel Master >
    // Corridas > Configurações), não mais fixo em 5min.
    it('usa o tempoMaximoEsperaMinutos configurado pelo tenant em CORRIDAS_CONFIG', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-floripa', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-floripa', motoristaId: 'motorista-1', passageiroId: 'pass-1',
        status: CorridaStatus.MOTORISTA_ACEITO, aceitoAt: new Date('2026-01-01T10:00:00Z'),
        categoriaId: null, serviceOptionIds: [],
        origemEndereco: 'A', destinoEndereco: 'B',
      });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', name: 'Ana', rating: 5, totalRides: 3, phone: null });
      mockPricingService.calculateFare.mockResolvedValue(20);
      mockSettingsService.findAll.mockResolvedValueOnce({ CORRIDAS_CONFIG: JSON.stringify({ tempoMaximoEsperaMinutos: 10 }) });

      const aceita = await service.getCorridaAceita('user-1');

      expect(mockSettingsService.findAll).toHaveBeenCalledWith('tenant-floripa');
      expect(aceita!.tempoEsperaGratuitoMinutos).toBe(10);
    });

    // Item 03 — tempo do Card de Corrida Aceita configurável por franquia,
    // não mais fixo em 6s (CARD_VISIBLE_MS no mobile).
    it('usa o tempoCardAceitoSegundos configurado pelo tenant em CORRIDAS_CONFIG', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-floripa', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-floripa', motoristaId: 'motorista-1', passageiroId: 'pass-1',
        status: CorridaStatus.MOTORISTA_ACEITO, aceitoAt: new Date('2026-01-01T10:00:00Z'),
        categoriaId: null, serviceOptionIds: [],
        origemEndereco: 'A', destinoEndereco: 'B',
      });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', name: 'Ana', rating: 5, totalRides: 3, phone: null });
      mockPricingService.calculateFare.mockResolvedValue(20);
      mockSettingsService.findAll.mockResolvedValueOnce({ CORRIDAS_CONFIG: JSON.stringify({ tempoCardAceitoSegundos: 10 }) });

      const aceita = await service.getCorridaAceita('user-1');

      expect(aceita!.tempoCardAceitoSegundos).toBe(10);
    });
  });

  describe('enviarMensagemRapida — Card 02 (unidirecional)', () => {
    it('persiste a mensagem e emite ride.driver_message quando o motorista é dono da corrida', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', motoristaId: 'motorista-1', status: CorridaStatus.MOTORISTA_ACEITO });

      const mensagem = await service.enviarMensagemRapida('corrida-1', 'user-1', CorridaMensagemTexto.ESTOU_CHEGANDO);

      expect(mockCorridaMensagensRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ corridaId: 'corrida-1', motoristaId: 'motorista-1', texto: CorridaMensagemTexto.ESTOU_CHEGANDO }),
      );
      expect(mockEventsGateway.broadcastToRide).toHaveBeenCalledWith(
        'corrida-1', 'ride.driver_message', expect.objectContaining({ texto: CorridaMensagemTexto.ESTOU_CHEGANDO }),
      );
      expect(mensagem).toEqual(expect.objectContaining({ corridaId: 'corrida-1' }));
    });

    it('rejeita quando o motorista logado não é o motorista da corrida', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-2', userId: 'user-2' });
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', motoristaId: 'motorista-1', status: CorridaStatus.MOTORISTA_ACEITO });

      await expect(service.enviarMensagemRapida('corrida-1', 'user-2', CorridaMensagemTexto.ESTOU_NO_LOCAL)).rejects.toThrow(ForbiddenException);
      expect(mockCorridaMensagensRepo.save).not.toHaveBeenCalled();
    });

    it('rejeita quando o userId não corresponde a motorista nenhum', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.enviarMensagemRapida('corrida-1', 'user-fantasma', CorridaMensagemTexto.ESTOU_CHEGANDO)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('iniciar', () => {
    it('inicia corrida com status MOTORISTA_CHEGOU → EM_ANDAMENTO', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });

      const result = await service.iniciar('corrida-1');
      expect(result.status).toBe(CorridaStatus.EM_ANDAMENTO);
    });

    it('Split 2 — notifica o passageiro (push) quando a corrida inicia', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', fcmToken: 'token-pass-1' });

      await service.iniciar('corrida-1');
      await new Promise((resolve) => setImmediate(resolve)); // notificarPassageiroInicio roda em background (void)

      expect(mockNotificationsService.notifyRideStarted).toHaveBeenCalledWith('token-pass-1', 'pass-1', 'tenant-A', 'corrida-1');
    });

    it('lança BadRequestException quando status não é MOTORISTA_CHEGOU', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      await expect(service.iniciar('corrida-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('finalizar — RN-MON-001/002 (cálculo financeiro)', () => {
    const setupFinalizar = (pricingFare: number | null, commission: { comissaoPlataforma: number; valorMotorista: number }) => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(pricingFare);
      mockBillingService.calculateCommission.mockResolvedValue(commission);
      mockMotoristasRepo.findOne.mockResolvedValue(null); // sem motorista → sem e-mail
    };

    it('usa tarifa calculada pelo PricingRulesService quando disponível', async () => {
      setupFinalizar(25.0, { comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      await service.finalizar('corrida-1', 5, 10, 999); // 999 = valor cliente (deve ser ignorado)
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 25.0, // tarifa server-side, não 999
        comissaoPlataforma: 5.0,
        valorMotorista: 20.0,
      }));
    });

    it('usa valorTotal do cliente como fallback quando PricingRules retorna null', async () => {
      setupFinalizar(null, { comissaoPlataforma: 20.0, valorMotorista: 80.0 });
      await service.finalizar('corrida-1', 5, 10, 100);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 100, // fallback
      }));
    });

    it('Split 2 — notifica o passageiro (push) quando a corrida finaliza', async () => {
      setupFinalizar(25.0, { comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', fcmToken: 'token-pass-1' });
      await service.finalizar('corrida-1', 5, 10, 999);
      await new Promise((resolve) => setImmediate(resolve)); // notificarPassageiroFinalizacao roda em background (void)
      expect(mockNotificationsService.notifyRideFinished).toHaveBeenCalledWith('token-pass-1', 'pass-1', 'tenant-A', 'corrida-1', '25.00');
    });

    it('persiste comissaoPlataforma e valorMotorista do BillingPlansService', async () => {
      setupFinalizar(50.0, { comissaoPlataforma: 10.0, valorMotorista: 40.0 });
      await service.finalizar('corrida-1', 10, 20, 50);
      expect(mockBillingService.calculateCommission).toHaveBeenCalledWith('tenant-A', 50.0);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        comissaoPlataforma: 10.0,
        valorMotorista: 40.0,
      }));
    });

    it('lança BadRequestException quando corrida não está EM_ANDAMENTO', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA));
      await expect(service.finalizar('corrida-1', 5, 10, 100)).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException para corrida já finalizada', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA));
      await expect(service.finalizar('corrida-1', 5, 10, 100)).rejects.toThrow(BadRequestException);
    });
  });

  describe('finalizar — Tarifas Dinâmicas no fechamento real (P4 — hardening)', () => {
    const setupFinalizar = (pricingFare: number | null, commission: { comissaoPlataforma: number; valorMotorista: number }) => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(pricingFare);
      mockBillingService.calculateCommission.mockResolvedValue(commission);
      mockMotoristasRepo.findOne.mockResolvedValue(null);
    };

    it('regra ativa de +30% eleva uma tarifa de R$20 para R$26', async () => {
      setupFinalizar(20.0, { comissaoPlataforma: 5.2, valorMotorista: 20.8 });
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(30);

      await service.finalizar('corrida-1', 5, 10, 20);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        tarifaBase: 20.0,
        tarifaDinamicaMultiplicador: 1.3,
        valorTotal: 26.0,
      }));
      // comissão calculada sobre o valor JÁ com o acréscimo, não sobre a tarifa base
      expect(mockBillingService.calculateCommission).toHaveBeenCalledWith('tenant-A', 26.0);
    });

    it('sem regra ativa, o multiplicador fica 1 e o valor cobrado não muda', async () => {
      setupFinalizar(50.0, { comissaoPlataforma: 10.0, valorMotorista: 40.0 });
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);

      await service.finalizar('corrida-1', 10, 20, 50);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        tarifaDinamicaMultiplicador: 1,
        valorTotal: 50.0,
      }));
    });

    it('soma o percentual de múltiplas regras simultaneamente ativas', async () => {
      setupFinalizar(100.0, { comissaoPlataforma: 25.0, valorMotorista: 100.0 });
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(15 + 10); // duas regras somadas pelo service

      await service.finalizar('corrida-1', 20, 30, 100);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        tarifaDinamicaMultiplicador: 1.25,
        valorTotal: 125.0,
      }));
    });
  });

  describe('finalizar — Estado 09 (repasses motorista/franquia/matriz)', () => {
    it('credita a carteira do motorista e divide a comissão entre franquia e matriz pela OperationalRule', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', email: 'm@x.com', name: 'Motorista' });
      mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 15, percentualMatriz: 5, modeloOperacao: 'PERCENTUAL' });

      await service.finalizar('corrida-1', 10, 20, 100);
      // liquidarRepasses() é fire-and-forget (void ...catch()) — setImmediate
      // garante que a fila de microtasks (todos os await internos) já drenou
      // antes das asserções, sem depender de contar quantos await existem lá dentro.
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({
        ownerId: 'motorista-1', amount: 80, referenceId: 'corrida-1',
      }));
      // comissaoPlataforma=20, franquia:matriz = 15:5 → franquia=15, matriz=5
      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({
        ownerId: 'tenant-A', amount: 15, referenceId: 'corrida-1',
      }));
      expect(mockWalletsService.registrarRoyalty).toHaveBeenCalledWith('tenant-A', 5, 'ride-corrida-1', expect.any(String));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'RIDE_COMPLETED' }));
    });

    it('notifica o motorista (notifyEarnings) só depois do crédito confirmado na carteira', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', fcmToken: 'token-1', email: 'm@x.com', name: 'Motorista' });
      mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 15, percentualMatriz: 5, modeloOperacao: 'PERCENTUAL' });

      await service.finalizar('corrida-1', 10, 20, 100);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockNotificationsService.notifyEarnings).toHaveBeenCalledWith('token-1', 'user-1', 'tenant-A', '80.00');
    });

    it('não notifica ganhos quando o motorista não tem conta de app vinculada (userId null)', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: null, email: 'm@x.com', name: 'Motorista' });
      mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 15, percentualMatriz: 5, modeloOperacao: 'PERCENTUAL' });

      await service.finalizar('corrida-1', 10, 20, 100);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockNotificationsService.notifyEarnings).not.toHaveBeenCalled();
    });

    it('sem motoristaId, não tenta liquidar nenhum repasse', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO); // motoristaId null por padrão em makeCorrida
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });

      await service.finalizar('corrida-1', 10, 20, 100);

      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
      expect(mockWalletsService.registrarRoyalty).not.toHaveBeenCalled();
    });

    it('soma pedágios e taxa de espera ao valor final cobrado', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 24, valorMotorista: 96 });

      await service.finalizar('corrida-1', 10, 20, 100, 5, 3);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 108, pedagios: 5, taxaEspera: 3,
      }));
      expect(mockBillingService.calculateCommission).toHaveBeenCalledWith('tenant-A', 108);
    });
  });

  describe('avaliarComoMotorista — Estado 10 (avaliação do passageiro)', () => {
    beforeEach(() => {
      mockPassageirosRepo.manager.query.mockResolvedValue(undefined);
    });

    it('registra nota e comentário e recalcula a média do passageiro', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      const corrida = makeCorrida(CorridaStatus.FINALIZADA, { motoristaId: 'motorista-1', ratingPassageiro: null as any });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, ratingPassageiro: 5 });

      const result = await service.avaliarComoMotorista('corrida-1', 'user-1', 5, 'Ótimo');

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', { ratingPassageiro: 5, comentarioPassageiro: 'Ótimo' });
      expect(mockPassageirosRepo.manager.query).toHaveBeenCalled();
      expect(result.ratingPassageiro).toBe(5);
    });

    it('lança BadRequestException para nota fora de 1–5', async () => {
      await expect(service.avaliarComoMotorista('corrida-1', 'user-1', 6)).rejects.toThrow(BadRequestException);
    });

    it('lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.avaliarComoMotorista('corrida-1', 'user-1', 5)).rejects.toThrow(ForbiddenException);
    });

    it('lança ForbiddenException quando a corrida não é do motorista logado', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, { motoristaId: 'outro-motorista' }));
      await expect(service.avaliarComoMotorista('corrida-1', 'user-1', 5)).rejects.toThrow(ForbiddenException);
    });

    it('lança BadRequestException quando a corrida ainda não foi finalizada', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1' }));
      await expect(service.avaliarComoMotorista('corrida-1', 'user-1', 5)).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException quando a corrida já foi avaliada', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, { motoristaId: 'motorista-1', ratingPassageiro: 4 as any }));
      await expect(service.avaliarComoMotorista('corrida-1', 'user-1', 5)).rejects.toThrow(BadRequestException);
    });
  });

  describe('cancelar', () => {
    const cancelableStatuses = [
      CorridaStatus.SOLICITADA,
      CorridaStatus.BUSCANDO_MOTORISTA,
      CorridaStatus.MOTORISTA_ACEITO,
      CorridaStatus.MOTORISTA_A_CAMINHO,
      CorridaStatus.MOTORISTA_CHEGOU,
    ];

    it.each(cancelableStatuses)('permite cancelar corrida com status %s', async (status) => {
      const corrida = makeCorrida(status);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });

      const result = await service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU);
      expect(result.status).toBe(CorridaStatus.CANCELADA);
    });

    it('lança BadRequestException ao cancelar corrida FINALIZADA', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA));
      await expect(service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU)).rejects.toThrow(BadRequestException);
    });

    it('Card 02 — emite ride.cancelled via EventsGateway ao cancelar com sucesso', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });

      await service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU, 'mudou de ideia');

      expect(mockEventsGateway.broadcastToRide).toHaveBeenCalledWith(
        'corrida-1', 'ride.cancelled', expect.objectContaining({ motivo: CancelamentoMotivo.PASSAGEIRO_CANCELOU, descricao: 'mudou de ideia' }),
      );
    });

    it('lança BadRequestException ao cancelar corrida já CANCELADA', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.CANCELADA));
      await expect(service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU)).rejects.toThrow(BadRequestException);
    });

    it('notifica o motorista já designado quando o passageiro cancela', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'motorista-1' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', fcmToken: 'token-1' });

      await service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU);
      await new Promise((resolve) => setImmediate(resolve)); // notificação é fire-and-forget (void ...catch())

      expect(mockNotificationsService.notifyRideCancelled).toHaveBeenCalledWith(
        'token-1', 'user-1', 'tenant-A', 'corrida-1', 'Passageiro',
      );
    });

    it('não notifica quando quem cancelou foi o próprio motorista', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'motorista-1' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', fcmToken: 'token-1' });

      await service.cancelar('corrida-1', CancelamentoMotivo.MOTORISTA_CANCELOU);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockNotificationsService.notifyRideCancelled).not.toHaveBeenCalled();
    });

    it('não notifica quando a corrida ainda não tinha motorista designado', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA); // motoristaId null por padrão
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });

      await service.cancelar('corrida-1', CancelamentoMotivo.TEMPO_ESGOTADO);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockNotificationsService.notifyRideCancelled).not.toHaveBeenCalled();
    });
  });

  describe('Menu do Motorista — Histórico (findOneComoMotorista/findMinhas/resumo-periodo)', () => {
    it('findOneComoMotorista devolve a corrida quando ela pertence ao motorista logado', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, { motoristaId: 'motorista-1' }));

      const result = await service.findOneComoMotorista('corrida-1', 'user-1');
      expect(result.motoristaId).toBe('motorista-1');
    });

    it('findOneComoMotorista lança ForbiddenException quando a corrida é de outro motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, { motoristaId: 'outro-motorista' }));

      await expect(service.findOneComoMotorista('corrida-1', 'user-1')).rejects.toThrow(ForbiddenException);
    });

    it('findOneComoMotorista lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.findOneComoMotorista('corrida-1', 'user-1')).rejects.toThrow(ForbiddenException);
    });

    it('findMinhas força motoristaId e tenantId ao motorista logado, ignorando qualquer valor de fora', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', tenantId: 'tenant-A' });

      await service.findMinhas('user-1', { status: CorridaStatus.FINALIZADA }, 2, 10);

      expect(mockOcupadosQB.where).toHaveBeenCalledWith('c.tenant_id = :tenantId', { tenantId: 'tenant-A' });
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.motorista_id = :motoristaId', { motoristaId: 'motorista-1' });
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.status = :status', { status: CorridaStatus.FINALIZADA });
    });

    it('findMinhas aplica categoria, intervalo de data e busca textual', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', tenantId: 'tenant-A' });

      await service.findMinhas('user-1', {
        categoriaId: 'cat-1',
        dataInicial: '2026-01-01T00:00:00.000Z',
        dataFinal: '2026-01-31T00:00:00.000Z',
        search: 'Carlos',
      }, 1, 20);

      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.categoria_id = :categoriaId', { categoriaId: 'cat-1' });
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith(
        'COALESCE(c.finalizado_at, c.cancelado_at, c.created_at) >= :desde',
        { desde: new Date('2026-01-01T00:00:00.000Z') },
      );
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith(
        'COALESCE(c.finalizado_at, c.cancelado_at, c.created_at) <= :ate',
        { ate: new Date('2026-01-31T00:00:00.000Z') },
      );
      // Termo de busca (Brackets) — verifica que uma cláusula extra foi anexada.
      expect(mockOcupadosQB.andWhere.mock.calls.some(([arg]: any[]) => typeof arg === 'object')).toBe(true);
    });

    it('findMinhas lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.findMinhas('user-1', {})).rejects.toThrow(ForbiddenException);
    });

    it('getResumoFiltradoComoMotorista agrega corridas/ganho/km do conjunto filtrado e soma tempo online real', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockOcupadosQB.getRawOne.mockResolvedValue({ corridas: '3', ganho: '150.50', km: '42.30' });
      mockMotoristasService.somaTempoOnline.mockResolvedValue(180);

      const result = await service.getResumoFiltradoComoMotorista('user-1', { periodo: 'hoje' });

      expect(result).toEqual({ corridas: 3, ganho: 150.5, km: 42.3, tempoOnlineMinutos: 180 });
      expect(mockOcupadosQB.where).toHaveBeenCalledWith('c.tenant_id = :tenantId', { tenantId: 'tenant-A' });
      expect(mockMotoristasService.somaTempoOnline).toHaveBeenCalledWith('motorista-1', expect.any(Date), undefined);
    });

    it('getResumoFiltradoComoMotorista lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.getResumoFiltradoComoMotorista('user-1', {})).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Menu do Motorista — Ganhos (getResumoGanhos)', () => {
    it('getResumoGanhosComoMotorista resolve o motorista pelo JWT e devolve o dashboard completo', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockOcupadosQB.getRawOne.mockResolvedValue({ corridas: '4', ganho: '320.00', km: '55.5' });
      mockOcupadosQB.getRawMany.mockResolvedValue([{ categoriaId: 'cat-1', total: '320.00', corridas: '4' }]);
      mockServiceCategoriesRepo.find.mockResolvedValue([{ id: 'cat-1', name: 'TechConfort' }]);

      const result = await service.getResumoGanhosComoMotorista('user-1', 'week');

      expect(result.period).toBe('week');
      expect(result.total).toBe(320);
      expect(result.corridas).toBe(4);
      expect(result.ticketMedio).toBe(80);
      expect(result.km).toBe(55.5);
      expect(result.porCategoria).toEqual([{ categoriaId: 'cat-1', nome: 'TechConfort', total: 320, corridas: 4, pct: 100 }]);
      expect(result.porServico).toEqual([]);
      expect(result.series).toHaveLength(7);
      expect(result.comparativoSemana).toEqual({ atual: 320, anterior: 320 });
    });

    it('getResumoGanhosComoMotorista lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.getResumoGanhosComoMotorista('user-1')).rejects.toThrow(ForbiddenException);
    });

    it('getResumoGanhosMotorista (admin) nega acesso a motorista de outro tenant', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A' });
      await expect(service.getResumoGanhosMotorista('motorista-1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    it('getResumoGanhosMotorista lança NotFoundException quando o motorista não existe', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.getResumoGanhosMotorista('motorista-x', tenantAdmin)).rejects.toThrow(NotFoundException);
    });

    it('período "today" monta 24 buckets horários na série', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockOcupadosQB.getRawOne.mockResolvedValue({ corridas: '0', ganho: '0', km: '0' });

      const result = await service.getResumoGanhosComoMotorista('user-1', 'today');

      expect(result.series).toHaveLength(24);
      expect(result.series[0]).toEqual({ label: '0h', value: 0 });
    });

    it('período "month" monta 5 buckets semanais na série', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockOcupadosQB.getRawOne.mockResolvedValue({ corridas: '0', ganho: '0', km: '0' });

      const result = await service.getResumoGanhosComoMotorista('user-1', 'month');

      expect(result.series).toHaveLength(5);
      expect(result.series[0]).toEqual({ label: 'Sem 1', value: 0 });
    });
  });

  describe('paradas — dinâmica real (sub-estado de EM_ANDAMENTO)', () => {
    const corridaComParadas = (overrides: Partial<Corrida> = {}) => makeCorrida(CorridaStatus.EM_ANDAMENTO, {
      paradas: [
        { endereco: 'Padaria', lat: -21.13, lng: -48.97 },
        { endereco: 'Farmácia', lat: -21.14, lng: -48.98 },
      ],
      ...overrides,
    } as Partial<Corrida>);

    it('chegarNaParada seta chegadaAt e audita STOP_ARRIVED', async () => {
      const corrida = corridaComParadas();
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce(corrida);

      await service.chegarNaParada('corrida-1', 0);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', {
        paradas: expect.arrayContaining([expect.objectContaining({ endereco: 'Padaria', chegadaAt: expect.any(String) })]),
      });
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'STOP_ARRIVED', metadata: { paradaIndex: 0 } }));
    });

    it('rejeita concluirParada sem chegadaAt marcado antes', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(corridaComParadas());
      await expect(service.concluirParada('corrida-1', 0)).rejects.toThrow(BadRequestException);
    });

    it('concluirParada seta concluidaAt e audita STOP_COMPLETED', async () => {
      const corrida = corridaComParadas({
        paradas: [
          { endereco: 'Padaria', lat: -21.13, lng: -48.97, chegadaAt: new Date().toISOString() },
          { endereco: 'Farmácia', lat: -21.14, lng: -48.98 },
        ],
      } as Partial<Corrida>);
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce(corrida);

      await service.concluirParada('corrida-1', 0);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', {
        paradas: expect.arrayContaining([expect.objectContaining({ endereco: 'Padaria', concluidaAt: expect.any(String) })]),
      });
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'STOP_COMPLETED', metadata: { paradaIndex: 0 } }));
    });

    it('rejeita pular pra parada 1 sem concluir a parada 0 antes (ordem sequencial)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(corridaComParadas());
      await expect(service.chegarNaParada('corrida-1', 1)).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao chegar/concluir parada fora do status EM_ANDAMENTO', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { paradas: [{ endereco: 'Padaria', lat: -21.13, lng: -48.97 }] } as Partial<Corrida>));
      await expect(service.chegarNaParada('corrida-1', 0)).rejects.toThrow(BadRequestException);
    });

    it('finalizar rejeita corrida com parada pendente (não concluída)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(corridaComParadas());
      await expect(service.finalizar('corrida-1', 5, 10, 30)).rejects.toThrow(BadRequestException);
    });
  });

  describe('atualizarStatus — máquina de estados (RN-QA-007)', () => {
    it('permite SOLICITADA → BUSCANDO_MOTORISTA', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.BUSCANDO_MOTORISTA });

      const result = await service.atualizarStatus('corrida-1', CorridaStatus.BUSCANDO_MOTORISTA, tenantAdmin);
      expect(result.status).toBe(CorridaStatus.BUSCANDO_MOTORISTA);
    });

    it('permite MOTORISTA_ACEITO → MOTORISTA_A_CAMINHO', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_A_CAMINHO });

      const result = await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, tenantAdmin);
      expect(result.status).toBe(CorridaStatus.MOTORISTA_A_CAMINHO);
    });

    it('lança BadRequestException ao tentar pular etapas (SOLICITADA → FINALIZADA)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.FINALIZADA, tenantAdmin),
      ).rejects.toThrow(BadRequestException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('lança BadRequestException para MOTORISTA_ACEITO/EM_ANDAMENTO/CANCELADA (devem usar endpoint dedicado)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_ACEITO, tenantAdmin),
      ).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao tentar retroceder o status', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_CHEGOU));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, tenantAdmin),
      ).rejects.toThrow(BadRequestException);
    });

    it('lança ForbiddenException quando a corrida pertence a outro tenant', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.BUSCANDO_MOTORISTA, otherTenantAdmin),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN sem tenantId consegue atualizar corrida de qualquer tenant', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.BUSCANDO_MOTORISTA });

      const result = await service.atualizarStatus('corrida-1', CorridaStatus.BUSCANDO_MOTORISTA, masterAdmin);
      expect(result.status).toBe(CorridaStatus.BUSCANDO_MOTORISTA);
    });

    it('Estado 04 — MOTORISTA_A_CAMINHO → MOTORISTA_CHEGOU persiste chegada/espera e emite DRIVER_ARRIVED + WAITING_PASSENGER', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_A_CAMINHO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_CHEGOU });

      await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_CHEGOU, tenantAdmin, -21.14, -48.98);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        status: CorridaStatus.MOTORISTA_CHEGOU,
        arrivedAt: expect.any(Date),
        arrivedLat: -21.14,
        arrivedLng: -48.98,
        waitingStartedAt: expect.any(Date),
      }));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'DRIVER_ARRIVED', latitude: -21.14, longitude: -48.98 }));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'WAITING_PASSENGER' }));
    });

    it('Split 2 — notifica o passageiro (push) quando o motorista chega', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_A_CAMINHO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_CHEGOU });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', fcmToken: 'token-pass-1' });

      await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_CHEGOU, tenantAdmin, -21.14, -48.98);
      await new Promise((resolve) => setImmediate(resolve)); // notificarPassageiroChegada roda em background (void)

      expect(mockNotificationsService.notifyDriverArrived).toHaveBeenCalledWith('token-pass-1', 'pass-1', 'tenant-A', 'corrida-1');
    });

    it('Estado 03 — MOTORISTA_ACEITO → MOTORISTA_A_CAMINHO emite DRIVER_EN_ROUTE', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_A_CAMINHO });

      await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, tenantAdmin);

      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'DRIVER_EN_ROUTE' }));
    });
  });

  describe('findOne — isolamento multi-tenant (RN-QA-006)', () => {
    it('lança NotFoundException quando corrida não existe', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('inexistente')).rejects.toThrow(NotFoundException);
    });

    it('sem requester (chamada interna), devolve o registro sem checar tenant', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA));
      await expect(service.findOne('corrida-1')).resolves.toBeDefined();
    });

    // P7 (hardening — certificação nacional): achado CRÍTICO real por teste de
    // isolamento multi-tenant contra a API viva — GET /corridas/:id era IDOR
    // direto, um TENANT_ADMIN de qualquer franquia lia qualquer corrida alheia.
    it('nega acesso a corrida de outro tenant quando requester é passado', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A' }));
      await expect(service.findOne('corrida-1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    it('permite acesso à própria corrida do tenant', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A' }));
      await expect(service.findOne('corrida-1', tenantAdmin)).resolves.toBeDefined();
    });

    it('MASTER_ADMIN acessa corrida de qualquer tenant', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-B' }));
      await expect(service.findOne('corrida-1', masterAdmin)).resolves.toBeDefined();
    });
  });

  describe('findAll — isolamento multi-tenant (RN-QA-006)', () => {
    // P7 (hardening — certificação nacional): achado CRÍTICO real — findAll
    // não recebia requester nenhum, tenantId vinha 100% do cliente via query.
    it('TENANT_ADMIN é restrito ao próprio tenant mesmo pedindo outro na query', async () => {
      await service.findAll(otherTenantAdmin, 'tenant-A');
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.tenant_id = :tenantId', { tenantId: 'tenant-B' });
    });

    it('MASTER_ADMIN usa o tenantId da query livremente', async () => {
      await service.findAll(masterAdmin, 'tenant-A');
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.tenant_id = :tenantId', { tenantId: 'tenant-A' });
    });

    it('sem requester (chamada interna pré-escopada), usa o tenantId recebido como final', async () => {
      await service.findAll(undefined, 'tenant-A');
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.tenant_id = :tenantId', { tenantId: 'tenant-A' });
    });

    // P7 (hardening — achado real ao ligar o Histórico do Passageiro): sem
    // isso, um PASSENGER autenticado lia o histórico de QUALQUER outro
    // passageiro do mesmo tenant passando o passageiroId dele na query.
    it('PASSENGER é restrito ao próprio passageiroId mesmo pedindo outro na query', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-own', tenantId: 'tenant-A' });
      const passengerRequester = { tenantId: 'tenant-A', role: Role.PASSENGER, sub: 'user-passenger-1' };
      await service.findAll(passengerRequester, undefined, 'pass-outro-passageiro');
      expect(mockPassageirosRepo.findOne).toHaveBeenCalledWith({ where: { userId: 'user-passenger-1' } });
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.passageiro_id = :passageiroId', { passageiroId: 'pass-own' });
    });

    it('PASSENGER sem registro de passageiro correspondente não vê nenhuma corrida', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue(null);
      const passengerRequester = { tenantId: 'tenant-A', role: Role.PASSENGER, sub: 'user-sem-passageiro' };
      await service.findAll(passengerRequester);
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.passageiro_id = :passageiroId', { passageiroId: '__nenhum__' });
    });
  });

  describe('Histórico do Passageiro — findMinhasComoPassageiro/getResumoFiltradoComoPassageiro', () => {
    const passageiro = { id: 'pass-1', userId: 'user-passenger-1', tenantId: 'tenant-A' };

    beforeEach(() => {
      mockPassageirosRepo.findOne.mockResolvedValue(passageiro);
    });

    it('rejeita usuário autenticado sem passageiro correspondente', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue(null);
      await expect(service.findMinhasComoPassageiro('user-x', {}, 1, 20)).rejects.toThrow(ForbiddenException);
    });

    it('escopa a query pelo tenant/passageiro resolvidos do JWT, exclui ocultadas e enriquece o resultado', async () => {
      mockOcupadosQB.getCount.mockResolvedValueOnce(1);
      mockOcupadosQB.getMany.mockResolvedValueOnce([makeCorrida(CorridaStatus.FINALIZADA, { motoristaId: 'mot-1' })]);
      mockMotoristasRepo.find.mockResolvedValueOnce([{ id: 'mot-1', name: 'João Motorista' }]);

      const result = await service.findMinhasComoPassageiro('user-passenger-1', {}, 1, 20);

      expect(mockOcupadosQB.where).toHaveBeenCalledWith('c.tenant_id = :tenantId', { tenantId: 'tenant-A' });
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.passageiro_id = :passageiroId', { passageiroId: 'pass-1' });
      expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.hidden_by_passenger_at IS NULL');
      expect(result.data[0].motoristaNome).toBe('João Motorista');
      expect(result.data[0].avaliadoPeloPassageiro).toBe(false);
      expect(result.meta.total).toBe(1);
    });

    it('marca avaliadoPeloPassageiro=true quando já existe rating do passageiro pra essa corrida', async () => {
      mockOcupadosQB.getCount.mockResolvedValueOnce(1);
      mockOcupadosQB.getMany.mockResolvedValueOnce([makeCorrida(CorridaStatus.FINALIZADA, { id: 'corrida-avaliada', motoristaId: 'mot-1' })]);
      mockMotoristasRepo.find.mockResolvedValueOnce([{ id: 'mot-1', name: 'João Motorista' }]);
      mockRatingsRepo.find.mockResolvedValueOnce([{ rideId: 'corrida-avaliada' }]);

      const result = await service.findMinhasComoPassageiro('user-passenger-1', {}, 1, 20);
      expect(result.data[0].avaliadoPeloPassageiro).toBe(true);
    });

    it('resumo soma valor_total (não valor_motorista) e não expõe tempoOnlineMinutos', async () => {
      mockOcupadosQB.getRawOne.mockResolvedValueOnce({ corridas: '3', valorGasto: '150.00', km: '42.5' });
      const resumo = await service.getResumoFiltradoComoPassageiro('user-passenger-1', {});
      expect(resumo).toEqual({ corridas: 3, valorGasto: 150, km: 42.5 });
      expect((resumo as any).tempoOnlineMinutos).toBeUndefined();
    });

    describe('ocultarComoPassageiro — "excluir do histórico" (soft-hide)', () => {
      it('rejeita corrida inexistente', async () => {
        mockCorridasRepo.findOne.mockResolvedValueOnce(null);
        await expect(service.ocultarComoPassageiro('user-passenger-1', 'corrida-x')).rejects.toThrow(NotFoundException);
      });

      it('rejeita corrida que não pertence ao passageiro autenticado', async () => {
        mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.FINALIZADA, { passageiroId: 'outro-passageiro' }));
        await expect(service.ocultarComoPassageiro('user-passenger-1', 'corrida-1')).rejects.toThrow(ForbiddenException);
        expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      });

      it('marca hiddenByPassengerAt sem apagar o registro real', async () => {
        mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.FINALIZADA, { passageiroId: 'pass-1' }));
        await service.ocultarComoPassageiro('user-passenger-1', 'corrida-1');
        expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', { hiddenByPassengerAt: expect.any(Date) });
      });
    });
  });
});
