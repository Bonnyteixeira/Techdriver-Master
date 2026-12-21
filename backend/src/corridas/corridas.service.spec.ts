import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { CorridasService } from './corridas.service';
import { TenantReadinessService } from '../tenants/tenant-readiness.service';
import { CotacaoService } from './cotacao/cotacao.service';
import { RotaEstimativaService, estimativaLinhaReta } from './cotacao/rota-estimativa.service';
import { DISPATCH_FOLLOWUP_QUEUE } from '../queue/queue.module';
import { Corrida, CorridaStatus, CancelamentoMotivo, PagamentoMetodo, PagamentoStatus } from './entities/corrida.entity';
import { CorridaMensagem, CorridaMensagemTexto } from './entities/corrida-mensagem.entity';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { User } from '../users/entities/user.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { SettlementOutbox } from './entities/settlement-outbox.entity';
import { IdempotencyKey } from '../payments/entities/idempotency-key.entity';
import { EmailService } from '../email/email.service';
import { ReciboCorridaService } from './recibo-corrida.service';
import { ProgressaoService } from '../progressao/progressao.service';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { CategoryPricingEngine } from '../pricing-engine/category-pricing.engine';
import { isCustomServiceCompativelComCategoria } from '../custom-services/custom-service-compatibility';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { TenantsService } from '../tenants/tenants.service';
import { Role } from '../roles/roles.enum';
import { DispatchService } from '../dispatch/dispatch.service';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { GeofenceRulesService } from '../geofences/geofence-rules.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TrackingService } from '../tracking/tracking.service';
import { EventsGateway } from '../events/events.gateway';
import { RideEventsService } from '../ride-events/ride-events.service';
import { WalletsService } from '../wallets/wallets.service';
import { OperationalRulesService } from '../operational-rules/operational-rules.service';
import { SettingsService } from '../settings/settings.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PaymentsService } from '../payments/payments.service';
import { MetodosCorridaService } from '../payment-providers/metodos-corrida.service';
import { PaymentStatus as GwStatus, ReferenciaPagamento } from '../payments/entities/payment.entity';
import { MarketingService } from '../marketing/marketing.service';
import { Rating } from '../ratings/entities/rating.entity';
import { CuponsService } from '../cupons/cupons.service';
import { SecurityRiskArea } from '../security/entities/security-risk-area.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MetricsService } from '../observability/metrics.service';
import { StorageService } from '../storage/storage.service';
import * as chatAttachment from '../common/validators/safe-chat-attachment.util';
import { contextoRls, executarComContexto } from '../common/rls/rls-context';

jest.mock('../common/validators/safe-chat-attachment.util');
const mockValidateChatAttachment = chatAttachment.validateChatAttachment as jest.Mock;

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
  // P0-20 — erro de PIN conta tentativa por corrida (increment atômico).
  increment: jest.fn().mockResolvedValue({ affected: 1 }),
  createQueryBuilder: jest.fn().mockReturnValue(mockOcupadosQB),
  manager: { query: jest.fn(), transaction: jest.fn() } as any,
};

// TD-M16: create() envolve a checagem de corrida duplicada + insert numa
// transação. O repo de Corrida dentro da transação reusa create/save do
// mockCorridasRepo (os testes fazem asserções neles) mas tem seu próprio
// findOne — que por padrão devolve `null` (nenhuma corrida ativa do passageiro).
const mockCorridaTxFindOne = jest.fn().mockResolvedValue(null);
// RN-054 — aceitar() pega um advisory lock por motorista dentro da transação.
const mockTxQuery = jest.fn().mockResolvedValue([]);
// Missão Enterprise Gold (achado L — Outbox) — finalizar() também abre uma
// transação (Corrida + SettlementOutbox). Default "feliz": cria/salva um
// evento de outbox com id fixo, pra nenhum teste pré-existente de finalizar()
// (que não faz asserção sobre o outbox) quebrar por causa de um `undefined`.
const mockIdempotencyKeysRepo = { findOne: jest.fn().mockResolvedValue(null), save: jest.fn(), create: jest.fn((v: any) => v) };
const mockSettlementOutboxRepo = {
  create: jest.fn((v: any) => v),
  save: jest.fn(async (v: any) => ({ id: 'outbox-1', ...v })),
  update: jest.fn().mockResolvedValue({ affected: 1 }),
  manager: { query: jest.fn().mockResolvedValue([[], 0]) },
};
mockCorridasRepo.manager.transaction.mockImplementation(async (cb: any) => cb({
  query: mockTxQuery,
  getRepository: (entity: any) => {
    if (entity?.name === 'Passageiro') return mockPassageirosRepo;
    if (entity?.name === 'Motorista') return mockMotoristasRepo;
    if (entity?.name === 'SettlementOutbox') return mockSettlementOutboxRepo;
    if (entity?.name === 'IdempotencyKey') return mockIdempotencyKeysRepo;
    return { ...mockCorridasRepo, findOne: mockCorridaTxFindOne };
  },
}));

const mockMotoristasRepo = { findOne: jest.fn(), find: jest.fn(), increment: jest.fn(), update: jest.fn() };
const mockUsersRepo = { find: jest.fn() };
// RN-036 — prontidão do tenant na criação de corrida.
const mockTenantReadiness = { assertPronto: jest.fn().mockResolvedValue(undefined) };
const mockPassageirosRepo = { findOne: jest.fn(), find: jest.fn(), increment: jest.fn(), update: jest.fn(), manager: { query: jest.fn() } };
const mockVeiculosRepo = { findOne: jest.fn() };
const mockServiceCategoriesRepo = { findOne: jest.fn(), find: jest.fn() };
const mockCustomServicesRepo = { find: jest.fn() };
const mockCorridaMensagensRepo = { create: jest.fn((v) => v), save: jest.fn((v) => Promise.resolve({ id: 'msg-1', ...v })) };
const mockRatingsRepo = { find: jest.fn().mockResolvedValue([]) };
const mockEmailService   = { corridaFinalizada: jest.fn() };
const mockReciboService  = { enviarAoFinalizar: jest.fn().mockResolvedValue(undefined) };
const mockPricingService = { calculateFare: jest.fn() };
// CAT-04 — o cálculo de tarifa agora passa por CategoryPricingEngine. Este
// mock reimplementa a MESMA conta (idêntica à engine real) usando os mocks de
// PricingRules/DynamicFares/CustomServices já presentes no teste, pra as
// asserções financeiras existentes continuarem válidas.
const mockPricingEngine = {
  computeFare: jest.fn(async ({ tenantId, distanceKm, timeMin, category, serviceOptionIds }: any) => {
    const encontrados = serviceOptionIds?.length ? await mockCustomServicesRepo.find() : [];
    const servicosSolicitados = (encontrados as any[]).filter((s) =>
      isCustomServiceCompativelComCategoria(s, category?.id ?? null),
    );
    const totalServicos = +servicosSolicitados
      .reduce((a: number, s: any) => a + Number(s.config?.precificacao?.valor ?? 0), 0)
      .toFixed(2);
    // RN-044 — categoria precificada primeiro; PricingRule só sem preço próprio.
    const precificada = !!category && [category.baseFare, category.pricePerKm, category.pricePerMinute, category.minimumFare]
      .some((v: unknown) => (Number(v) || 0) > 0);
    const ruleFare = precificada ? null : await mockPricingService.calculateFare(tenantId, distanceKm, timeMin);
    let tarifaBase = 0;
    if (precificada)
      tarifaBase = +Math.max(
        Number(category.baseFare || 0) + distanceKm * Number(category.pricePerKm || 0) + timeMin * Number(category.pricePerMinute || 0),
        Number(category.minimumFare || 0),
      ).toFixed(2);
    else if (ruleFare != null) tarifaBase = ruleFare;
    const pct = await mockDynamicFaresService.calcularAcrescimoTotal(tenantId, new Date(), category?.id ?? null);
    const fixo = (mockDynamicFaresService.__fixo as number | undefined) ?? 0;
    const taxasAdicionais = +((tarifaBase * (pct / 100)) + fixo).toFixed(2);
    return {
      tarifaBase,
      acrescimoPercentual: pct,
      acrescimoFixo: fixo,
      taxasAdicionais,
      totalServicos,
      total: +(tarifaBase + taxasAdicionais + totalServicos).toFixed(2),
      servicosSolicitados,
      breakdown: { fonte: precificada ? 'CATEGORY' : ruleFare != null ? 'PRICING_RULE' : 'NONE', baseFare: 0, distanceCharge: 0, timeCharge: 0, minimumApplied: false },
    };
  }),
};
const mockBillingService = { calculateCommission: jest.fn(), calculateCommissionForDriver: jest.fn(), calcularComissaoNoFechamento: jest.fn() };
// Progressão — desconto de comissão do nível (0 por padrão: não altera os demais testes).
const mockProgressao = { descontoComissao: jest.fn().mockResolvedValue({ descontoPp: 0, nivel: null }) };
const mockTenantsService = { findByIds: jest.fn().mockResolvedValue([]) };
const mockDispatchService = { resolve: jest.fn(), getGerais: jest.fn(), resolveEffectiveDispatchConfig: jest.fn() };
const mockDispatchFollowUpQueue = { add: jest.fn().mockResolvedValue({}) };
const mockDynamicFaresService: any = {
  calcularAcrescimoTotal: jest.fn(),
  __fixo: 0,
  calcular: jest.fn(async (p: any) => ({
    percentual: await mockDynamicFaresService.calcularAcrescimoTotal(p.tenantId, p.at ?? new Date(), p.categoriaId ?? null),
    fixo: mockDynamicFaresService.__fixo ?? 0, regrasCarregadas: 0, regrasAplicadas: 0, modo: 'SOMA',
  })),
};
const mockNotificationsService = {
  notifyRideAccepted: jest.fn(),
  notifyDriverArrived: jest.fn(),
  notifyDriverEnRoute: jest.fn().mockResolvedValue(undefined),
  notifyRideStarted: jest.fn(),
  notifyRideFinished: jest.fn(),
  notifyRideCancelled: jest.fn(),
  notifyRideRedispatched: jest.fn().mockResolvedValue(undefined),
  notifyEarnings: jest.fn(),
  notifyNewRideOffer: jest.fn(),
  notifyNoDriverFound: jest.fn(),
  create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
};
const mockTrackingService = { getDriverPositions: jest.fn() };
const mockEventsGateway = { broadcastToRide: jest.fn(), notifyUser: jest.fn() };
const mockRideEventsService = { registrar: jest.fn().mockResolvedValue(undefined), listByRide: jest.fn().mockResolvedValue([]) };
const mockWalletsService = {
  creditSettlement: jest.fn().mockResolvedValue(null), registrarRoyalty: jest.fn().mockResolvedValue(null),
  debitarComissaoCorridaDinheiro: jest.fn().mockResolvedValue(null),
  liberarSaldoInterno: jest.fn().mockResolvedValue(undefined),
  capturarReservaCorrida: jest.fn().mockResolvedValue(null),
  reverseSettlement: jest.fn().mockResolvedValue(null),
  // Missão Enterprise Gold (achado C2 — aplicarMulta)
  debitarSaldoInterno: jest.fn().mockResolvedValue(0),
};
const mockOperationalRulesService = { resolve: jest.fn().mockResolvedValue({ percentualFranquia: 15, percentualMatriz: 5, modeloOperacao: 'PERCENTUAL' }) };
const mockSettingsService = { findAll: jest.fn().mockResolvedValue({}) };
const mockMotoristasService = { somaTempoOnline: jest.fn().mockResolvedValue(0) };
const mockPaymentsService = {
  create: jest.fn(), reverterPorCancelamentoCorrida: jest.fn(), reconcileForFinalizedRide: jest.fn().mockResolvedValue(undefined),
  cobrarCartaoCorrida: jest.fn(), pixPendenteDoPassageiro: jest.fn().mockResolvedValue(null), novaTentativaCorrida: jest.fn(), findByRideId: jest.fn().mockResolvedValue(null),
};
// RN-045 — por padrão todo método está disponível (o caminho comum não muda).
const mockMetodosCorrida = { assertMetodoDisponivel: jest.fn().mockResolvedValue(undefined) };
const mockMarketingService = {
  aplicarCashbackSeElegivel: jest.fn().mockResolvedValue(undefined),
  avaliarBonusMotoristaSeElegivel: jest.fn().mockResolvedValue(undefined),
  avaliarFidelidadeSeElegivel: jest.fn().mockResolvedValue(undefined),
  avaliarAutoPromocoesRideTrigger: jest.fn().mockResolvedValue(undefined),
};
const mockGeofenceRulesService = {
  assertPermitido: jest.fn().mockResolvedValue(undefined),
  assertCobertura: jest.fn().mockResolvedValue('NAO_CONFIGURADA'),
  cobertura: jest.fn().mockResolvedValue('NAO_CONFIGURADA'),
  cercaBloqueadora: jest.fn().mockResolvedValue(null),
  invalidar: jest.fn(),
};
const mockCuponsService = {
  validarParaCorrida: jest.fn().mockResolvedValue({ valido: false, desconto: 0, mensagem: 'Cupom não encontrado' }),
  registrarUsoAtomico: jest.fn().mockResolvedValue({ aplicado: false, motivo: 'não usado neste teste' }),
};
// GATE FINAL (Zero Ressalvas) — sem nenhuma área de risco cadastrada por
// padrão: zero regressão no caminho comum (toda a suíte pré-existente não
// conhece o conceito de área de risco).
const mockRiskAreaRepo = { find: jest.fn().mockResolvedValue([]) };
const mockAuditLogsService = { log: jest.fn().mockResolvedValue(undefined) };
const mockMetricsService = { startDispatchResolve: jest.fn(() => jest.fn()), observeDispatchConvocados: jest.fn(), incDispatchWaveExpanded: jest.fn(), incDispatchAutoCancelled: jest.fn() };
// Missão Enterprise Gold Final (achado M) — StorageService só é chamado por
// create() quando algum item de `dto.anexos` é uma data: URL (ver
// CorridasService.create); os testes existentes nunca mandam anexos, então
// o mock nunca precisa resolver de verdade.
const mockStorageService = { upload: jest.fn() };
// RN-041/RN-042 (Etapa 3) — cotação travada e rota da estimativa. Por padrão
// nenhuma cotação (fluxos pré-existentes) e rota pelo fallback documentado.
const mockCotacoes = { resolverParaCriacao: jest.fn().mockResolvedValue(null), consumir: jest.fn().mockResolvedValue(undefined), daCorrida: jest.fn().mockResolvedValue(null) };
const mockRotaEstimativa = { calcular: jest.fn() };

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
        { provide: getRepositoryToken(SecurityRiskArea), useValue: mockRiskAreaRepo },
        { provide: getRepositoryToken(SettlementOutbox), useValue: mockSettlementOutboxRepo },
        { provide: getRepositoryToken(IdempotencyKey), useValue: mockIdempotencyKeysRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: EmailService, useValue: mockEmailService },
        { provide: ReciboCorridaService, useValue: mockReciboService },
        { provide: PricingRulesService, useValue: mockPricingService },
        { provide: CategoryPricingEngine, useValue: mockPricingEngine },
        { provide: BillingPlansService, useValue: mockBillingService },
        { provide: ProgressaoService, useValue: mockProgressao },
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
        { provide: CuponsService, useValue: mockCuponsService },
        { provide: GeofenceRulesService, useValue: mockGeofenceRulesService },
        { provide: getQueueToken(DISPATCH_FOLLOWUP_QUEUE), useValue: mockDispatchFollowUpQueue },
        { provide: MetricsService, useValue: mockMetricsService },
        { provide: StorageService, useValue: mockStorageService },
        { provide: TenantReadinessService, useValue: mockTenantReadiness },
        { provide: CotacaoService, useValue: mockCotacoes },
        { provide: RotaEstimativaService, useValue: mockRotaEstimativa },
        { provide: MetodosCorridaService, useValue: mockMetodosCorrida },
      ],
    }).compile();

    service = module.get<CorridasService>(CorridasService);
    jest.clearAllMocks();
    // TD-M16: re-arma a transação fake e o findOne de "corrida ativa" (null).
    mockCorridaTxFindOne.mockResolvedValue(null);
    mockCotacoes.resolverParaCriacao.mockResolvedValue(null);
    mockCotacoes.consumir.mockResolvedValue(undefined);
    mockCotacoes.daCorrida.mockResolvedValue(null);
    mockRotaEstimativa.calcular.mockImplementation(async (_t: string, pontos: any[]) => estimativaLinhaReta(pontos));
    mockCorridasRepo.manager.transaction.mockImplementation(async (cb: any) => cb({
      query: mockTxQuery,
      getRepository: (entity: any) => {
        if (entity?.name === 'Passageiro') return mockPassageirosRepo;
        if (entity?.name === 'Motorista') return mockMotoristasRepo;
        if (entity?.name === 'SettlementOutbox') return mockSettlementOutboxRepo;
        if (entity?.name === 'IdempotencyKey') return mockIdempotencyKeysRepo;
        return { ...mockCorridasRepo, findOne: mockCorridaTxFindOne };
      },
    }));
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
    mockDispatchService.resolve.mockResolvedValue({ metodo: 'PROXIMIDADE', algoritmoAplicado: 'PROXIMIDADE', convocados: [] });
    mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
    // Gate Enterprise: janelaAceiteSeg() passou a resolver a cascata
    // Categoria→Tenant→Rede via resolveEffectiveDispatchConfig() em vez de
    // ler getGerais() direto — este passthrough dinâmico deriva
    // tempoAceiteSeg do MESMO mock de getGerais (incl. os
    // mockResolvedValueOnce espalhados pela suíte), então nenhum dos testes
    // de janela/expiração precisou ser reescrito individualmente.
    mockDispatchService.resolveEffectiveDispatchConfig.mockImplementation(async (tenantId: string) => {
      const gerais = await mockDispatchService.getGerais(tenantId);
      return {
        metodo: 'PROXIMIDADE', tempoAceiteSeg: gerais?.tempoPadraoAceiteSeg ?? 15,
        raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1, tempoEntreExpansoesSeg: 10,
        expandirAutomatico: false, criterioFilaRotativa: 'MAIS_TEMPO_SEM_CORRIDA', origemCascata: 'TENANT',
      };
    });
    mockDispatchFollowUpQueue.add.mockResolvedValue({});
    mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0); // sem regra ativa por padrão
    mockVeiculosRepo.findOne.mockResolvedValue(null);
    mockServiceCategoriesRepo.find.mockResolvedValue([]);
    mockServiceCategoriesRepo.findOne.mockResolvedValue(null);
    mockCustomServicesRepo.find.mockResolvedValue([]);
    mockTrackingService.getDriverPositions.mockResolvedValue([]);
    mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 0, valorMotorista: 0 });
    // finalizar() e a oferta usam calculateCommissionForDriver — delega pro mesmo
    // mock de calculateCommission (t, valor), pra as asserções existentes valerem.
    mockBillingService.calculateCommissionForDriver.mockImplementation((t: string, _d: unknown, v: number) =>
      mockBillingService.calculateCommission(t, v),
    );
    // RN-065 — o fechamento usa calcularComissaoNoFechamento (plano em dia).
    mockBillingService.calcularComissaoNoFechamento.mockImplementation(async (a: any) => ({
      ...(await mockBillingService.calculateCommission(a.tenantId, a.valor)), emDia: true, motivo: 'PLANO',
    }));
    mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 20, percentualMatriz: 0, modeloOperacao: 'PERCENTUAL' });
    mockNotificationsService.notifyRideAccepted.mockResolvedValue(undefined);
    mockNotificationsService.notifyDriverArrived.mockResolvedValue(undefined);
    mockNotificationsService.notifyRideStarted.mockResolvedValue(undefined);
    mockNotificationsService.notifyRideFinished.mockResolvedValue(undefined);
    mockNotificationsService.notifyRideCancelled.mockResolvedValue(undefined);
    mockNotificationsService.notifyEarnings.mockResolvedValue(undefined);
    mockNotificationsService.notifyNewRideOffer.mockResolvedValue(undefined);
    mockNotificationsService.notifyNoDriverFound.mockResolvedValue(undefined);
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

    // TD-M16: passageiro não pode ter duas corridas em curso ao mesmo tempo.
    it('rejeita (409) quando o passageiro já tem uma corrida ativa', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      mockCorridaTxFindOne.mockResolvedValue({ id: 'corrida-ativa', status: CorridaStatus.EM_ANDAMENTO });
      await expect(service.create(dto)).rejects.toThrow(ConflictException);
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });

    it('P0-08: chama o Dispatch Engine e já entra em BUSCANDO_MOTORISTA (início da janela) mesmo sem convocado', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolve.mockResolvedValue({ metodo: 'PROXIMIDADE', convocados: [] });

      await service.create(dto);

      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
      // claim condicional (só a partir de SOLICITADA) grava o início do despacho no relógio do banco
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'new-1' }),
        expect.objectContaining({ status: CorridaStatus.BUSCANDO_MOTORISTA, despachoIniciadoAt: expect.any(Function), dispatchWave: 0 }),
      );
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'new-1', status: CorridaStatus.BUSCANDO_MOTORISTA }),
        expect.objectContaining({ metodoDespacho: 'PROXIMIDADE', motoristasConvocados: [] }),
      );
    });

    describe('EST-07 — AGUARDANDO_PAGAMENTO na pré-autorização do cartão', () => {
      const dtoCartao = {
        tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B',
        pagamentoMetodo: PagamentoMetodo.CARTAO_CREDITO,
      } as any;
      beforeEach(() => {
        const saved = { ...dtoCartao, id: 'new-1', status: CorridaStatus.SOLICITADA };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);
        jest.spyOn(service as any, 'valorEstimadoParaCobranca').mockResolvedValue(30);
        mockDispatchService.resolve.mockResolvedValue({ metodo: 'PROXIMIDADE', convocados: [] });
      });
      const statusDoClaim = (where: any) => (where?.status?._value ?? where?.status);

      it('entra em AGUARDANDO_PAGAMENTO antes de cobrar e só depois da aprovação vai para BUSCANDO_MOTORISTA', async () => {
        mockPaymentsService.cobrarCartaoCorrida.mockResolvedValueOnce({ situacao: 'GARANTIDO', payment: {} });

        await service.create(dtoCartao);

        const updates = mockCorridasRepo.update.mock.calls;
        const iAguardando = updates.findIndex(([, set]) => set?.status === CorridaStatus.AGUARDANDO_PAGAMENTO);
        const iBuscando = updates.findIndex(([, set]) => set?.status === CorridaStatus.BUSCANDO_MOTORISTA);
        expect(iAguardando).toBeGreaterThanOrEqual(0);
        expect(updates[iAguardando][0]).toEqual(expect.objectContaining({ id: 'new-1', status: CorridaStatus.SOLICITADA }));
        expect(mockCorridasRepo.update.mock.invocationCallOrder[iAguardando])
          .toBeLessThan(mockPaymentsService.cobrarCartaoCorrida.mock.invocationCallOrder[0]);
        expect(iBuscando).toBeGreaterThan(iAguardando);
        // o claim da busca aceita partir de AGUARDANDO_PAGAMENTO
        expect(statusDoClaim(updates[iBuscando][0])).toEqual(expect.arrayContaining([CorridaStatus.AGUARDANDO_PAGAMENTO]));
      });

      // Etapa 2 (P0-04 / F3-13): a recusa não cancela na hora — a corrida fica
      // em AGUARDANDO_PAGAMENTO com o pagamento RECUSADO, esperando nova
      // tentativa na mesma corrida; o worker cancela quando a janela vence.
      it('cartão recusado: fica em AGUARDANDO_PAGAMENTO com pagamento RECUSADO e nunca entra em BUSCANDO_MOTORISTA', async () => {
        mockPaymentsService.cobrarCartaoCorrida.mockResolvedValueOnce({ situacao: 'RECUSADO', motivo: 'saldo insuficiente', payment: {} });

        await service.create(dtoCartao);

        const sets = mockCorridasRepo.update.mock.calls.map(([, set]) => set?.status);
        expect(sets).toContain(CorridaStatus.AGUARDANDO_PAGAMENTO);
        expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', { pagamentoStatus: PagamentoStatus.RECUSADO });
        expect(sets).not.toContain(CorridaStatus.BUSCANDO_MOTORISTA);
        expect(mockDispatchService.resolve).not.toHaveBeenCalled();
      });

      it('F3-13 — nova tentativa com Pix a partir de AGUARDANDO_PAGAMENTO despacha com o pagamento PENDENTE (nunca APROVADO antes do gateway)', async () => {
        const recusada = { ...dtoCartao, id: 'new-1', status: CorridaStatus.AGUARDANDO_PAGAMENTO, pagamentoStatus: PagamentoStatus.RECUSADO };
        jest.spyOn(service as any, 'findOneComoPassageiro').mockResolvedValue(recusada);
        mockCorridasRepo.findOne.mockResolvedValue(recusada);
        mockPaymentsService.novaTentativaCorrida.mockResolvedValueOnce({ situacao: 'GARANTIDO', payment: {} });

        await service.novaTentativaPagamento('new-1', 'user-1', PagamentoMetodo.PIX);

        expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', { pagamentoStatus: PagamentoStatus.PENDENTE });
        expect(mockCorridasRepo.update).not.toHaveBeenCalledWith('new-1', { pagamentoStatus: PagamentoStatus.APROVADO });
        expect(mockCorridasRepo.update).toHaveBeenCalledWith(
          expect.objectContaining({ id: 'new-1' }),
          expect.objectContaining({ status: CorridaStatus.BUSCANDO_MOTORISTA }),
        );
      });

      it('confirmação assíncrona (webhook) despacha a corrida que está em AGUARDANDO_PAGAMENTO', async () => {
        mockCorridasRepo.findOne.mockResolvedValue({ ...dtoCartao, id: 'new-1', status: CorridaStatus.AGUARDANDO_PAGAMENTO, pagamentoStatus: PagamentoStatus.PENDENTE });

        await service.iniciarDespachoSeAprovado('new-1');

        expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', { pagamentoStatus: PagamentoStatus.APROVADO });
        expect(mockCorridasRepo.update).toHaveBeenCalledWith(
          expect.objectContaining({ id: 'new-1' }),
          expect.objectContaining({ status: CorridaStatus.BUSCANDO_MOTORISTA }),
        );
      });

      it('passageiro pode cancelar durante a pré-autorização', async () => {
        mockCorridasRepo.findOne.mockResolvedValue({ ...dtoCartao, id: 'new-1', status: CorridaStatus.AGUARDANDO_PAGAMENTO });

        await service.cancelar('new-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU);

        const [where, set] = mockCorridasRepo.update.mock.calls.find(([, s]) => s?.status === CorridaStatus.CANCELADA)!;
        expect(statusDoClaim(where)).toEqual(expect.arrayContaining([CorridaStatus.AGUARDANDO_PAGAMENTO]));
        expect(set).toEqual(expect.objectContaining({ cancelamentoMotivo: CancelamentoMotivo.PASSAGEIRO_CANCELOU }));
      });
    });

    it('P0-08: corrida cancelada antes do despacho não é ressuscitada (claim condicional sem efeito)', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });

      await service.create(dto);

      expect(mockDispatchService.resolve).not.toHaveBeenCalled();
      expect(mockDispatchFollowUpQueue.add).not.toHaveBeenCalled();
    });

    it('move para BUSCANDO_MOTORISTA e grava os convocados quando o Dispatch Engine encontra candidatos', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolve.mockResolvedValue({ metodo: 'OFERTA_ABERTA', convocados: ['driver-1', 'driver-2'] });

      await service.create(dto);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'new-1', status: CorridaStatus.BUSCANDO_MOTORISTA }),
        expect.objectContaining({
          metodoDespacho: 'OFERTA_ABERTA', motoristasConvocados: ['driver-1', 'driver-2'],
          // RN-053 — cada convocado ganha o próprio timer de oferta
          ofertasEnviadasEm: { 'driver-1': expect.any(Number), 'driver-2': expect.any(Number) },
        }),
      );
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

    it('COMP-F4-03 — avisa cada convocado por WS na sala pessoal (inclusive sem token de push)', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolve.mockResolvedValue({ metodo: 'OFERTA_ABERTA', convocados: ['driver-1', 'driver-2'] });
      mockMotoristasRepo.find.mockResolvedValue([
        { id: 'driver-1', userId: 'user-1', fcmToken: 'token-1' },
        { id: 'driver-2', userId: 'user-2', fcmToken: null },
      ]);
      mockUsersRepo.find.mockResolvedValue([]);

      await service.create(dto);

      expect(mockEventsGateway.notifyUser).toHaveBeenCalledWith('user-1', 'ride.offer', { corridaId: 'new-1' });
      expect(mockEventsGateway.notifyUser).toHaveBeenCalledWith('user-2', 'ride.offer', { corridaId: 'new-1' });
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
      // CAT-03 — a categoria precisa existir/estar ativa/ser do tenant.
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-go', tenantId: 'tenant-A', active: true });

      await service.create(dto);

      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({
        categoriaId: 'cat-go', serviceOptionIds: ['pet', 'cadeirinha'],
      }));
    });

    // CAT-03 — categoria inválida na criação da corrida
    it('rejeita categoriaId que não existe / não é do tenant / está inativa', async () => {
      mockServiceCategoriesRepo.findOne.mockResolvedValue(null);
      await expect(
        service.create({ tenantId: 'tenant-A', passageiroId: 'p1', origemEndereco: 'A', destinoEndereco: 'B', categoriaId: 'cat-fantasma' } as any),
      ).rejects.toThrow('Categoria de corrida inválida');
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });

    it('RN-036: corrida de PASSENGER em operação não pronta → 409 e nada é criado', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-real', tenantId: 'tenant-real' });
      mockTenantReadiness.assertPronto.mockRejectedValueOnce(new ConflictException({ code: 'TENANT_NOT_PRODUCTION_READY', message: 'x' }));
      await expect(service.create(
        { origemEndereco: 'A', destinoEndereco: 'B' } as any,
        { role: Role.PASSENGER, sub: 'user-x', tenantId: 'tenant-real' } as any,
      )).rejects.toThrow(ConflictException);
      expect(mockTenantReadiness.assertPronto).toHaveBeenCalledWith('tenant-real', 'PASSAGEIRO');
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });

    it('PASSENGER: tenantId/passageiroId vêm do JWT, nunca do corpo', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-real', tenantId: 'tenant-real' });
      const saved = { id: 'new-2', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);

      await service.create(
        { tenantId: 'tenant-FORJADO', passageiroId: 'pass-FORJADO', origemEndereco: 'A', destinoEndereco: 'B' } as any,
        { role: Role.PASSENGER, sub: 'user-x', tenantId: 'tenant-real' } as any,
      );

      expect(mockCorridasRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-real', passageiroId: 'pass-real' }),
      );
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

    // Fecha o ciclo funcional do cupom (auditoria de certificação 100%
    // produção) — a corrida grava o cupomId RESOLVIDO (não só o código cru).
    it('cupom válido: resolve e persiste cupomId na corrida', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B', cupomCodigo: 'promo10' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockCuponsService.validarParaCorrida.mockResolvedValue({ valido: true, desconto: 0, mensagem: 'Cupom válido', cupom: { id: 'cupom-1' } });

      await service.create(dto);

      expect(mockCuponsService.validarParaCorrida).toHaveBeenCalledWith({
        codigo: 'promo10', tenantId: 'tenant-A', categoriaId: null, passageiroId: 'pass-1',
      });
      expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ cupomId: 'cupom-1' }));
    });

    // "Impedir manipulação pelo cliente": um código inválido/expirado/de
    // outra franquia NUNCA é aceito silenciosamente — a criação é recusada
    // com uma mensagem clara, nunca uma corrida cobrando o valor cheio
    // depois de o app ter mostrado "cupom aplicado".
    it('cupom inválido/expirado/de outro tenant rejeita a criação da corrida com 400', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B', cupomCodigo: 'FORJADO' } as any;
      mockCuponsService.validarParaCorrida.mockResolvedValue({ valido: false, desconto: 0, mensagem: 'Cupom não encontrado' });

      await expect(service.create(dto)).rejects.toThrow(BadRequestException);
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });

    it('sem cupomCodigo: nunca chama CuponsService (zero regressão no caminho comum)', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);

      await service.create(dto);

      expect(mockCuponsService.validarParaCorrida).not.toHaveBeenCalled();
      expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ cupomId: null }));
    });

    // Missão Enterprise Gold (achado C2 — Regras Operacionais): os 9 toggles
    // deixando de ser puramente decorativos em JSONB.
    describe('Regras Operacionais (C2) — solicitarObservacao/solicitarUpload/confirmações/aprovação', () => {
      const dtoComServico = (extra: Record<string, unknown> = {}) => ({
        tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B',
        serviceOptionIds: ['srv-1'], ...extra,
      }) as any;

      it('rejeita com 400 quando o serviço exige observação e ela não foi enviada', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Pet', config: { regras: { solicitarObservacao: true } } }]);
        await expect(service.create(dtoComServico())).rejects.toThrow(BadRequestException);
        expect(mockCorridasRepo.save).not.toHaveBeenCalled();
      });

      it('aceita quando a observação exigida foi enviada', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Pet', config: { regras: { solicitarObservacao: true } } }]);
        const dto = dtoComServico({ observacaoPassageiro: 'Levando meu cachorro' });
        const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);
        await expect(service.create(dto)).resolves.toBeDefined();
      });

      it('rejeita com 400 quando o serviço exige upload e nenhum anexo foi enviado', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Bagagem', config: { regras: { solicitarUpload: true } } }]);
        await expect(service.create(dtoComServico())).rejects.toThrow(BadRequestException);
        await expect(service.create(dtoComServico({ anexos: [] }))).rejects.toThrow(BadRequestException);
      });

      it('aceita quando ao menos um anexo foi enviado', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Bagagem', config: { regras: { solicitarUpload: true } } }]);
        const dto = dtoComServico({ anexos: ['https://cdn/foto.jpg'] });
        const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);
        await expect(service.create(dto)).resolves.toBeDefined();
      });

      // Missão Enterprise Gold Final (achado M) — antes, `dto.anexos` era
      // copiado cru pra `corrida.anexos`; uma data: URL (o que o app mobile
      // manda de verdade — foto tirada na hora, nunca uma URL pronta) nunca
      // era validada nem resolvida pro StorageService.
      it('resolve anexo em data: URL pro StorageService (valida conteúdo real antes)', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Bagagem', config: { regras: { solicitarUpload: true } } }]);
        mockValidateChatAttachment.mockResolvedValue({ valid: true, sizeBytes: 1234 });
        mockStorageService.upload.mockResolvedValue({ url: 'https://cdn.techdriver/corridas/anexo-0.jpg', key: 'corridas/anexo-0.jpg', provider: 'local' });
        const dto = dtoComServico({ anexos: ['data:image/jpeg;base64,/9j/AAA='] });
        const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);

        await service.create(dto);

        expect(mockValidateChatAttachment).toHaveBeenCalledWith('data:image/jpeg;base64,/9j/AAA=', expect.any(String), expect.any(Number));
        expect(mockStorageService.upload).toHaveBeenCalledWith(expect.objectContaining({ dataUrl: 'data:image/jpeg;base64,/9j/AAA=', folder: 'corridas' }));
        expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ anexos: ['https://cdn.techdriver/corridas/anexo-0.jpg'] }));
      });

      it('rejeita com 400 quando o conteúdo do anexo falha na validação (magic-bytes/antivírus)', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Bagagem', config: { regras: { solicitarUpload: true } } }]);
        mockValidateChatAttachment.mockResolvedValue({ valid: false, reason: 'Tipo de anexo não reconhecido' });
        const dto = dtoComServico({ anexos: ['data:application/octet-stream;base64,AAAA'] });

        await expect(service.create(dto)).rejects.toThrow(BadRequestException);
        expect(mockStorageService.upload).not.toHaveBeenCalled();
        expect(mockCorridasRepo.save).not.toHaveBeenCalled();
      });

      it('anexo que já é URL http(s) passa direto, sem chamar StorageService', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Bagagem', config: { regras: { solicitarUpload: true } } }]);
        const dto = dtoComServico({ anexos: ['https://cdn/foto-ja-hospedada.jpg'] });
        const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);

        await service.create(dto);

        expect(mockValidateChatAttachment).not.toHaveBeenCalled();
        expect(mockStorageService.upload).not.toHaveBeenCalled();
        expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ anexos: ['https://cdn/foto-ja-hospedada.jpg'] }));
      });

      it('nasce com confirmacaoPassageiroPendente=true quando o serviço exige exigirConfirmacaoPassageiro', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'VIP', config: { regras: { exigirConfirmacaoPassageiro: true } } }]);
        const dto = dtoComServico();
        const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);

        await service.create(dto);

        expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ confirmacaoPassageiroPendente: true }));
      });

      it('nasce com aprovacaoOperacionalStatus=PENDENTE e NÃO chama o Dispatch Engine quando o serviço exige aprovação', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Executivo', config: { regras: { exigirAprovacaoOperacional: true } } }]);
        const dto = dtoComServico();
        const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA, aprovacaoOperacionalStatus: 'PENDENTE' };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);

        await service.create(dto);

        expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ aprovacaoOperacionalStatus: 'PENDENTE' }));
        expect(mockDispatchService.resolve).not.toHaveBeenCalled();
      });

      it('COMP-F2-02 — categoria com "Exigir Aprovação Manual" nasce PENDENTE e não despacha (flag antes ignorada)', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Comum', config: {} }]);
        mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', tenantId: 'tenant-A', active: true, requiresManualApproval: true, allowsIntercity: true });
        const dto = dtoComServico({ categoriaId: 'cat-1' });
        const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA, aprovacaoOperacionalStatus: 'PENDENTE' };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);

        await service.create(dto);

        expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ aprovacaoOperacionalStatus: 'PENDENTE' }));
        expect(mockDispatchService.resolve).not.toHaveBeenCalled();
      });

      it('sem nenhum toggle de regras, comportamento idêntico ao de hoje (zero regressão)', async () => {
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Comum', config: {} }]);
        const dto = dtoComServico();
        const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
        mockCorridasRepo.create.mockReturnValue(saved);
        mockCorridasRepo.save.mockResolvedValue(saved);
        mockCorridasRepo.findOne.mockResolvedValue(saved);
        mockDispatchService.resolve.mockResolvedValue({ metodo: 'PROXIMIDADE', convocados: [] });

        await service.create(dto);

        expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({
          confirmacaoMotoristaPendente: false, confirmacaoPassageiroPendente: false, aprovacaoOperacionalStatus: 'NAO_REQUERIDA',
        }));
        expect(mockDispatchService.resolve).toHaveBeenCalled();
      });
    });
  });

  describe('Área de Risco — GATE FINAL Zero Ressalvas (ressalva 01)', () => {
    const areaBloqueio = { id: 'area-1', nome: 'Zona Alfa', centroLat: -21.6, centroLng: -48.5, raioMetros: 2000, ativo: true, acoes: { bloquearCorridas: true } };
    const areaPin = { id: 'area-2', nome: 'Zona Beta', centroLat: -21.6, centroLng: -48.5, raioMetros: 2000, ativo: true, acoes: { exigirPin: true } };
    const areaCodigo = { id: 'area-3', nome: 'Zona Gama', centroLat: -21.6, centroLng: -48.5, raioMetros: 2000, ativo: true, acoes: { exigirCodigoEmbarque: true } };
    const areaAvisos = { id: 'area-4', nome: 'Zona Delta', centroLat: -21.6, centroLng: -48.5, raioMetros: 2000, ativo: true, acoes: { avisarMotorista: true, avisarPassageiro: true } };
    const dtoComOrigem = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B', origemLat: -21.6, origemLng: -48.5 } as any;

    it('bloquearCorridas: impede a criação da corrida (409) e não chega a persistir nada', async () => {
      mockRiskAreaRepo.find.mockResolvedValueOnce([areaBloqueio]);

      await expect(service.create(dtoComOrigem)).rejects.toThrow(ConflictException);

      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'SECURITY_AREA_RISCO_CORRIDA_BLOQUEADA', tenantId: 'tenant-A',
      }));
    });

    it('fora do raio da área: nenhuma flag é ativada (ponto a 200km de distância)', async () => {
      mockRiskAreaRepo.find.mockResolvedValueOnce([areaBloqueio]);
      const dtoLonge = { ...dtoComOrigem, origemLat: -23.5, origemLng: -46.6 }; // São Paulo, bem longe do raio de 2km
      const saved = { ...dtoLonge, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);

      await expect(service.create(dtoLonge)).resolves.toBeDefined();
      expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ exigePinEmbarque: false, avisarPassageiro: false }));
    });

    it('exigirPin: gera e persiste um PIN de 4 dígitos na criação', async () => {
      mockRiskAreaRepo.find.mockResolvedValueOnce([areaPin]);
      const saved = { ...dtoComOrigem, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);

      await service.create(dtoComOrigem);

      expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        areaRiscoId: 'area-2', exigePinEmbarque: true, pinEmbarque: expect.stringMatching(/^\d{4}$/),
      }));
    });

    it('exigirCodigoEmbarque: gera e persiste um código de 6 caracteres na criação', async () => {
      mockRiskAreaRepo.find.mockResolvedValueOnce([areaCodigo]);
      const saved = { ...dtoComOrigem, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);

      await service.create(dtoComOrigem);

      expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        exigeCodigoEmbarque: true, codigoEmbarque: expect.stringMatching(/^[A-Z0-9]{6}$/),
      }));
    });

    it('avisarPassageiro: envia notificação real ao passageiro na criação (alerta operacional)', async () => {
      mockRiskAreaRepo.find.mockResolvedValueOnce([areaAvisos]);
      const saved = { ...dtoComOrigem, id: 'new-1', status: CorridaStatus.SOLICITADA, passageiroId: 'pass-1', tenantId: 'tenant-A' };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1' });

      await service.create(dtoComOrigem);

      expect(mockNotificationsService.create).toHaveBeenCalledWith(
        'user-pass-1', 'tenant-A', expect.stringContaining('risco'), expect.any(String),
        undefined, 'new-1', 'risk_area_alert', 'TechDriver Segurança',
      );
    });

    it('avisarMotorista: envia notificação real ao motorista quando ele aceita a corrida', async () => {
      const corrida = makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { avisarMotorista: true } as any);
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 15 });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: 5 }]);
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_ACEITO, motoristaId: 'driver-1' });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-driver-1' });

      await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');
      await new Promise((resolve) => setImmediate(resolve)); // alerta roda em background (void)

      expect(mockNotificationsService.create).toHaveBeenCalledWith(
        'user-driver-1', 'tenant-A', expect.stringContaining('risco'), expect.any(String),
        undefined, 'corrida-1', 'risk_area_alert', 'TechDriver Segurança',
      );
    });
  });

  // Matriz sem ?tenantId= → rede inteira. Antes ia `tenantId: undefined` no
  // where do count e o TypeORM 1.x lançava erro (500 em /corridas/status-operacional).
  describe('getStatusOperacional — Matriz sem tenant', () => {
    it('conta sem chave tenantId no where', async () => {
      (mockCorridasRepo as any).count = jest.fn().mockResolvedValue(3);
      (mockTrackingService as any).getDriversOnline = jest.fn().mockResolvedValue([{}, {}]);
      const r = await service.getStatusOperacional({ role: Role.MASTER_ADMIN, tenantId: null } as any);
      const { where } = (mockCorridasRepo as any).count.mock.calls[0][0];
      expect('tenantId' in where).toBe(false);
      expect(r).toEqual({ nivel: 'alto', motoristasOnline: 2, corridasPendentes: 3 });
    });
  });

  describe('getOfertaPendente — Card de Oferta de Corrida (Split 2)', () => {
    beforeEach(() => {
      // elapsed é lido via Postgres (segundosDesdeCriacao) — mesma regra do
      // reforço em aceitar(); por padrão dentro da janela.
      mockCorridasRepo.manager.query.mockResolvedValue([{ elapsed: 3 }]);
      mockCorridasRepo.findOne.mockResolvedValue(null); // motorista livre (RN-054)
    });

    it('RN-054: motorista já em corrida (OCUPADO_STATUSES) não vê oferta nova', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValueOnce({ id: 'corrida-em-curso' });
      mockOcupadosQB.getOne.mockResolvedValue(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { motoristasConvocados: ['motorista-1'] }));

      expect(await service.getOfertaPendente('user-1')).toBeNull();
      expect(mockCorridasRepo.findOne).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ motoristaId: 'motorista-1' }),
      }));
      expect(mockOcupadosQB.getOne).not.toHaveBeenCalled();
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
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-go', name: 'GO', iconUrl: null, baseFare: 0, pricePerKm: 0, pricePerMinute: 0, minimumFare: 0 }); // RN-044 — categoria sem preço próprio: vale a PricingRule (28)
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
      // Missão Enterprise Gold Final (achado M) — serviço sem exigirConfirmacaoMotorista.
      expect(oferta!.requerConfirmacaoServicos).toBe(false);
    });

    // Missão Enterprise Gold Final (achado M) — sem isto, o app do motorista só
    // descobre que precisa confirmar DEPOIS de tocar em "Aceitar" (400).
    it('requerConfirmacaoServicos=true quando algum serviço anexado exige exigirConfirmacaoMotorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-1' });
      mockOcupadosQB.getOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pass-1',
        categoriaId: 'cat-go', serviceOptionIds: ['vip'],
        origemEndereco: 'A', destinoEndereco: 'B', createdAt: new Date(),
      });
      mockDispatchService.getGerais.mockResolvedValue({ tempoPadraoAceiteSeg: 15 });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', name: 'Carlos Silva', rating: 4.9, totalRides: 1 });
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-go', name: 'GO', iconUrl: null, baseFare: 5, pricePerKm: 1.8, pricePerMinute: 0.25, minimumFare: 8 });
      mockCustomServicesRepo.find.mockResolvedValue([{ id: 'vip', nome: 'VIP', icone: 'Star', config: { regras: { exigirConfirmacaoMotorista: true } } }]);
      mockPricingService.calculateFare.mockResolvedValue(28);

      const oferta = await service.getOfertaPendente('user-1');
      expect(oferta!.requerConfirmacaoServicos).toBe(true);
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

  // P1-02 / EST-05 / RN-053 — recusa atômica (UPDATE condicional único) e com
  // guarda de status; nunca volta a SOLICITADA; repasse imediato ao próximo.
  describe('recusar / recusarComoMotorista — Split 2 + P1-02/EST-05', () => {
    const recusaQuery = () => (mockCorridasRepo.manager.query.mock.calls as any[])
      .find(([sql]) => typeof sql === 'string' && sql.includes('UPDATE corridas') && sql.includes('motoristas_recusaram'));

    it('remove o motorista por UPDATE condicional único (status BUSCANDO + ainda convocado), nunca regrava a lista lida', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['d1', 'd2'] });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([[{ id: 'corrida-1' }], 1]);
      mockDispatchService.getGerais.mockResolvedValue({ reencaminharRecusadas: false });

      await service.recusar('corrida-1', 'd1');

      const [sql, params] = recusaQuery();
      expect(sql).toContain('motoristas_convocados - $2::text');
      expect(sql).toContain('status = $3');
      expect(sql).toContain('@> jsonb_build_array($2::text)');
      expect(params).toEqual(['corrida-1', 'd1', CorridaStatus.BUSCANDO_MOTORISTA]);
      // EST-02: nada de status: SOLICITADA (nem update genérico da lista inteira)
      expect(mockCorridasRepo.update).not.toHaveBeenCalledWith('corrida-1', expect.objectContaining({ status: CorridaStatus.SOLICITADA }));
    });

    it('EST-05: corrida que já não está em BUSCANDO (aceita/cancelada no meio) → 400, sem alterar nada', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.MOTORISTA_ACEITO, motoristasConvocados: ['d1'] });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([[], 0]);

      await expect(service.recusar('corrida-1', 'd1')).rejects.toThrow('nada para recusar');
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('P1-02: com reencaminharRecusadas (padrão) passa na hora ao próximo, excluindo quem recusou, sem criar 2ª cadeia de jobs', async () => {
      mockCorridasRepo.findOne
        .mockResolvedValueOnce({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['d1'] }) // findOne pré
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { // leitura do passo da busca
          raioAtualKm: 3 as any, dispatchWave: 0, motoristasConvocados: [], motoristasRecusaram: ['d1'], ofertasEnviadasEm: { d1: 995 },
        }))
        .mockResolvedValue(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { motoristasConvocados: ['d2'] }));
      mockCorridasRepo.manager.query
        .mockResolvedValueOnce([[{ id: 'corrida-1' }], 1]) // UPDATE da recusa
        .mockResolvedValueOnce([{ elapsed: '5', agora: '1000' }]); // tempo da busca
      mockDispatchService.getGerais.mockResolvedValue({}); // reencaminharRecusadas ausente = ligado
      mockDispatchService.resolve.mockResolvedValueOnce({ metodo: 'PROXIMIDADE', algoritmoAplicado: 'PROXIMIDADE', convocados: ['d2'] });

      await service.recusar('corrida-1', 'd1');

      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({ excluirIds: new Set(['d1']) }));
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['d2'], ofertasEnviadasEm: { d1: 995, d2: 1000 } }),
      );
      expect(mockDispatchFollowUpQueue.add).not.toHaveBeenCalled();
    });

    it('RN-053: reencaminharRecusadas=false não repassa na hora (espera o próximo tick)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['d1'] });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([[{ id: 'corrida-1' }], 1]);
      mockDispatchService.getGerais.mockResolvedValue({ reencaminharRecusadas: false });

      await service.recusar('corrida-1', 'd1');

      expect(mockDispatchService.resolve).not.toHaveBeenCalled();
    });

    it('rejeita recusar de um motorista que não está convocado', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['d1'] });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([[], 0]);
      await expect(service.recusar('corrida-1', 'd-estranho')).rejects.toThrow('não está convocado');
    });

    it('recusarComoMotorista resolve o motorista pelo userId antes de aplicar', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1' });
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.BUSCANDO_MOTORISTA, motoristasConvocados: ['motorista-1'] });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([[{ id: 'corrida-1' }], 1]);
      mockDispatchService.getGerais.mockResolvedValue({ reencaminharRecusadas: false });

      await service.recusarComoMotorista('corrida-1', 'user-1');

      expect(recusaQuery()[1]).toEqual(['corrida-1', 'motorista-1', CorridaStatus.BUSCANDO_MOTORISTA]);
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

    it('aceita corrida em BUSCANDO_MOTORISTA → MOTORISTA_ACEITO via UPDATE condicional atômico', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA)); // pre-check de expiração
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

    // ─── EST-02 / RN-054 / F4-04 (Etapa 4) ────────────────────────────────
    it('EST-02: o UPDATE do aceite só parte de BUSCANDO_MOTORISTA (nunca direto de SOLICITADA)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));

      await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');

      const [filtro] = mockCorridasRepo.update.mock.calls.find(([, patch]: any[]) => patch?.status === CorridaStatus.MOTORISTA_ACEITO)!;
      expect(filtro).toEqual({ id: 'corrida-1', status: CorridaStatus.BUSCANDO_MOTORISTA });
    });

    it('RN-054: motorista já em outra corrida (OCUPADO_STATUSES) recebe 409 DRIVER_BUSY e nada é gravado', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      mockCorridaTxFindOne.mockResolvedValueOnce({ id: 'corrida-em-curso' });

      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toMatchObject({ status: 409, response: { code: 'DRIVER_BUSY' } });
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      // checagem e UPDATE serializados por motorista (advisory lock na mesma transação)
      expect(mockTxQuery).toHaveBeenCalledWith(expect.stringContaining('pg_advisory_xact_lock'), ['aceite-motorista:driver-1']);
      expect(mockCorridaTxFindOne).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ motoristaId: 'driver-1' }),
      }));
    });

    it('F4-04: retry do MESMO motorista com a corrida já aceita por ele → sucesso idempotente (antes 400), sem novo UPDATE nem efeitos', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'driver-1' }));

      const result = await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');

      expect(result.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      expect(mockEventsGateway.broadcastToRide).not.toHaveBeenCalled();
    });

    it('F4-04: aceite concorrente do mesmo motorista (affected=0, mas a corrida já é dele) → sucesso, não 400', async () => {
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA))
        .mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'driver-1' }));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });

      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).resolves.toMatchObject({ status: CorridaStatus.MOTORISTA_ACEITO });
      expect(mockEventsGateway.broadcastToRide).not.toHaveBeenCalled();
    });

    it('F4-04: corrida aceita por OUTRO motorista continua 400', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'driver-OUTRO' }));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toThrow(BadRequestException);
    });

    // ─── M-03 (CRÍTICO): identidade do motorista vem do JWT ───────────────
    const driverReq = { sub: 'user-driver-1', role: Role.DRIVER, tenantId: 'tenant-A' };

    it('M-03: DRIVER não aceita corrida atribuindo-a a OUTRO motoristaId', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A', motoristasConvocados: ['driver-1'] }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-1', tenantId: 'tenant-A', status: MotoristaSatus.ATIVO, userId: 'user-driver-1' });
      mockVeiculosRepo.findOne.mockResolvedValue({ id: 'veiculo-1', motoristaId: 'driver-1', tenantId: 'tenant-A', status: 'ATIVO' });
      // tenta passar motoristaId de outro — deve ser ignorado e usar o do JWT (driver-1)
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      await service.aceitar('corrida-1', 'driver-OUTRO', 'veiculo-1', undefined, undefined, driverReq);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ motoristaId: 'driver-1' }), // JWT, não 'driver-OUTRO'
      );
    });

    it('M-03: DRIVER não-ATIVO não aceita corrida', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A' }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-1', tenantId: 'tenant-A', status: MotoristaSatus.SUSPENSO, userId: 'user-driver-1' });
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1', undefined, undefined, driverReq)).rejects.toThrow(ForbiddenException);
    });

    it('M-03: DRIVER não aceita com veículo que não é dele', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A' }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-1', tenantId: 'tenant-A', status: MotoristaSatus.ATIVO, userId: 'user-driver-1' });
      mockVeiculosRepo.findOne.mockResolvedValue({ id: 'veiculo-9', motoristaId: 'OUTRO-driver', tenantId: 'tenant-A', status: 'ATIVO' });
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-9', undefined, undefined, driverReq)).rejects.toThrow(ForbiddenException);
    });

    it('M-03: DRIVER não convocado não aceita', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A', motoristasConvocados: ['OUTRO-driver'] }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-1', tenantId: 'tenant-A', status: MotoristaSatus.ATIVO, userId: 'user-driver-1' });
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1', undefined, undefined, driverReq)).rejects.toThrow(ForbiddenException);
    });

    // AN-58 (Etapa 9) — achado no e2e etapa9-fluxo-corrida › 7. redespacho.
    it('AN-58: motorista que desistiu (motoristas_recusaram) não aceita de novo, mesmo com a lista de convocados ainda vazia', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, {
        tenantId: 'tenant-A', motoristaId: null, motoristasConvocados: null, motoristasRecusaram: ['driver-1'],
      }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-1', tenantId: 'tenant-A', status: MotoristaSatus.ATIVO, userId: 'user-driver-1' });
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1', undefined, undefined, driverReq))
        .rejects.toMatchObject({ status: 409, response: { code: 'OFFER_DECLINED' } });
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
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

    // 3ª passada (red-team): a validação motorista×veículo×tenant roda também
    // pra Matriz (MASTER/SUPER agindo pela operação), não só pro DRIVER.
    it('RT-01: MASTER não atribui motorista de outro tenant à corrida', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A' }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-B', tenantId: 'tenant-B', status: MotoristaSatus.ATIVO });
      await expect(
        service.aceitar('corrida-1', 'driver-B', 'veiculo-B', undefined, undefined, { sub: 'm', role: Role.MASTER_ADMIN } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('RT-01: MASTER não atribui veículo inativo', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A' }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-A', tenantId: 'tenant-A', status: MotoristaSatus.ATIVO });
      mockVeiculosRepo.findOne.mockResolvedValue({ id: 'veiculo-A', motoristaId: 'driver-A', tenantId: 'tenant-A', status: 'INATIVO' });
      await expect(
        service.aceitar('corrida-1', 'driver-A', 'veiculo-A', undefined, undefined, { sub: 'm', role: Role.MASTER_ADMIN } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('RT-01: MASTER atribui motorista+veículo válidos normalmente', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { tenantId: 'tenant-A' }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-A', tenantId: 'tenant-A', status: MotoristaSatus.ATIVO });
      mockVeiculosRepo.findOne.mockResolvedValue({ id: 'veiculo-A', motoristaId: 'driver-A', tenantId: 'tenant-A', status: 'ATIVO' });
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      await expect(
        service.aceitar('corrida-1', 'driver-A', 'veiculo-A', undefined, undefined, { sub: 'm', role: Role.MASTER_ADMIN } as any),
      ).resolves.toBeDefined();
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
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1', fcmToken: 'token-pass-1' });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-1', name: 'João Silva' });

      await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');
      await new Promise((resolve) => setImmediate(resolve)); // notificarPassageiroAceite roda em background (void)

      expect(mockNotificationsService.notifyRideAccepted).toHaveBeenCalledWith(
        'token-pass-1', 'user-pass-1', 'tenant-A', 'corrida-1', 'João Silva',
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
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-go', name: 'GO', iconUrl: null, baseFare: 0, pricePerKm: 0, pricePerMinute: 0, minimumFare: 0 }); // RN-044 — categoria sem preço próprio: vale a PricingRule (28)
      mockPricingService.calculateFare.mockResolvedValue(28);

      const aceita = await service.getCorridaAceita('user-1');

      expect(aceita).not.toBeNull();
      expect(aceita!.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
      expect(aceita!.passageiro).toEqual(expect.objectContaining({ name: 'Carlos Silva' }));
      // RN-061 — o telefone real do passageiro nunca vai ao app do motorista.
      expect(aceita!.passageiro).not.toHaveProperty('phone');
      expect(aceita!.ligacaoMascaradaDisponivel).toBe(false);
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

  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // exigirConfirmacaoMotorista)
  describe('aceitar — Regras Operacionais (C2, exigirConfirmacaoMotorista)', () => {
    it('rejeita com 400 quando o serviço exige confirmação e confirmarServicos não foi enviado', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { serviceOptionIds: ['srv-1'] }));
      mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'VIP', config: { regras: { exigirConfirmacaoMotorista: true } } }]);
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toThrow(BadRequestException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('aceita e limpa confirmacaoMotoristaPendente quando confirmarServicos=true', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { serviceOptionIds: ['srv-1'] }));
      mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'VIP', config: { regras: { exigirConfirmacaoMotorista: true } } }]);
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));

      await service.aceitar('corrida-1', 'driver-1', 'veiculo-1', undefined, undefined, undefined, true);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.anything(), expect.objectContaining({ confirmacaoMotoristaPendente: false }),
      );
    });

    it('sem serviço anexado, confirmarServicos nunca é exigido (zero regressão)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).resolves.toBeDefined();
      expect(mockCustomServicesRepo.find).not.toHaveBeenCalled();
    });
  });

  // Missão Enterprise Gold (achado C2 — Regras Operacionais,
  // exigirConfirmacaoPassageiro)
  describe('iniciar — Regras Operacionais (C2, exigirConfirmacaoPassageiro)', () => {
    it('bloqueia o embarque com 400 enquanto confirmacaoPassageiroPendente=true', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { confirmacaoPassageiroPendente: true });
      mockCorridasRepo.findOne.mockResolvedValue(corrida);
      await expect(service.iniciar('corrida-1')).rejects.toThrow(BadRequestException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('permite o embarque normalmente quando não há confirmação pendente', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { confirmacaoPassageiroPendente: false });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });
      await expect(service.iniciar('corrida-1')).resolves.toBeDefined();
    });
  });

  describe('confirmarServicoPassageiro (C2)', () => {
    it('o próprio passageiro confirma e limpa a pendência', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { confirmacaoPassageiroPendente: true, passageiroId: 'pass-1' });
      mockCorridasRepo.findOne.mockResolvedValue(corrida);
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1' });

      await service.confirmarServicoPassageiro('corrida-1', { sub: 'user-pass-1', role: Role.PASSENGER } as any);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ confirmacaoPassageiroPendente: false }));
    });

    it('rejeita quando o passageiro logado não é o dono da corrida', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { confirmacaoPassageiroPendente: true, passageiroId: 'pass-1' });
      mockCorridasRepo.findOne.mockResolvedValue(corrida);
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-outro', userId: 'user-x' });

      await expect(
        service.confirmarServicoPassageiro('corrida-1', { sub: 'user-x', role: Role.PASSENGER } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('aprovarOperacional (C2, exigirAprovacaoOperacional)', () => {
    it('aprova e libera o despacho automático suspenso', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA, { aprovacaoOperacionalStatus: 'PENDENTE' });
      mockCorridasRepo.findOne.mockResolvedValue(corrida);
      mockDispatchService.resolve.mockResolvedValue({ metodo: 'PROXIMIDADE', convocados: [] });

      const resultado = await service.aprovarOperacional('corrida-1', true, 'ok', tenantAdmin as any);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ aprovacaoOperacionalStatus: 'APROVADA' }));
      expect(resultado).toBeDefined();
    });

    it('rejeita quando o requester não pertence ao tenant da corrida', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA, { aprovacaoOperacionalStatus: 'PENDENTE', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne.mockResolvedValue(corrida);
      await expect(
        service.aprovarOperacional('corrida-1', true, undefined, otherTenantAdmin as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejeita quando a corrida já foi decidida (não está mais PENDENTE)', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA, { aprovacaoOperacionalStatus: 'APROVADA' });
      mockCorridasRepo.findOne.mockResolvedValue(corrida);
      await expect(
        service.aprovarOperacional('corrida-1', true, undefined, tenantAdmin as any),
      ).rejects.toThrow(BadRequestException);
    });

    // Missão Enterprise Gold Final (achado M) — antes desta correção, rejeitar
    // só marcava `aprovacaoOperacionalStatus: 'REJEITADA'` e deixava a corrida
    // presa pra sempre em SOLICITADA (nenhum motor de despacho rodava, e nada
    // cancelava). Agora reaproveita cancelar() de verdade.
    it('rejeitar cancela a corrida automaticamente com REJEITADA_OPERACIONALMENTE (achado M)', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA, { aprovacaoOperacionalStatus: 'PENDENTE' });
      mockCorridasRepo.findOne.mockResolvedValue(corrida);

      const resultado = await service.aprovarOperacional('corrida-1', false, 'sem cobertura na região', tenantAdmin as any);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ aprovacaoOperacionalStatus: 'REJEITADA' }));
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ status: CorridaStatus.CANCELADA, cancelamentoMotivo: CancelamentoMotivo.REJEITADA_OPERACIONALMENTE }),
      );
      expect(mockDispatchService.resolve).not.toHaveBeenCalled();
      expect(resultado).toBeDefined();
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

    // M-12: só o motorista atribuído (ou Matriz) inicia a corrida.
    it('M-12: DRIVER que não é o motorista da corrida não consegue iniciar', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { motoristaId: 'driver-DONO', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-INTRUSO', tenantId: 'tenant-A', userId: 'user-intruso' });
      await expect(service.iniciar('corrida-1', { sub: 'user-intruso', role: Role.DRIVER, tenantId: 'tenant-A' } as any)).rejects.toThrow(ForbiddenException);
    });

    it('M-12: o motorista atribuído inicia normalmente', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { motoristaId: 'driver-DONO', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-DONO', tenantId: 'tenant-A', userId: 'user-dono' });
      await expect(service.iniciar('corrida-1', { sub: 'user-dono', role: Role.DRIVER, tenantId: 'tenant-A' } as any)).resolves.toBeDefined();
    });

    it('Split 2 — notifica o passageiro (push) quando a corrida inicia', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1', fcmToken: 'token-pass-1' });

      await service.iniciar('corrida-1');
      await new Promise((resolve) => setImmediate(resolve)); // notificarPassageiroInicio roda em background (void)

      expect(mockNotificationsService.notifyRideStarted).toHaveBeenCalledWith('token-pass-1', 'user-pass-1', 'tenant-A', 'corrida-1');
    });

    it('lança BadRequestException quando status não é MOTORISTA_CHEGOU', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      await expect(service.iniciar('corrida-1')).rejects.toThrow(BadRequestException);
    });

    // C-05: trava atômica — se o UPDATE condicional não afeta linha, 409.
    it('C-05: claim atômico perdido (outra req já iniciou) → ConflictException', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_CHEGOU));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.iniciar('corrida-1')).rejects.toThrow(ConflictException);
    });

    it('C-05: o claim usa UPDATE condicional (status = MOTORISTA_CHEGOU)', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });
      await service.iniciar('corrida-1');
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1', status: CorridaStatus.MOTORISTA_CHEGOU }),
        expect.objectContaining({ status: CorridaStatus.EM_ANDAMENTO }),
      );
    });

    // GATE FINAL (Zero Ressalvas) — Segurança & Risco, ressalva 01: Área de
    // Risco com exigirPin/exigirCodigoEmbarque trava o início da corrida.
    describe('Área de Risco — PIN/código de embarque obrigatórios', () => {
      it('exigePinEmbarque=true sem pin no corpo → BadRequestException, nunca inicia', async () => {
        const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { exigePinEmbarque: true, pinEmbarque: '1234' } as any);
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
        await expect(service.iniciar('corrida-1')).rejects.toThrow(BadRequestException);
        expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      });

      it('exigePinEmbarque=true com pin ERRADO → BadRequestException + audita a tentativa', async () => {
        const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { exigePinEmbarque: true, pinEmbarque: '1234', tenantId: 'tenant-A' } as any);
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
        await expect(service.iniciar('corrida-1', undefined, '9999')).rejects.toThrow(BadRequestException);
        expect(mockCorridasRepo.update).not.toHaveBeenCalled();
        expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SECURITY_AREA_RISCO_EMBARQUE_NEGADO' }));
      });

      it('exigePinEmbarque=true com pin CORRETO → inicia normalmente', async () => {
        const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { exigePinEmbarque: true, pinEmbarque: '1234' } as any);
        mockCorridasRepo.findOne
          .mockResolvedValueOnce(corrida)
          .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });
        await expect(service.iniciar('corrida-1', undefined, '1234')).resolves.toBeDefined();
      });

      it('exigeCodigoEmbarque=true com código errado (case-insensitive) → BadRequestException', async () => {
        const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { exigeCodigoEmbarque: true, codigoEmbarque: 'ABC123' } as any);
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
        await expect(service.iniciar('corrida-1', undefined, undefined, 'ZZZ999')).rejects.toThrow(BadRequestException);
      });

      it('exigeCodigoEmbarque=true com código correto (aceita minúsculo) → inicia normalmente', async () => {
        const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU, { exigeCodigoEmbarque: true, codigoEmbarque: 'ABC123' } as any);
        mockCorridasRepo.findOne
          .mockResolvedValueOnce(corrida)
          .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });
        await expect(service.iniciar('corrida-1', undefined, undefined, 'abc123')).resolves.toBeDefined();
      });

      it('corrida sem exigência de área de risco: inicia sem pin/código (zero regressão)', async () => {
        const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU);
        mockCorridasRepo.findOne
          .mockResolvedValueOnce(corrida)
          .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });
        await expect(service.iniciar('corrida-1')).resolves.toBeDefined();
      });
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

    // M-04: um DRIVER não finaliza corrida de outro motorista.
    it('M-04: DRIVER que não é o motorista da corrida não finaliza', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'driver-DONO', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-INTRUSO', tenantId: 'tenant-A', userId: 'user-intruso' });
      await expect(
        service.finalizar('corrida-1', 5, 10, 50, 0, 0, { sub: 'user-intruso', role: Role.DRIVER, tenantId: 'tenant-A' } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    // C-05: trava atômica de fechamento — o UPDATE condicional arbitra.
    it('C-05: quando o claim atômico não afeta linha (corrida já finalizada por outra req) → 409', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO);
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 }); // claim perdeu a corrida
      await expect(service.finalizar('corrida-1', 5, 10, 0)).rejects.toThrow(ConflictException);
      // o único update() foi o claim que falhou — nenhum efeito colateral de fechamento
      expect(mockPassageirosRepo.increment).not.toHaveBeenCalled();
    });

    it('C-05: o claim atômico usa UPDATE condicional (status = EM_ANDAMENTO)', async () => {
      setupFinalizar(25.0, { comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      await service.finalizar('corrida-1', 5, 10, 0);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1', status: CorridaStatus.EM_ANDAMENTO }),
        expect.objectContaining({ status: CorridaStatus.FINALIZADA }),
      );
    });

    // P0-09 / RN-063 — a trava FINALIZADA, os valores, o outbox e os
    // contadores nascem NA MESMA transação. Antes a trava era um UPDATE solto
    // ANTES do cálculo: um erro no meio deixava a corrida FINALIZADA sem valor.
    describe('P0-09 — fechamento atômico', () => {
      const ordemNaTransacao = () => {
        const ordem: string[] = [];
        mockCorridasRepo.manager.transaction.mockImplementationOnce(async (cb: any) => {
          ordem.push('BEGIN');
          const tx = {
            query: mockTxQuery,
            getRepository: (entity: any) => {
              if (entity?.name === 'SettlementOutbox') {
                return { ...mockSettlementOutboxRepo, save: jest.fn(async (v: any) => { ordem.push('outbox'); return mockSettlementOutboxRepo.save(v); }) };
              }
              if (entity?.name === 'Passageiro') return { ...mockPassageirosRepo, increment: jest.fn(async (...a: any[]) => { ordem.push('contador'); return mockPassageirosRepo.increment(...a); }) };
              if (entity?.name === 'Motorista') return mockMotoristasRepo;
              return { ...mockCorridasRepo, update: jest.fn(async (...a: any[]) => { ordem.push(a[1]?.valorTotal !== undefined ? 'valores' : 'trava'); return mockCorridasRepo.update(...a); }) };
            },
          };
          const r = await cb(tx);
          ordem.push('COMMIT');
          return r;
        });
        return ordem;
      };

      it('trava FINALIZADA, valores, outbox e contadores dentro da MESMA transação, nessa ordem', async () => {
        const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1' });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
        mockPricingService.calculateFare.mockResolvedValue(100);
        mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
        mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', email: 'm@x.com', name: 'M' });
        const ordem = ordemNaTransacao();
        await service.finalizar('corrida-1', 10, 20, 0);
        expect(ordem).toEqual(['BEGIN', 'trava', 'valores', 'outbox', 'contador', 'COMMIT']);
        // nenhum UPDATE de corrida FORA da transação (antes: a trava era solta)
        expect(mockCorridasRepo.update).toHaveBeenCalledTimes(2);
        expect(mockMotoristasRepo.increment).toHaveBeenCalledWith({ id: 'motorista-1' }, 'totalRides', 1);
      });

      it('falha no MEIO da transação (outbox) → nada de efeito pós-fechamento: sem reconciliação de pagamento, liquidação, e-mail ou evento RIDE_COMPLETED', async () => {
        const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1', pagamentoMetodo: PagamentoMetodo.CARTAO_CREDITO });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
        mockPricingService.calculateFare.mockResolvedValue(100);
        mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
        mockSettlementOutboxRepo.save.mockRejectedValueOnce(new Error('conexão caiu no meio do fechamento'));
        let naTransacao = false;
        const updatesForaDaTransacao: any[] = [];
        mockCorridasRepo.update.mockImplementation(async (...a: any[]) => {
          if (!naTransacao) updatesForaDaTransacao.push(a);
          return { affected: 1 };
        });
        const txPadrao = mockCorridasRepo.manager.transaction.getMockImplementation();
        mockCorridasRepo.manager.transaction.mockImplementationOnce(async (cb: any) => {
          naTransacao = true;
          try { return await txPadrao(cb); } finally { naTransacao = false; }
        });

        await expect(service.finalizar('corrida-1', 10, 20, 0)).rejects.toThrow('conexão caiu no meio do fechamento');
        // antes: a trava FINALIZADA era um UPDATE commitado FORA da transação
        expect(updatesForaDaTransacao).toEqual([]);
        await new Promise((r) => setImmediate(r));

        expect(mockPaymentsService.reconcileForFinalizedRide).not.toHaveBeenCalled();
        expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
        expect(mockEmailService.corridaFinalizada).not.toHaveBeenCalled();
        expect(mockRideEventsService.registrar).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'RIDE_COMPLETED' }));
        // trava e valores foram emitidos DENTRO da transação que falhou (o
        // banco desfaz os dois juntos) — nenhum UPDATE de status fora dela.
        expect(mockCorridasRepo.manager.transaction).toHaveBeenCalledTimes(1);
      });

      it('erro no cálculo (antes da transação) não toca na corrida — ela segue EM_ANDAMENTO', async () => {
        const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1' });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
        mockPricingEngine.computeFare.mockRejectedValueOnce(new Error('motor de tarifa indisponível'));

        await expect(service.finalizar('corrida-1', 10, 20, 0)).rejects.toThrow('motor de tarifa indisponível');
        expect(mockCorridasRepo.update).not.toHaveBeenCalled();
        expect(mockCorridasRepo.manager.transaction).not.toHaveBeenCalled();
      });

      it('o uso do cupom é consumido com o EntityManager da transação do fechamento', async () => {
        const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { cupomId: 'cupom-1', cupomCodigo: 'PROMO10' });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
        mockPricingService.calculateFare.mockResolvedValue(100);
        mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
        mockCuponsService.validarParaCorrida.mockResolvedValue({ valido: true, desconto: 10, mensagem: 'ok', cupom: { id: 'cupom-1' } });
        mockCuponsService.registrarUsoAtomico.mockResolvedValue({ aplicado: true });
        await service.finalizar('corrida-1', 10, 20, 0);
        const [, manager] = mockCuponsService.registrarUsoAtomico.mock.calls[0];
        expect(manager).toEqual(expect.objectContaining({ getRepository: expect.any(Function) }));
      });
    });

    // P0-10 / T-05 / F6-02 — distância, duração, espera e pedágio do
    // fechamento são do SERVIDOR. Antes: o app mandava a estimativa do aceite
    // (99 km, 999 min…) e o servidor só capava contra a linha reta.
    describe('P0-10 / T-05 — valor final pelo trajeto real', () => {
      const agora = Date.now();
      const valoresGravados = () => mockCorridasRepo.update.mock.calls.find((c: any[]) => c[0] === 'corrida-1' && c[1]?.valorTotal !== undefined)?.[1];
      // Trilha em linha (latitude subindo 0,0018° ≈ 200 m a cada 30 s ≈ 24 km/h).
      const trilha = (n: number, passo = 0.0018, inicioMs = agora - 20 * 60_000, dtSeg = 30) =>
        Array.from({ length: n }, (_, i) => ({ lat: -23.55 + i * passo, lng: -46.63, em: new Date(inicioMs + i * dtSeg * 1000) }));
      const corridaViagem = (over: Partial<Corrida> = {}) => makeCorrida(CorridaStatus.EM_ANDAMENTO, {
        motoristaId: 'motorista-1', iniciadoAt: new Date(agora - 20 * 60_000),
        origemLat: -23.55, origemLng: -46.63, destinoLat: -23.50, destinoLng: -46.63, ...over,
      });
      const preparar = (corrida: Partial<Corrida>) => {
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
        mockBillingService.calculateCommission.mockImplementation(async (_t: string, v: number) => ({ comissaoPlataforma: +(v * 0.2).toFixed(2), valorMotorista: +(v * 0.8).toFixed(2) }));
        mockMotoristasRepo.findOne.mockResolvedValue(null);
      };

      it('distância vem da trilha de GPS da viagem e a duração do relógio do servidor — o que o app manda é ignorado', async () => {
        preparar(corridaViagem());
        mockPricingService.calculateFare.mockImplementation(async (_t: string, km: number) => +(km * 2).toFixed(2));
        mockCorridasRepo.manager.query.mockResolvedValueOnce(trilha(31)); // 30 trechos × ~200 m ≈ 6 km

        await service.finalizar('corrida-1', 99, 999, 0);

        const v = valoresGravados();
        expect(v.fonteDistanciaFechamento).toBe('TRILHA_GPS');
        expect(v.distanciaKm).toBeGreaterThan(5.9);
        expect(v.distanciaKm).toBeLessThan(6.1);
        expect(v.duracaoMinutos).toBe(20);
        expect(v.criterioValorFinal).toBe('SEM_COTACAO');
        expect(mockPricingService.calculateFare).toHaveBeenCalledWith('tenant-A', v.distanciaKm, 20);
        // só pings do motorista atribuído, desta corrida, desde o início da viagem
        const [sql, params] = mockCorridasRepo.manager.query.mock.calls.find((c: any[]) => String(c[0]).includes('tracking_locations'));
        expect(sql).toContain('driver_id = $3');
        expect(params.slice(0, 3)).toEqual(['corrida-1', 'tenant-A', 'motorista-1']);
      });

      it('sem trilha utilizável (app fechado) cai na rota real origem→destino (RotaEstimativaService)', async () => {
        preparar(corridaViagem());
        mockPricingService.calculateFare.mockResolvedValue(30);
        mockCorridasRepo.manager.query.mockResolvedValueOnce(trilha(2)); // 2 pings — insuficiente
        mockRotaEstimativa.calcular.mockResolvedValueOnce({ distanciaKm: 7.3, tempoMin: 15, fonteRota: 'ROTA_REAL', polyline: null });

        await service.finalizar('corrida-1', 1, 1, 0);

        const v = valoresGravados();
        expect(v.distanciaKm).toBe(7.3);
        expect(v.fonteDistanciaFechamento).toBe('ROTA_REAL');
      });

      it('trilha inflada (GPS falso) é capada pelo teto da rota planejada e gera SECURITY_EVENT', async () => {
        preparar(corridaViagem());
        mockPricingService.calculateFare.mockResolvedValue(30);
        // 80 pings de ~1,6 km a cada 30 s (≈ 190 km/h → descartados) não; usa 160 km/h: 1,33 km/30 s
        mockCorridasRepo.manager.query.mockResolvedValueOnce(trilha(40, 0.012));
        mockRotaEstimativa.calcular.mockResolvedValueOnce({ distanciaKm: 6, tempoMin: 15, fonteRota: 'ROTA_REAL', polyline: null });

        await service.finalizar('corrida-1', 0, 0, 0);

        const v = valoresGravados();
        expect(v.distanciaKm).toBe(15); // teto = max(6 × 2,5 ; 5)
        expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
          event: 'SECURITY_EVENT', metadata: expect.objectContaining({ tipo: 'FECHAMENTO_DISTANCIA_LIMITADA', distanciaAplicada: 15 }),
        }));
      });

      it('trajeto dentro da tolerância da cotação → vale o preço travado (tarifa base e dinâmica da cotação, não as do fim)', async () => {
        preparar(corridaViagem({ cotacaoId: 'cot-1', valorCotado: 36 }));
        mockCotacoes.daCorrida.mockResolvedValueOnce({ id: 'cot-1', distanciaKm: 6, tempoMin: 18, tarifaBase: 30, taxasAdicionais: 6, acrescimoPercentual: 20, acrescimoFixo: 0, totalServicos: 0, total: 36 });
        mockPricingService.calculateFare.mockResolvedValue(999); // franquia mexeu no preço depois: não vale
        mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(80); // dinâmica do instante do fim: não vale
        mockCorridasRepo.manager.query.mockResolvedValueOnce(trilha(32)); // ≈ 6,2 km

        await service.finalizar('corrida-1', 0, 0, 0);

        const v = valoresGravados();
        expect(v.criterioValorFinal).toBe('COTACAO');
        expect(v.tarifaBase).toBe(30);
        expect(v.tarifaDinamicaMultiplicador).toBe(1.2);
        expect(v.valorTotal).toBe(36);
      });

      it('fora da tolerância (desvio) → recalcula pelo medido, com a MESMA dinâmica da cotação', async () => {
        preparar(corridaViagem({ cotacaoId: 'cot-1', categoriaId: 'cat-1', valorCotado: 12 }));
        mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', baseFare: 5, pricePerKm: 2, pricePerMinute: 0, minimumFare: 0 });
        mockCotacoes.daCorrida.mockResolvedValueOnce({ id: 'cot-1', distanciaKm: 3, tempoMin: 10, tarifaBase: 11, taxasAdicionais: 2.2, acrescimoPercentual: 20, acrescimoFixo: 0, totalServicos: 0, total: 13.2 });
        mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(80);
        mockCorridasRepo.manager.query.mockResolvedValueOnce(trilha(46)); // ≈ 9 km

        await service.finalizar('corrida-1', 0, 0, 0);

        const v = valoresGravados();
        expect(v.criterioValorFinal).toBe('TRAJETO_REAL');
        expect(v.tarifaDinamicaMultiplicador).toBe(1.2);
        expect(v.tarifaBase).toBeCloseTo(5 + v.distanciaKm * 2, 1);
        expect(v.valorTotal).toBeCloseTo(+(v.tarifaBase * 1.2).toFixed(2), 2);
      });

      it('F6-02 / RN-058 — vale a taxa de espera fechada pelo servidor no embarque; a do app é ignorada', async () => {
        const iniciadoAt = new Date(agora - 20 * 60_000);
        preparar(corridaViagem({
          categoriaId: 'cat-1', iniciadoAt, waitingStartedAt: new Date(iniciadoAt.getTime() - 12 * 60_000),
          taxaEspera: 3.5, // fechada em iniciar() pela regra da categoria (RN-058)
        }));
        mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', baseFare: 10, pricePerKm: 0, pricePerMinute: 0.5, minimumFare: 0 });
        mockCorridasRepo.manager.query.mockResolvedValueOnce([]);
        mockRotaEstimativa.calcular.mockResolvedValueOnce({ distanciaKm: 5, tempoMin: 15, fonteRota: 'ROTA_REAL', polyline: null });

        await service.finalizar('corrida-1', 0, 0, 0, 0, 50);

        expect(valoresGravados().taxaEspera).toBe(3.5);
      });

      it('F6-02 — pedágio declarado acima do teto da franquia é limitado e gera SECURITY_EVENT', async () => {
        preparar(corridaViagem());
        mockPricingService.calculateFare.mockResolvedValue(30);
        mockSettingsService.findAll.mockResolvedValue({ CORRIDAS_CONFIG: JSON.stringify({ pedagioMaximoPorCorrida: 20 }) });
        mockCorridasRepo.manager.query.mockResolvedValueOnce([]);

        await service.finalizar('corrida-1', 0, 0, 0, 80, 0);

        expect(valoresGravados().pedagios).toBe(20);
        expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
          event: 'SECURITY_EVENT', metadata: expect.objectContaining({ tipo: 'FECHAMENTO_PEDAGIO_LIMITADO', declarado: 80, aplicado: 20 }),
        }));
        mockSettingsService.findAll.mockResolvedValue({});
      });
    });

    it('usa tarifa calculada pelo PricingRulesService quando disponível', async () => {
      setupFinalizar(25.0, { comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      await service.finalizar('corrida-1', 5, 10, 999); // 999 = valor cliente (deve ser ignorado)
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 25.0, // tarifa server-side, não 999
        comissaoPlataforma: 5.0,
        valorMotorista: 20.0,
      }));
    });

    // M-04 (CRÍTICO): sem PricingRule E sem categoria precificada, o valor do
    // cliente NUNCA é usado — a corrida fecha com valor 0 e repasse 0 (rastro
    // em log/evento pra reconciliação). Antes, `valorTotal` do corpo virava o
    // valor cobrado e o repasse.
    it('M-04: valorTotal do cliente é ignorado quando não há tarifa configurada (fecha com 0)', async () => {
      setupFinalizar(null, { comissaoPlataforma: 0, valorMotorista: 0 });
      await service.finalizar('corrida-1', 5, 10, 999999);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 0,
        tarifaBase: 0,
      }));
      // o valor do cliente nunca chega no cálculo de comissão
      expect(mockBillingService.calculateCommission).toHaveBeenCalledWith('tenant-A', 0);
    });

    // M-04: com categoria precificada (fonte legítima do Franqueado), a tarifa
    // sai da categoria — não do corpo.
    it('M-04: usa a precificação da categoria quando não há PricingRule (valor do corpo ignorado)', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, {
        categoriaId: 'cat-1', origemLat: -23.55, origemLng: -46.63, destinoLat: -23.50, destinoLng: -46.63,
      });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(null);
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', baseFare: 7, pricePerKm: 2, pricePerMinute: 0, minimumFare: 5 });
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 4.25, valorMotorista: 12.75 });
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      // P0-10: a distância é a medida no servidor (rota real, sem trilha) — 5 km
      mockRotaEstimativa.calcular.mockResolvedValueOnce({ distanciaKm: 5, tempoMin: 12, fonteRota: 'ROTA_REAL', polyline: null });

      await service.finalizar('corrida-1', 40, 10, 999999);

      // 7 + 5*2 = 17 (os 40 km do app nunca entram)
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ valorTotal: 17, tarifaBase: 17 }));
    });

    it('Split 2 — notifica o passageiro (push) quando a corrida finaliza', async () => {
      setupFinalizar(25.0, { comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1', fcmToken: 'token-pass-1' });
      await service.finalizar('corrida-1', 5, 10, 999);
      await new Promise((resolve) => setImmediate(resolve)); // notificarPassageiroFinalizacao roda em background (void)
      expect(mockNotificationsService.notifyRideFinished).toHaveBeenCalledWith('token-pass-1', 'user-pass-1', 'tenant-A', 'corrida-1', '25.00');
    });

    it('P1-08 — dispara o recibo por e-mail ao passageiro no fechamento', async () => {
      setupFinalizar(25.0, { comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      mockReciboService.enviarAoFinalizar.mockClear();
      await service.finalizar('corrida-1', 5, 10, 999);
      expect(mockReciboService.enviarAoFinalizar).toHaveBeenCalledWith('corrida-1');
    });

    it('P0-21 — notificação do passageiro vai pelo users.id; passageiro sem conta (userId null) não é notificado', async () => {
      setupFinalizar(25.0, { comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: null, fcmToken: 'token-pass-1' });
      await service.finalizar('corrida-1', 5, 10, 999);
      await new Promise((resolve) => setImmediate(resolve));
      expect(mockNotificationsService.notifyRideFinished).not.toHaveBeenCalled();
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

    it('F6-01 — corrida já finalizada (retry) → 409 CORRIDA_JA_FINALIZADA, que o app trata como sucesso', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA));
      await expect(service.finalizar('corrida-1', 5, 10, 100)).rejects.toMatchObject({
        status: 409, response: expect.objectContaining({ code: 'CORRIDA_JA_FINALIZADA', corridaId: 'corrida-1' }),
      });
      expect(mockCorridasRepo.manager.transaction).not.toHaveBeenCalled();
    });
  });

  // Fecha o ciclo funcional do cupom (auditoria de certificação 100%
  // produção) — desconto consumido de forma ATÔMICA no fechamento, sempre
  // absorvido pela comissão da plataforma (motorista nunca é afetado).
  describe('finalizar — Cupom (ciclo funcional completo)', () => {
    const setupComCupom = (
      commission: { comissaoPlataforma: number; valorMotorista: number },
      cupomResultado: { valido: boolean; desconto: number; mensagem: string; cupom?: any },
      usoResultado: { aplicado: boolean; motivo?: string },
    ) => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, {
        cupomId: 'cupom-1', cupomCodigo: 'PROMO10', categoriaId: 'cat-1',
      });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue(commission);
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      mockCuponsService.validarParaCorrida.mockResolvedValue(cupomResultado);
      mockCuponsService.registrarUsoAtomico.mockResolvedValue(usoResultado);
      return corrida;
    };

    it('aplica o desconto, capado na comissão da plataforma — motorista NUNCA é afetado', async () => {
      setupComCupom(
        { comissaoPlataforma: 20, valorMotorista: 80 },
        { valido: true, desconto: 15, mensagem: 'Cupom válido', cupom: { id: 'cupom-1' } },
        { aplicado: true },
      );

      await service.finalizar('corrida-1', 5, 10, 0);

      expect(mockCuponsService.registrarUsoAtomico).toHaveBeenCalledWith({
        cupomId: 'cupom-1', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 15,
      }, expect.anything()); // P0-09: consumido na transação do fechamento
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 85,           // 100 - 15
        comissaoPlataforma: 5,    // 20 - 15 (a comissão absorve o desconto)
        valorMotorista: 80,       // intacto — nunca sai do bolso do motorista
        descontoCupom: 15,
      }));
    });

    it('desconto maior que a comissão é capado nela — nunca invade o repasse do motorista', async () => {
      setupComCupom(
        { comissaoPlataforma: 20, valorMotorista: 80 },
        { valido: true, desconto: 50, mensagem: 'Cupom válido', cupom: { id: 'cupom-1' } }, // cupom de 50% sobre 100
        { aplicado: true },
      );

      await service.finalizar('corrida-1', 5, 10, 0);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 80,           // 100 - 20 (capado, não 100 - 50)
        comissaoPlataforma: 0,    // nunca negativa
        valorMotorista: 80,       // protegido
        descontoCupom: 20,
      }));
    });

    it('valida o cupom contra o TENANT/CATEGORIA da própria corrida (nunca do requester)', async () => {
      setupComCupom(
        { comissaoPlataforma: 20, valorMotorista: 80 },
        { valido: true, desconto: 15, mensagem: 'Cupom válido', cupom: { id: 'cupom-1' } },
        { aplicado: true },
      );

      await service.finalizar('corrida-1', 5, 10, 0);

      expect(mockCuponsService.validarParaCorrida).toHaveBeenCalledWith(expect.objectContaining({
        codigo: 'PROMO10', tenantId: 'tenant-A', categoriaId: 'cat-1', passageiroId: 'pass-1', valorCorrida: 100,
      }));
    });

    // Concorrência real: duas corridas do mesmo passageiro/mesmo cupom
    // terminando quase juntas — a SEGUNDA a chegar em registrarUsoAtomico
    // perde a corrida (limite esgotado pela primeira) e finaliza sem
    // desconto, nunca bloqueada por causa disso.
    it('cupom esgotado por uma corrida concorrente entre create() e finalizar() — fecha normalmente, sem desconto', async () => {
      setupComCupom(
        { comissaoPlataforma: 20, valorMotorista: 80 },
        { valido: true, desconto: 15, mensagem: 'Cupom válido', cupom: { id: 'cupom-1' } },
        { aplicado: false, motivo: 'Limite total de uso esgotado' }, // perdeu a corrida pelo lock
      );

      const resultado = await service.finalizar('corrida-1', 5, 10, 0);

      expect(resultado.status).toBe(CorridaStatus.FINALIZADA); // nunca bloqueia o fechamento
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 100,          // valor cheio — desconto não foi consumido
        comissaoPlataforma: 20,   // comissão intacta
        descontoCupom: null,
      }));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
        event: 'SECURITY_EVENT',
        metadata: expect.objectContaining({ tipo: 'CUPOM_NAO_APLICADO_NO_FECHAMENTO', motivo: 'Limite total de uso esgotado' }),
      }));
    });

    it('cupom que deixou de ser válido no fechamento (expirou/desativado no meio da corrida) — fecha sem desconto', async () => {
      setupComCupom(
        { comissaoPlataforma: 20, valorMotorista: 80 },
        { valido: false, desconto: 0, mensagem: 'Cupom expirado' },
        { aplicado: false },
      );

      await service.finalizar('corrida-1', 5, 10, 0);

      expect(mockCuponsService.registrarUsoAtomico).not.toHaveBeenCalled(); // nunca consome um cupom que a revalidação já recusou
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 100, comissaoPlataforma: 20, descontoCupom: null,
      }));
    });

    it('corrida sem cupom não chama CuponsService (comportamento idêntico ao anterior — zero regressão)', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO); // sem cupomId
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(25.0);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      mockMotoristasRepo.findOne.mockResolvedValue(null);

      await service.finalizar('corrida-1', 5, 10, 0);

      expect(mockCuponsService.validarParaCorrida).not.toHaveBeenCalled();
      expect(mockCuponsService.registrarUsoAtomico).not.toHaveBeenCalled();
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 25.0, comissaoPlataforma: 5.0, valorMotorista: 20.0, descontoCupom: null,
      }));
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

  describe('finalizar — Estado 09 (repasses motorista/franquia)', () => {
    it('DEC-01 / D1 — credita o motorista e a comissão INTEIRA à franquia; a Matriz não recebe nada da corrida', async () => {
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
      // D1: a franquia fica com a comissão inteira (20), mesmo com uma regra
      // operacional legada que ainda diga "5% Matriz" — nenhum ROYALTY por
      // corrida, nenhum crédito/débito em carteira que não seja motorista ou franquia.
      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({
        ownerId: 'tenant-A', amount: 20, referenceId: 'corrida-1',
      }));
      expect(mockWalletsService.registrarRoyalty).not.toHaveBeenCalled();
      const donos = mockWalletsService.creditSettlement.mock.calls.map((c: any[]) => c[0].ownerId);
      expect(new Set(donos)).toEqual(new Set(['motorista-1', 'tenant-A']));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'RIDE_COMPLETED' }));
    });

    // Regra de negócio (pagamentos/carteiras): corrida em DINHEIRO — o motorista
    // já tem o valor em mãos; a carteira não recebe o repasse e é debitada do
    // que é devido à franquia. Franquia/Matriz recebem exatamente como em Pix.
    it('DINHEIRO + Porcentagem: não credita o repasse e debita a comissão da carteira do motorista', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1', pagamentoMetodo: 'DINHEIRO' as any });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', email: 'm@x.com', name: 'Motorista' });
      mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 15, percentualMatriz: 5, modeloOperacao: 'PERCENTUAL' });

      await service.finalizar('corrida-1', 10, 20, 100);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'motorista-1' }));
      expect(mockWalletsService.debitarComissaoCorridaDinheiro).toHaveBeenCalledWith({
        motoristaId: 'motorista-1', tenantId: 'tenant-A', amount: 20, corridaId: 'corrida-1',
      });
      // franquia: idêntico ao caminho Pix/cartão; a Matriz não recebe (D1)
      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'tenant-A', amount: 20, referenceId: 'corrida-1' }));
      expect(mockWalletsService.registrarRoyalty).not.toHaveBeenCalled();
      expect(mockNotificationsService.notifyEarnings).not.toHaveBeenCalled();
    });

    it('DINHEIRO + Diária/Mensalidade (comissão 0): a carteira do motorista não se mexe', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1', pagamentoMetodo: 'DINHEIRO' as any });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 0, valorMotorista: 100 });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', email: 'm@x.com', name: 'Motorista' });

      await service.finalizar('corrida-1', 10, 20, 100);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
      expect(mockWalletsService.debitarComissaoCorridaDinheiro).not.toHaveBeenCalled();
      expect(mockWalletsService.registrarRoyalty).not.toHaveBeenCalled();
    });

    it('Pix/cartão continuam creditando o repasse na finalização, disponível na hora', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1', pagamentoMetodo: 'PIX' as any });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', email: 'm@x.com', name: 'Motorista' });

      await service.finalizar('corrida-1', 10, 20, 100);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'motorista-1', amount: 80, referenceId: 'corrida-1' }));
      expect(mockWalletsService.debitarComissaoCorridaDinheiro).not.toHaveBeenCalled();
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

    it('RN-065 — comissão pela modalidade EM DIA na data do início da viagem; fallback = % da franquia da Regra Operacional', async () => {
      const iniciadoAt = new Date(Date.now() - 15 * 60_000);
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1', categoriaId: 'cat-1', iniciadoAt });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockServiceCategoriesRepo.findOne.mockResolvedValue(null);
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 22, percentualMatriz: 0 });
      mockBillingService.calcularComissaoNoFechamento.mockResolvedValueOnce({ comissaoPlataforma: 22, valorMotorista: 78, billingType: 'DEFAULT', rateApplied: 22, emDia: false, motivo: 'DIARIA_NAO_PAGA' });
      mockMotoristasRepo.findOne.mockResolvedValue(null);

      await service.finalizar('corrida-1', 0, 0, 0);

      expect(mockOperationalRulesService.resolve).toHaveBeenCalledWith('tenant-A', 'cat-1');
      expect(mockBillingService.calcularComissaoNoFechamento).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-A', driverId: 'motorista-1', valor: 100, referencia: iniciadoAt, percentualSemPlanoEmDia: 22,
      }));
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ valorMotorista: 78, comissaoPlataforma: 22 }));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
        event: 'SECURITY_EVENT', metadata: expect.objectContaining({ tipo: 'COMISSAO_SEM_PLANO_EM_DIA', motivo: 'DIARIA_NAO_PAGA' }),
      }));
    });

    it('Progressão — benefício do nível: desconto em pontos percentuais na comissão, com evento', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1', categoriaId: 'cat-1', iniciadoAt: new Date() });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockServiceCategoriesRepo.findOne.mockResolvedValue(null);
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 22, percentualMatriz: 0 });
      mockBillingService.calcularComissaoNoFechamento.mockResolvedValueOnce({ comissaoPlataforma: 22, valorMotorista: 78, billingType: 'COMMISSION', rateApplied: 22, emDia: true, motivo: 'PLANO' });
      mockProgressao.descontoComissao.mockResolvedValueOnce({ descontoPp: 2, nivel: 'OURO' });
      mockMotoristasRepo.findOne.mockResolvedValue(null);

      await service.finalizar('corrida-1', 0, 0, 0);

      expect(mockProgressao.descontoComissao).toHaveBeenCalledWith('tenant-A', 'motorista-1');
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ valorMotorista: 80, comissaoPlataforma: 20, comissaoPercentual: 20 }));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
        event: 'COMMISSION_LEVEL_DISCOUNT', metadata: expect.objectContaining({ nivel: 'OURO', descontoPp: 2, percentualOriginal: 22, percentualAplicado: 20 }),
      }));
    });

    it('Progressão — sem benefício ativo (desconto 0) a comissão fica intacta', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1', categoriaId: 'cat-1', iniciadoAt: new Date() });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockServiceCategoriesRepo.findOne.mockResolvedValue(null);
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 22, percentualMatriz: 0 });
      mockBillingService.calcularComissaoNoFechamento.mockResolvedValueOnce({ comissaoPlataforma: 22, valorMotorista: 78, billingType: 'COMMISSION', rateApplied: 22, emDia: true, motivo: 'PLANO' });
      mockProgressao.descontoComissao.mockResolvedValueOnce({ descontoPp: 0, nivel: 'PRATA' });
      mockMotoristasRepo.findOne.mockResolvedValue(null);

      await service.finalizar('corrida-1', 0, 0, 0);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ valorMotorista: 78, comissaoPlataforma: 22, comissaoPercentual: 22 }));
    });
    // RN-064 — corrida em dinheiro: confirmação, troco, "não pagou", limite de dívida.
    describe('RN-064 — corrida em dinheiro', () => {
      const finalizadaDinheiro = (over: Partial<Corrida> = {}) => makeCorrida(CorridaStatus.FINALIZADA, {
        motoristaId: 'motorista-1', pagamentoMetodo: PagamentoMetodo.DINHEIRO, valorTotal: 47.5, comissaoPlataforma: 9.5, dinheiroStatus: 'PENDENTE', ...over,
      });
      beforeEach(() => {
        mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-mot', tenantId: 'tenant-A' });
      });

      it('fechamento de corrida em dinheiro nasce com dinheiroStatus PENDENTE', async () => {
        const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { pagamentoMetodo: PagamentoMetodo.DINHEIRO });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
        mockPricingService.calculateFare.mockResolvedValue(30);
        await service.finalizar('corrida-1', 0, 0, 0);
        expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ dinheiroStatus: 'PENDENTE' }));
      });

      it('recebido: troco calculado no servidor (valor recebido − total), UPDATE condicional em PENDENTE', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro());
        await service.confirmarDinheiroComoMotorista('corrida-1', 'user-mot', { recebido: true, valorRecebido: 50 });
        expect(mockCorridasRepo.update).toHaveBeenCalledWith(
          { id: 'corrida-1', dinheiroStatus: 'PENDENTE' },
          expect.objectContaining({ dinheiroStatus: 'RECEBIDO', dinheiroValorRecebido: 50, dinheiroTroco: 2.5, pagamentoStatus: PagamentoStatus.APROVADO }),
        );
      });

      it('valor recebido menor que o total → 400 DINHEIRO_VALOR_MENOR (nada gravado)', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro());
        await expect(service.confirmarDinheiroComoMotorista('corrida-1', 'user-mot', { recebido: true, valorRecebido: 40 }))
          .rejects.toMatchObject({ response: expect.objectContaining({ code: 'DINHEIRO_VALOR_MENOR' }) });
        expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      });

      it('só o motorista da corrida confirma; corrida que não é em dinheiro é recusada', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro({ motoristaId: 'outro' }));
        await expect(service.confirmarDinheiroComoMotorista('corrida-1', 'user-mot', { recebido: true })).rejects.toThrow(ForbiddenException);
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro({ pagamentoMetodo: PagamentoMetodo.PIX }));
        await expect(service.confirmarDinheiroComoMotorista('corrida-1', 'user-mot', { recebido: true })).rejects.toThrow(BadRequestException);
      });

      it('não pagou: devolve a comissão ao motorista, estorna a retenção da franquia e audita', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro());
        await service.confirmarDinheiroComoMotorista('corrida-1', 'user-mot', { recebido: false });
        expect(mockCorridasRepo.update).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ dinheiroStatus: 'NAO_PAGO', dinheiroTroco: null, pagamentoStatus: PagamentoStatus.RECUSADO }));
        expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({
          ownerId: 'motorista-1', amount: 9.5, referenceId: 'corrida-1', type: 'ESTORNO',
        }));
        expect(mockWalletsService.reverseSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'tenant-A', amount: 9.5, referenceId: 'corrida-1' }));
        expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CORRIDA_DINHEIRO_NAO_PAGO' }));
      });

      it('retry do mesmo registro é sucesso idempotente; registro diferente depois → 409', async () => {
        mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });
        mockCorridasRepo.findOne.mockResolvedValueOnce(finalizadaDinheiro()).mockResolvedValueOnce(finalizadaDinheiro({ dinheiroStatus: 'RECEBIDO' }));
        await expect(service.confirmarDinheiroComoMotorista('corrida-1', 'user-mot', { recebido: true })).resolves.toMatchObject({ dinheiroStatus: 'RECEBIDO' });
        mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });
        mockCorridasRepo.findOne.mockResolvedValueOnce(finalizadaDinheiro()).mockResolvedValueOnce(finalizadaDinheiro({ dinheiroStatus: 'RECEBIDO' }));
        await expect(service.confirmarDinheiroComoMotorista('corrida-1', 'user-mot', { recebido: false })).rejects.toThrow(ConflictException);
      });

      it('liquidação de corrida marcada "não pagou" não debita o motorista nem credita a franquia', async () => {
        mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[
          { id: 'outbox-1', tenant_id: 'tenant-A', corrida_id: 'corrida-1', tentativas: 0, payload: { comissaoPlataforma: 9.5, valorMotorista: 38, valorFranquiaServicos: 0, splitsServicosPersonalizados: [] } },
        ], 1]);
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro({ dinheiroStatus: 'NAO_PAGO' }));
        await service.processarLiquidacoesPendentes(10);
        expect(mockWalletsService.debitarComissaoCorridaDinheiro).not.toHaveBeenCalled();
        expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
      });

      it('dívida passou do limite da franquia → motorista bloqueado (OFFLINE) e SECURITY_EVENT', async () => {
        mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[
          { id: 'outbox-1', tenant_id: 'tenant-A', corrida_id: 'corrida-1', tentativas: 0, payload: { comissaoPlataforma: 9.5, valorMotorista: 38, valorFranquiaServicos: 0, splitsServicosPersonalizados: [] } },
        ], 1]);
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro());
        mockSettingsService.findAll.mockResolvedValue({ CORRIDAS_CONFIG: JSON.stringify({ limiteDividaMotorista: 100 }) });
        mockWalletsService.debitarComissaoCorridaDinheiro.mockResolvedValueOnce({ balanceAfter: -105 });
        await service.processarLiquidacoesPendentes(10);
        expect(mockMotoristasRepo.update).toHaveBeenCalledWith('motorista-1', { bloqueioDividaLimite: 100, onlineStatus: 'OFFLINE' });
        expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ tipo: 'MOTORISTA_BLOQUEADO_LIMITE_DIVIDA' }) }));
        mockSettingsService.findAll.mockResolvedValue({});
      });

      it('dívida dentro do limite (padrão R$ 200) não bloqueia', async () => {
        mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[
          { id: 'outbox-1', tenant_id: 'tenant-A', corrida_id: 'corrida-1', tentativas: 0, payload: { comissaoPlataforma: 9.5, valorMotorista: 38, valorFranquiaServicos: 0, splitsServicosPersonalizados: [] } },
        ], 1]);
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro());
        mockWalletsService.debitarComissaoCorridaDinheiro.mockResolvedValueOnce({ balanceAfter: -150 });
        await service.processarLiquidacoesPendentes(10);
        expect(mockMotoristasRepo.update).not.toHaveBeenCalledWith('motorista-1', expect.objectContaining({ bloqueioDividaLimite: expect.anything() }));
      });

      it('passageiro com corrida em dinheiro não paga não solicita outra (409 DIVIDA_CORRIDA_DINHEIRO)', async () => {
        mockCorridasRepo.manager.query.mockResolvedValueOnce([{ id: 'corrida-velha', valor_total: '47.50' }]);
        await expect(service.dividaDinheiroDoPassageiro('pass-1')).resolves.toEqual({ id: 'corrida-velha', valorTotal: 47.5 });
      });

      it('TELA-32 — resumo reabrível só do motorista da corrida e só FINALIZADA', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro({ tarifaBase: 47.5, tarifaDinamicaMultiplicador: 1, comissaoPercentual: 20, modeloCobranca: 'COMMISSION' }));
        const r = await service.resumoComoMotorista('corrida-1', 'user-mot');
        expect(r).toMatchObject({ total: 47.5, ganhoMotorista: 38, comissao: { valor: 9.5, percentual: 20, modelo: 'COMMISSION' } });
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro({ motoristaId: 'outro' }));
        await expect(service.resumoComoMotorista('corrida-1', 'user-mot')).rejects.toThrow(ForbiddenException);
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro({ status: CorridaStatus.EM_ANDAMENTO }));
        await expect(service.resumoComoMotorista('corrida-1', 'user-mot')).rejects.toThrow(BadRequestException);
      });

      it('regularizar: só a partir de NAO_PAGO, no tenant do operador', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(finalizadaDinheiro({ dinheiroStatus: 'NAO_PAGO' }));
        await service.regularizarDinheiro('corrida-1', { ...tenantAdmin, sub: 'op-1' } as any);
        expect(mockCorridasRepo.update).toHaveBeenCalledWith({ id: 'corrida-1', dinheiroStatus: 'NAO_PAGO' }, { dinheiroStatus: 'REGULARIZADO' });
        await expect(service.regularizarDinheiro('corrida-1', { ...otherTenantAdmin, sub: 'op-2' } as any)).rejects.toThrow(ForbiddenException);
      });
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

    // RN-058: a taxa de espera é a fechada pelo servidor no embarque
    // (corrida.taxaEspera); o valor que o app mandar (999) é ignorado.
    it('soma pedágios e a taxa de espera do servidor ao valor final cobrado', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { taxaEspera: 3 });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 24, valorMotorista: 96 });

      await service.finalizar('corrida-1', 10, 20, 100, 5, 999);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 108, pedagios: 5, taxaEspera: 3,
      }));
      expect(mockBillingService.calculateCommission).toHaveBeenCalledWith('tenant-A', 108);
    });

    it('reconcilia o pagamento com o valor FINAL (Sprint de Hardening do Dashboard — Etapa 3)', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { taxaEspera: 3 }); // RN-058: espera fechada no embarque
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 24, valorMotorista: 96 });

      await service.finalizar('corrida-1', 10, 20, 100, 5, 3);
      await new Promise((r) => setImmediate(r)); // deixa o void best-effort resolver

      expect(mockPaymentsService.reconcileForFinalizedRide).toHaveBeenCalledWith(expect.objectContaining({
        rideId: 'corrida-1', valorTotal: 108, valorMotorista: 96, comissaoPlataforma: 24,
      }));
    });
  });

  // Missão Enterprise Gold (achado L — Outbox pattern, fim do fire-and-forget puro)
  describe('finalizar — Outbox de liquidação (achado L)', () => {
    it('grava o evento no outbox NA MESMA transação que finaliza a corrida, quando há motorista', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', email: 'm@x.com', name: 'Motorista' });

      await service.finalizar('corrida-1', 10, 20, 100);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockCorridasRepo.manager.transaction).toHaveBeenCalled();
      expect(mockSettlementOutboxRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        corridaId: 'corrida-1', tenantId: 'tenant-A', status: 'PENDENTE',
        payload: expect.objectContaining({ comissaoPlataforma: 20, valorMotorista: 80 }),
      }));
      expect(mockSettlementOutboxRepo.save).toHaveBeenCalled();
    });

    it('marca o evento como PROCESSADO assim que o caminho rápido (liquidarRepasses) termina com sucesso', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO, { motoristaId: 'motorista-1' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', email: 'm@x.com', name: 'Motorista' });
      mockSettlementOutboxRepo.save.mockResolvedValueOnce({ id: 'outbox-77' });

      await service.finalizar('corrida-1', 10, 20, 100);
      await new Promise((resolve) => setImmediate(resolve));
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockSettlementOutboxRepo.update).toHaveBeenCalledWith('outbox-77', expect.objectContaining({ status: 'PROCESSADO' }));
    });

    it('sem motoristaId, não grava nenhum evento de outbox', async () => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO); // sem motorista
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockBillingService.calculateCommission.mockResolvedValue({ comissaoPlataforma: 20, valorMotorista: 80 });

      await service.finalizar('corrida-1', 10, 20, 100);

      expect(mockSettlementOutboxRepo.create).not.toHaveBeenCalled();
    });
  });

  describe('processarLiquidacoesPendentes — reconciliação real (achado L)', () => {
    it('processa um evento reivindicado e marca PROCESSADO', async () => {
      // Missão Enterprise Gold — bug real achado ao vivo: o driver Postgres do
      // TypeORM devolve `manager.query()` como tupla [rows, rowCount] pra um
      // UPDATE...RETURNING (nunca só o array de linhas) — o mock replica essa
      // forma real, não a assumida ingenuamente antes da correção.
      mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[
        { id: 'outbox-1', tenant_id: 'tenant-A', corrida_id: 'corrida-1', tentativas: 0,
          payload: { comissaoPlataforma: 20, valorMotorista: 80, valorFranquiaServicos: 0, splitsServicosPersonalizados: [] } },
      ], 1]);
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, { motoristaId: 'motorista-1' }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', email: 'm@x.com', name: 'Motorista' });
      mockOperationalRulesService.resolve.mockResolvedValue({ percentualFranquia: 15, percentualMatriz: 5, modeloOperacao: 'PERCENTUAL' });

      const resultado = await service.processarLiquidacoesPendentes(10);

      expect(resultado).toEqual({ processados: 1, falharam: 0 });
      expect(mockWalletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'motorista-1', amount: 80 }));
      expect(mockSettlementOutboxRepo.update).toHaveBeenCalledWith('outbox-1', expect.objectContaining({ status: 'PROCESSADO' }));
    });

    it('reagenda com backoff quando a liquidação falha, sem esgotar as tentativas', async () => {
      mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[
        { id: 'outbox-1', tenant_id: 'tenant-A', corrida_id: 'corrida-1', tentativas: 1,
          payload: { comissaoPlataforma: 20, valorMotorista: 80, valorFranquiaServicos: 0, splitsServicosPersonalizados: [] } },
      ], 1]);
      mockCorridasRepo.findOne.mockRejectedValue(new Error('corrida sumiu'));

      const resultado = await service.processarLiquidacoesPendentes(10);

      expect(resultado).toEqual({ processados: 0, falharam: 1 });
      expect(mockSettlementOutboxRepo.update).toHaveBeenCalledWith('outbox-1', expect.objectContaining({
        status: 'PENDENTE', tentativas: 2, ultimoErro: expect.stringContaining('corrida sumiu'),
      }));
    });

    it('move pra FALHA_PERMANENTE (DLQ) depois de esgotar as tentativas — nunca some silenciosamente', async () => {
      mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[
        { id: 'outbox-1', tenant_id: 'tenant-A', corrida_id: 'corrida-1', tentativas: 4,
          payload: { comissaoPlataforma: 20, valorMotorista: 80, valorFranquiaServicos: 0, splitsServicosPersonalizados: [] } },
      ], 1]);
      mockCorridasRepo.findOne.mockRejectedValue(new Error('erro persistente'));

      await service.processarLiquidacoesPendentes(10);

      expect(mockSettlementOutboxRepo.update).toHaveBeenCalledWith('outbox-1', expect.objectContaining({ status: 'FALHA_PERMANENTE', tentativas: 5 }));
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SETTLEMENT_OUTBOX_DLQ' }));
    });

    // F6-04 — captura da Carteira dentro da liquidação: o outbox repete.
    it('F6-04 — corrida paga com a Carteira: a liquidação captura a reserva pelo valor final antes de repassar', async () => {
      mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[
        { id: 'outbox-1', tenant_id: 'tenant-A', corrida_id: 'corrida-1', tentativas: 0,
          payload: { comissaoPlataforma: 5, valorMotorista: 20, valorFranquiaServicos: 0, splitsServicosPersonalizados: [] } },
      ], 1]);
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, {
        motoristaId: 'motorista-1', pagamentoMetodo: PagamentoMetodo.CARTEIRA_DIGITAL, valorTotal: 25, carteiraReservaValor: 30,
      }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1' });
      const ordem: string[] = [];
      mockWalletsService.capturarReservaCorrida.mockImplementationOnce(async () => { ordem.push('captura'); return null; });
      mockWalletsService.creditSettlement.mockImplementation(async (p: any) => { ordem.push(`credito:${p.ownerId}`); return null; });

      await service.processarLiquidacoesPendentes(10);

      expect(mockWalletsService.capturarReservaCorrida).toHaveBeenCalledWith({
        passageiroId: 'pass-1', tenantId: 'tenant-A', corridaId: 'corrida-1', reserva: 30, valorFinal: 25,
      });
      expect(ordem[0]).toBe('captura');
      mockWalletsService.creditSettlement.mockResolvedValue(null);
    });

    it('F6-04 — falha na captura da Carteira não repassa e reagenda o evento (retry com recuo)', async () => {
      mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[
        { id: 'outbox-1', tenant_id: 'tenant-A', corrida_id: 'corrida-1', tentativas: 0,
          payload: { comissaoPlataforma: 5, valorMotorista: 20, valorFranquiaServicos: 0, splitsServicosPersonalizados: [] } },
      ], 1]);
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, {
        motoristaId: 'motorista-1', pagamentoMetodo: PagamentoMetodo.CARTEIRA_DIGITAL, valorTotal: 25, carteiraReservaValor: 30,
      }));
      mockWalletsService.capturarReservaCorrida.mockRejectedValueOnce(new Error('deadlock'));

      const r = await service.processarLiquidacoesPendentes(10);

      expect(r).toEqual({ processados: 0, falharam: 1 });
      expect(mockWalletsService.creditSettlement).not.toHaveBeenCalled();
      expect(mockSettlementOutboxRepo.update).toHaveBeenCalledWith('outbox-1', expect.objectContaining({ status: 'PENDENTE', tentativas: 1 }));
    });

    it('sem nada pendente, não faz nada', async () => {
      mockSettlementOutboxRepo.manager.query.mockResolvedValueOnce([[], 0]);
      const resultado = await service.processarLiquidacoesPendentes(10);
      expect(resultado).toEqual({ processados: 0, falharam: 0 });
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

    // 2ª passada (verificação): trava atômica no cancelamento.
    it('NEW-02: claim atômico perdido (outra req já cancelou) → ConflictException, sem reversão/evento duplicados', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU)).rejects.toThrow(ConflictException);
      expect(mockRideEventsService.registrar).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'RIDE_CANCELLED' }));
    });

    it('NEW-02: o claim de cancelamento usa UPDATE condicional por status', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO);
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });
      await service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ status: CorridaStatus.CANCELADA }),
      );
    });

    // ─── P-04: só o dono cancela ────────────────────────────────────────────
    it('P-04: PASSENGER não cancela corrida de outro passageiro', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { passageiroId: 'pass-DONO', tenantId: 'tenant-A' }));
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-INTRUSO', userId: 'user-intruso' });
      await expect(
        service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU, undefined, { sub: 'user-intruso', role: Role.PASSENGER, tenantId: 'tenant-A' } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('P-04: PASSENGER dono cancela normalmente + rastro cancelledBy', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA, { passageiroId: 'pass-DONO', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-DONO', userId: 'user-dono' });
      await service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU, undefined, { sub: 'user-dono', role: Role.PASSENGER, tenantId: 'tenant-A' } as any);
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
        event: 'RIDE_CANCELLED',
        metadata: expect.objectContaining({ cancelledBy: 'user-dono', cancelledByRole: Role.PASSENGER }),
      }));
    });

    it('P-04: DRIVER não cancela corrida que não é dele', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'drv-DONO', tenantId: 'tenant-A' }));
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'drv-INTRUSO', userId: 'user-drv-intruso' });
      await expect(
        service.cancelar('corrida-1', CancelamentoMotivo.MOTORISTA_CANCELOU, undefined, { sub: 'user-drv-intruso', role: Role.DRIVER, tenantId: 'tenant-A' } as any),
      ).rejects.toThrow(ForbiddenException);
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

      expect(mockNotificationsService.notifyRideCancelled).not.toHaveBeenCalledWith('token-1', 'user-1', expect.anything(), expect.anything(), expect.anything());
    });

    it('não notifica quando a corrida ainda não tinha motorista designado', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA); // motoristaId null por padrão
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });

      await service.cancelar('corrida-1', CancelamentoMotivo.TEMPO_ESGOTADO);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockMotoristasRepo.findOne).not.toHaveBeenCalled();
    });

    // ─── P0-22 / PUSH-02 — push ao passageiro em cancelamento ──────────────
    describe('P0-22 / PUSH-02 — push ao passageiro em cancelamento', () => {
      const cancelarComo = async (motivo: CancelamentoMotivo, requester?: any) => {
        const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'motorista-1', passageiroId: 'pass-1' });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });
        mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', fcmToken: 'token-1' });
        mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1', fcmToken: 'token-pass-1' });
        await service.cancelar('corrida-1', motivo, undefined, requester);
        await new Promise((resolve) => setImmediate(resolve));
      };

      // RN-056 (Etapa 5) — a desistência do motorista antes do embarque
      // devolve a corrida à busca: o passageiro recebe o push de redespacho
      // (na conta dele), não o de cancelamento.
      it('motorista desiste → passageiro recebe push de redespacho (conta do passageiro)', async () => {
        mockCorridasRepo.update.mockResolvedValue({ affected: 1 });
        await cancelarComo(CancelamentoMotivo.MOTORISTA_CANCELOU, { sub: 'user-1', role: Role.DRIVER, tenantId: 'tenant-A' });
        await new Promise((resolve) => setImmediate(resolve));
        expect(mockNotificationsService.notifyRideRedispatched).toHaveBeenCalledWith('token-pass-1', 'user-pass-1', 'tenant-A', 'corrida-1');
        expect(mockNotificationsService.notifyRideCancelled).not.toHaveBeenCalledWith(
          expect.anything(), 'user-pass-1', expect.anything(), expect.anything(), expect.anything(), expect.anything(),
        );
      });

      // Achado no e2e da Etapa 9 com RLS real: o redespacho nascia no contexto
      // de POSSE do motorista que desistiu, onde `rls_posse` de `motoristas` só
      // mostra a própria linha — o motor não via ninguém para convocar. A busca
      // tem que rodar no escopo do TENANT da corrida, nunca no do motorista.
      it('motorista desiste → o redespacho roda no escopo do tenant da corrida, não na posse do motorista', async () => {
        mockCorridasRepo.update.mockResolvedValue({ affected: 1 });
        const contextos: unknown[] = [];
        mockDispatchService.resolveEffectiveDispatchConfig.mockImplementationOnce(async () => {
          contextos.push(contextoRls());
          return { metodo: 'PROXIMIDADE', tempoAceiteSeg: 15, raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1, tempoEntreExpansoesSeg: 10, expandirAutomatico: true };
        });
        await executarComContexto(
          { tipo: 'posse', tenantId: 'tenant-A', userId: 'user-1', papel: Role.DRIVER, origem: 'teste' } as any,
          () => cancelarComo(CancelamentoMotivo.MOTORISTA_CANCELOU, { sub: 'user-1', role: Role.DRIVER, tenantId: 'tenant-A' }),
        );
        await new Promise((resolve) => setImmediate(resolve));
        expect(contextos).toEqual([expect.objectContaining({ tipo: 'tenant', tenantId: 'tenant-A', origem: 'despacho' })]);
      });

      it('cancelamento pela operação (sem requester) também avisa o passageiro', async () => {
        await cancelarComo(CancelamentoMotivo.REJEITADA_OPERACIONALMENTE);
        expect(mockNotificationsService.notifyRideCancelled).toHaveBeenCalledWith(
          'token-pass-1', 'user-pass-1', 'tenant-A', 'corrida-1', expect.any(String), CancelamentoMotivo.REJEITADA_OPERACIONALMENTE,
        );
      });

      it('o próprio passageiro cancelando não recebe push (nem com motivo diferente no corpo)', async () => {
        // RN-056: depois do aceite o passageiro só manda PASSAGEIRO_CANCELOU.
        mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1', fcmToken: 'token-pass-1' });
        await cancelarComo(CancelamentoMotivo.PASSAGEIRO_CANCELOU, { sub: 'user-pass-1', role: Role.PASSENGER, tenantId: 'tenant-A' });
        expect(mockNotificationsService.notifyRideCancelled).not.toHaveBeenCalledWith(
          expect.anything(), 'user-pass-1', expect.anything(), expect.anything(), expect.anything(), expect.anything(),
        );
      });
    });

    // Missão Enterprise Gold (achado C2 — Regras Operacionais, aplicarMulta/
    // permitirCancelamentoSemMulta)
    describe('Regras Operacionais (C2) — multa de cancelamento', () => {
      it('debita a multa real da carteira do passageiro quando o serviço tem aplicarMulta e o passageiro cancela', async () => {
        const corrida = makeCorrida(CorridaStatus.SOLICITADA, { serviceOptionIds: ['srv-1'], passageiroId: 'pass-1' });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'VIP', config: { regras: { aplicarMulta: true }, multa: { valor: 15 } } }]);
        mockWalletsService.debitarSaldoInterno.mockResolvedValue(15);

        await service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU);
        await new Promise((resolve) => setImmediate(resolve));

        expect(mockWalletsService.debitarSaldoInterno).toHaveBeenCalledWith('pass-1', 15, expect.stringContaining('Multa de cancelamento'), 'tenant-A');
        expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ multaCancelamentoValor: 15 }));
      });

      it('não cobra nada quando permitirCancelamentoSemMulta está ligado', async () => {
        const corrida = makeCorrida(CorridaStatus.SOLICITADA, { serviceOptionIds: ['srv-1'], passageiroId: 'pass-1' });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'VIP', config: { regras: { aplicarMulta: true, permitirCancelamentoSemMulta: true }, multa: { valor: 15 } } }]);

        await service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU);
        await new Promise((resolve) => setImmediate(resolve));

        expect(mockWalletsService.debitarSaldoInterno).not.toHaveBeenCalled();
      });

      it('não cobra multa quando o cancelamento não foi do passageiro (ex.: franquia suspensa)', async () => {
        const corrida = makeCorrida(CorridaStatus.SOLICITADA, { serviceOptionIds: ['srv-1'], passageiroId: 'pass-1' });
        mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });
        mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'VIP', config: { regras: { aplicarMulta: true }, multa: { valor: 15 } } }]);

        await service.cancelar('corrida-1', CancelamentoMotivo.FRANQUIA_SUSPENSA);
        await new Promise((resolve) => setImmediate(resolve));

        expect(mockWalletsService.debitarSaldoInterno).not.toHaveBeenCalled();
      });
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

    // ─── P-06: passageiro só vê a própria corrida ─────────────────────────
    it('P-06: findOneComoPassageiro devolve a corrida quando é do passageiro logado', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-p1' });
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, { passageiroId: 'pass-1' }));
      const result = await service.findOneComoPassageiro('corrida-1', 'user-p1');
      expect(result.passageiroId).toBe('pass-1');
    });

    it('P-06: findOneComoPassageiro → 403 quando a corrida é de outro passageiro', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-p1' });
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, { passageiroId: 'outro-pass' }));
      await expect(service.findOneComoPassageiro('corrida-1', 'user-p1')).rejects.toThrow(ForbiddenException);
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

  describe('RN-074 — desempenho do motorista (getDesempenhoComoMotorista)', () => {
    it('taxa de aceitação = aceitas ÷ (aceitas + recusadas); cancelamento = canceladas ÷ aceitas; escopo pelo JWT e tenant', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', tenantId: 'tenant-1', rating: 4.8 });
      mockCorridasRepo.manager.query
        .mockResolvedValueOnce([{ aceitas: 8, finalizadas: 7, canceladas: 1, recusadas: 2 }])
        .mockResolvedValueOnce([{ total: 5 }]);

      const r = await service.getDesempenhoComoMotorista('user-1');

      expect(mockMotoristasRepo.findOne).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      const [sql, params] = mockCorridasRepo.manager.query.mock.calls[0];
      expect(sql).toContain('c.tenant_id = $3');
      expect(sql).toContain('motoristas_recusaram');
      expect(params[0]).toBe('motorista-1');
      expect(params[2]).toBe('tenant-1');
      expect(r).toEqual(expect.objectContaining({
        periodoDias: 30, aceitas: 8, recusadas: 2, ofertasRespondidas: 10, finalizadas: 7, canceladasPeloMotorista: 1,
        taxaAceitacao: 80, taxaCancelamento: 12.5, notaMedia: 4.8, totalAvaliacoes: 5,
      }));
    });

    it('sem oferta respondida nem avaliação: taxas e nota null (nunca 0% / 100% / 5.0 inventado)', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', tenantId: 'tenant-1', rating: 5 });
      mockCorridasRepo.manager.query
        .mockResolvedValueOnce([{ aceitas: 0, finalizadas: 0, canceladas: 0, recusadas: 0 }])
        .mockResolvedValueOnce([{ total: 0 }]);
      const r = await service.getDesempenhoComoMotorista('user-1');
      expect(r.taxaAceitacao).toBeNull();
      expect(r.taxaCancelamento).toBeNull();
      expect(r.notaMedia).toBeNull();
    });

    it('usuário que não é motorista: 403', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.getDesempenhoComoMotorista('user-x')).rejects.toThrow(ForbiddenException);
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

    // 2ª passada (verificação): chegar/concluir parada exigem o motorista atribuído.
    it('NEW-01: DRIVER não-atribuído não marca chegada em parada de corrida alheia (403)', async () => {
      const corrida = corridaComParadas({ motoristaId: 'driver-DONO', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-INTRUSO', tenantId: 'tenant-A', userId: 'user-intruso' });
      await expect(
        service.chegarNaParada('corrida-1', 0, { sub: 'user-intruso', role: Role.DRIVER, tenantId: 'tenant-A' } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('NEW-01: o motorista atribuído marca chegada normalmente', async () => {
      const corrida = corridaComParadas({ motoristaId: 'driver-DONO', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida).mockResolvedValueOnce(corrida);
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-DONO', tenantId: 'tenant-A', userId: 'user-dono' });
      await expect(
        service.chegarNaParada('corrida-1', 0, { sub: 'user-dono', role: Role.DRIVER, tenantId: 'tenant-A' } as any),
      ).resolves.toBeDefined();
    });

    it('finalizar rejeita corrida com parada pendente (não concluída)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(corridaComParadas());
      await expect(service.finalizar('corrida-1', 5, 10, 30)).rejects.toThrow(BadRequestException);
    });
  });

  describe('create — cotação travada (RN-041 / P0-12)', () => {
    const corpo = {
      origemEndereco: 'A', origemLat: -21.13, origemLng: -48.97, destinoEndereco: 'B', destinoLat: -21.15, destinoLng: -48.99,
      categoriaId: undefined, quoteId: '33333333-3333-4333-8333-333333333333',
    } as any;
    const passageiro = { role: Role.PASSENGER, sub: 'user-x', tenantId: 'tenant-real' } as any;

    beforeEach(() => {
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-real', tenantId: 'tenant-real' });
      const saved = { id: 'new-q', status: CorridaStatus.SOLICITADA, tenantId: 'tenant-real', passageiroId: 'pass-real' };
      mockCorridasRepo.create.mockImplementation((v: any) => ({ ...v, id: 'new-q' }));
      mockCorridasRepo.save.mockImplementation(async (v: any) => v);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
    });

    it('PASSENGER: exige cotação e a confere contra o tenant/passageiro do JWT e a corrida pedida', async () => {
      await service.create(corpo, passageiro);
      expect(mockCotacoes.resolverParaCriacao).toHaveBeenCalledWith(expect.objectContaining({
        quoteId: corpo.quoteId, exigida: true, tenantId: 'tenant-real', passageiroId: 'pass-real', entrada: corpo,
      }));
    });

    it('PASSENGER sem quoteId / cotação vencida: nada é criado', async () => {
      mockCotacoes.resolverParaCriacao.mockRejectedValueOnce(new BadRequestException({ code: 'COTACAO_EXPIRADA', message: 'x' }));
      await expect(service.create(corpo, passageiro)).rejects.toThrow(BadRequestException);
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });

    it('painel/atendimento: cotação não é obrigatória', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
      await service.create({ ...corpo, quoteId: undefined, tenantId: 'tenant-A', passageiroId: 'p1' }, tenantAdmin as any);
      expect(mockCotacoes.resolverParaCriacao).toHaveBeenCalledWith(expect.objectContaining({ exigida: false }));
    });

    it('grava cotacaoId/valorCotado e consome a cotação NA MESMA transação da corrida', async () => {
      mockCotacoes.resolverParaCriacao.mockResolvedValueOnce({ id: 'q-1', total: 37.9 });
      await service.create(corpo, passageiro);
      expect(mockCorridasRepo.create).toHaveBeenCalledWith(expect.objectContaining({ cotacaoId: 'q-1', valorCotado: 37.9 }));
      expect(mockCotacoes.consumir).toHaveBeenCalledWith(expect.objectContaining({ getRepository: expect.any(Function) }), 'q-1', 'new-q');
    });

    it('consumo concorrente (outra corrida levou a cotação): 409 e a corrida não sai da transação', async () => {
      mockCotacoes.resolverParaCriacao.mockResolvedValueOnce({ id: 'q-1', total: 37.9 });
      mockCotacoes.consumir.mockRejectedValueOnce(new ConflictException({ code: 'COTACAO_JA_USADA', message: 'x' }));
      await expect(service.create(corpo, passageiro)).rejects.toThrow(ConflictException);
      expect(mockDispatchService.resolve).not.toHaveBeenCalled();
    });

    it('cartão cobra o preço TRAVADO na cotação, não um recálculo', async () => {
      mockCotacoes.resolverParaCriacao.mockResolvedValueOnce({ id: 'q-1', total: 37.9 });
      mockPricingService.calculateFare.mockResolvedValue(999); // recálculo daria outro valor
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'new-q', tenantId: 'tenant-real', passageiroId: 'pass-real', status: CorridaStatus.SOLICITADA,
        origemLat: -21.13, origemLng: -48.97, destinoLat: -21.15, destinoLng: -48.99, valorCotado: 37.9, cotacaoId: 'q-1',
      });
      // Etapa 2 — cartão é pré-autorizado pelo roteador (cobrarCartaoCorrida).
      mockPaymentsService.cobrarCartaoCorrida.mockResolvedValueOnce({ situacao: 'GARANTIDO', payment: {} });
      await service.create({ ...corpo, pagamentoMetodo: PagamentoMetodo.CARTAO_CREDITO }, passageiro);
      expect(mockPaymentsService.cobrarCartaoCorrida).toHaveBeenCalledWith(expect.objectContaining({ amount: 37.9 }));
    });
  });

  describe('estimarCorrida — cobertura obrigatória (RN-043 / P0-13)', () => {
    const corpo = { tenantId: 'tenant-A', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49.0 };

    it('origem fora da área da franquia: 422 já na estimativa, sem calcular preço', async () => {
      mockGeofenceRulesService.assertCobertura.mockRejectedValueOnce(new UnprocessableEntityException({ code: 'FORA_DA_AREA_DE_COBERTURA', message: 'x' }));
      await expect(service.estimarCorrida(corpo)).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(mockGeofenceRulesService.assertCobertura).toHaveBeenCalledWith('tenant-A', { lat: -21.1, lng: -48.9 });
      expect(mockPricingService.calculateFare).not.toHaveBeenCalled();
    });

    it('cerca "sem embarque" na origem também barra a estimativa (não cota o que o create recusaria)', async () => {
      mockGeofenceRulesService.assertPermitido.mockRejectedValueOnce(new ConflictException('sem embarque'));
      await expect(service.estimarCorrida(corpo)).rejects.toBeInstanceOf(ConflictException);
      expect(mockGeofenceRulesService.assertPermitido).toHaveBeenCalledWith('tenant-A', null, { lat: -21.1, lng: -48.9 }, 'permitirEmbarque');
    });

    it('a resposta declara a situação da cobertura', async () => {
      mockPricingService.calculateFare.mockResolvedValue(30);
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);
      mockGeofenceRulesService.assertCobertura.mockResolvedValueOnce('DENTRO');
      await expect(service.estimarCorrida(corpo)).resolves.toMatchObject({ cobertura: 'DENTRO' });
    });

    it('create também exige cobertura (painel/atendimento/agendadas não passam pela cotação)', async () => {
      mockGeofenceRulesService.assertCobertura.mockRejectedValueOnce(new UnprocessableEntityException({ code: 'FORA_DA_AREA_DE_COBERTURA', message: 'x' }));
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
      await expect(service.create({
        origemEndereco: 'A', origemLat: -21.1, origemLng: -48.9, destinoEndereco: 'B', destinoLat: -21.2, destinoLng: -49.0,
        tenantId: 'tenant-A', passageiroId: 'p1',
      } as any, tenantAdmin as any)).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('COMP-F2-02 — categoria sem corridas intermunicipais', () => {
    const corpo = { tenantId: 'tenant-A', origemLat: -21.1, origemLng: -48.9, destinoLat: -22.9, destinoLng: -43.2, categoriaId: 'cat-1' };

    it('destino fora da área atendida: 409 CATEGORIA_SO_URBANA já na estimativa', async () => {
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', name: 'Moto', tenantId: 'tenant-A', active: true, allowsIntercity: false });
      mockGeofenceRulesService.cobertura.mockResolvedValueOnce('FORA');
      await expect(service.estimarCorrida(corpo)).rejects.toMatchObject({ response: expect.objectContaining({ code: 'CATEGORIA_SO_URBANA' }) });
      expect(mockGeofenceRulesService.cobertura).toHaveBeenCalledWith('tenant-A', { lat: -22.9, lng: -43.2 });
    });

    it('categoria intermunicipal ou área não configurada: não barra', async () => {
      mockPricingService.calculateFare.mockResolvedValue(30);
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', name: 'Exec', tenantId: 'tenant-A', active: true, allowsIntercity: true });
      await expect(service.estimarCorrida(corpo)).resolves.toBeDefined();
      expect(mockGeofenceRulesService.cobertura).not.toHaveBeenCalled();
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', name: 'Moto', tenantId: 'tenant-A', active: true, allowsIntercity: false });
      mockGeofenceRulesService.cobertura.mockResolvedValueOnce('NAO_CONFIGURADA');
      await expect(service.estimarCorrida(corpo)).resolves.toBeDefined();
    });

    it('create também barra (painel/atendimento não passam pela cotação)', async () => {
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', name: 'Moto', tenantId: 'tenant-A', active: true, allowsIntercity: false });
      mockGeofenceRulesService.cobertura.mockResolvedValueOnce('FORA');
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-A' });
      await expect(service.create({
        origemEndereco: 'A', origemLat: -21.1, origemLng: -48.9, destinoEndereco: 'B', destinoLat: -22.9, destinoLng: -43.2,
        tenantId: 'tenant-A', passageiroId: 'p1', categoriaId: 'cat-1',
      } as any, tenantAdmin as any)).rejects.toBeInstanceOf(ConflictException);
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('estimarCorrida — dinâmica geográfica (F2-05)', () => {
    it('manda origem e destino ao motor (regra dinâmica por área casa já na estimativa)', async () => {
      mockPricingService.calculateFare.mockResolvedValue(40);
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);
      await service.estimarCorrida({ tenantId: 'tenant-A', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49.0 });
      expect(mockPricingEngine.computeFare).toHaveBeenCalledWith(expect.objectContaining({
        origem: { lat: -21.1, lng: -48.9 }, destino: { lat: -21.2, lng: -49.0 },
      }));
    });
  });

  describe('RN-078 — estimativa de agendamento e assertAgendavel', () => {
    const daqui = (min: number) => new Date(Date.now() + min * 60_000);

    it('categoria sem allowsScheduling: 400 CATEGORIA_NAO_AGENDAVEL (já na estimativa)', async () => {
      mockServiceCategoriesRepo.findOne.mockResolvedValueOnce({ id: 'cat-1', name: 'Moto', tenantId: 'tenant-A', active: true, allowsScheduling: false });
      await expect(service.assertAgendavel('tenant-A', 'cat-1', daqui(120)))
        .rejects.toMatchObject({ response: expect.objectContaining({ code: 'CATEGORIA_NAO_AGENDAVEL' }) });
    });

    it('sem categoria: 400 CATEGORIA_OBRIGATORIA_AGENDAMENTO; categoria de outro tenant: 400', async () => {
      await expect(service.assertAgendavel('tenant-A', null, daqui(120)))
        .rejects.toMatchObject({ response: expect.objectContaining({ code: 'CATEGORIA_OBRIGATORIA_AGENDAMENTO' }) });
      mockServiceCategoriesRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.assertAgendavel('tenant-A', 'cat-de-B', daqui(120))).rejects.toBeInstanceOf(BadRequestException);
      expect(mockServiceCategoriesRepo.findOne).toHaveBeenLastCalledWith({ where: { id: 'cat-de-B', tenantId: 'tenant-A', active: true } });
    });

    it('antecedência configurada pela franquia (CORRIDAS_CONFIG) vale', async () => {
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', name: 'Executivo', tenantId: 'tenant-A', active: true, allowsScheduling: true });
      mockSettingsService.findAll.mockResolvedValueOnce({ CORRIDAS_CONFIG: JSON.stringify({ agendamentoAntecedenciaMinimaMinutos: 90 }) });
      await expect(service.assertAgendavel('tenant-A', 'cat-1', daqui(60)))
        .rejects.toMatchObject({ response: expect.objectContaining({ code: 'AGENDAMENTO_ANTECEDENCIA' }) });
      mockSettingsService.findAll.mockResolvedValueOnce({});
      await expect(service.assertAgendavel('tenant-A', 'cat-1', daqui(60))).resolves.toMatchObject({ id: 'cat-1' });
    });

    it('estimativa com agendadoPara: preço (e dinâmica) calculado para o horário agendado', async () => {
      mockServiceCategoriesRepo.findOne.mockResolvedValue({ id: 'cat-1', name: 'Executivo', tenantId: 'tenant-A', active: true, allowsScheduling: true });
      mockSettingsService.findAll.mockResolvedValue({});
      const quando = daqui(24 * 60);
      await service.estimarCorrida({
        tenantId: 'tenant-A', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49.0, categoriaId: 'cat-1', agendadoPara: quando,
      });
      expect(mockPricingEngine.computeFare).toHaveBeenCalledWith(expect.objectContaining({ at: quando }));
    });
  });

  describe('estimarCorrida — C-07 (não vaza a entidade ServiceCategory)', () => {
    it('devolve categoria enxuta { id, name, iconUrl }, sem baseFare/pricePerKm/deletedAt', async () => {
      const catCompleta = {
        id: 'cat-1', name: 'Econômico', iconUrl: null, tenantId: 'tenant-A', active: true,
        baseFare: '4.50', pricePerKm: '1.80', pricePerMinute: '0.40', minimumFare: '8.00',
        cancellationFee: '5.00', requiresManualApproval: false, deletedAt: null,
      };
      mockServiceCategoriesRepo.findOne.mockResolvedValue(catCompleta);
      mockPricingService.calculateFare.mockResolvedValue(null);
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);

      const res = await service.estimarCorrida({
        tenantId: 'tenant-A', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49.0, categoriaId: 'cat-1',
      });

      expect(res.categoria).toEqual({ id: 'cat-1', name: 'Econômico', iconUrl: null, allowsScheduling: false });
      expect(res.categoria).not.toHaveProperty('baseFare');
      expect(res.categoria).not.toHaveProperty('pricePerKm');
      expect(res.categoria).not.toHaveProperty('deletedAt');
    });

    it('cupom válido reduz o total da estimativa (pré-visualização — Solicitar Corrida)', async () => {
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);
      mockCuponsService.validarParaCorrida.mockResolvedValue({ valido: true, desconto: 20, mensagem: 'Cupom válido' });

      const res = await service.estimarCorrida({
        tenantId: 'tenant-A', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49.0,
        cupomCodigo: 'PROMO20',
      });

      expect(res.total).toBe(80);
      expect(res.descontoCupom).toBe(20);
    });

    it('cupom inválido na estimativa NUNCA lança — só cai pro valor cheio, com o motivo em cupomMensagem', async () => {
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);
      mockCuponsService.validarParaCorrida.mockResolvedValue({ valido: false, desconto: 0, mensagem: 'Cupom expirado' });

      const res = await service.estimarCorrida({
        tenantId: 'tenant-A', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49.0,
        cupomCodigo: 'VENCIDO',
      });

      expect(res.total).toBe(100);
      expect(res.descontoCupom).toBe(0);
      expect(res.cupomMensagem).toBe('Cupom expirado');
    });

    it('sem cupomCodigo: nunca chama CuponsService', async () => {
      mockPricingService.calculateFare.mockResolvedValue(100);
      mockDynamicFaresService.calcularAcrescimoTotal.mockResolvedValue(0);

      await service.estimarCorrida({
        tenantId: 'tenant-A', origemLat: -21.1, origemLng: -48.9, destinoLat: -21.2, destinoLng: -49.0,
      });

      expect(mockCuponsService.validarParaCorrida).not.toHaveBeenCalled();
    });
  });

  describe('atualizarStatus — máquina de estados (RN-QA-007)', () => {
    // EST-02 — BUSCANDO_MOTORISTA só por iniciarDespacho (pagamento/aprovação
    // ok, despacho_iniciado_at gravado); o PATCH genérico pulava os dois.
    it('EST-02: recusa SOLICITADA → BUSCANDO_MOTORISTA pelo PATCH genérico', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.BUSCANDO_MOTORISTA, tenantAdmin),
      ).rejects.toThrow(BadRequestException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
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
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_A_CAMINHO });

      const result = await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, masterAdmin);
      expect(result.status).toBe(CorridaStatus.MOTORISTA_A_CAMINHO);
    });

    // C-04: um DRIVER só transiciona a PRÓPRIA corrida atribuída.
    it('C-04: DRIVER que não é o motorista atribuído recebe 403 e o status não muda', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'driver-DONO', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne.mockResolvedValueOnce(corrida);
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-INTRUSO', tenantId: 'tenant-A', userId: 'user-intruso' });
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, { sub: 'user-intruso', role: Role.DRIVER, tenantId: 'tenant-A' } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('C-04: o motorista atribuído transiciona normalmente', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'driver-DONO', tenantId: 'tenant-A' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_A_CAMINHO });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'driver-DONO', tenantId: 'tenant-A', userId: 'user-dono' });
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, { sub: 'user-dono', role: Role.DRIVER, tenantId: 'tenant-A' } as any),
      ).resolves.toBeDefined();
    });

    it('Estado 04 — MOTORISTA_A_CAMINHO → MOTORISTA_CHEGOU persiste chegada/espera e emite DRIVER_ARRIVED + WAITING_PASSENGER', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_A_CAMINHO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_CHEGOU });

      await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_CHEGOU, tenantAdmin, -21.14, -48.98);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1', status: CorridaStatus.MOTORISTA_A_CAMINHO }),
        expect.objectContaining({
          status: CorridaStatus.MOTORISTA_CHEGOU,
          arrivedAt: expect.any(Date),
          arrivedLat: -21.14,
          arrivedLng: -48.98,
          waitingStartedAt: expect.any(Date),
        }),
      );
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'DRIVER_ARRIVED', latitude: -21.14, longitude: -48.98 }));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'WAITING_PASSENGER' }));
    });

    it('Split 2 — notifica o passageiro (push) quando o motorista chega', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_A_CAMINHO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_CHEGOU });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1', fcmToken: 'token-pass-1' });

      await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_CHEGOU, tenantAdmin, -21.14, -48.98);
      await new Promise((resolve) => setImmediate(resolve)); // notificarPassageiroChegada roda em background (void)

      expect(mockNotificationsService.notifyDriverArrived).toHaveBeenCalledWith('token-pass-1', 'user-pass-1', 'tenant-A', 'corrida-1');
    });

    it('PUSH-01 — motorista a caminho avisa o passageiro (conta do passageiro, primeiro nome do motorista)', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { motoristaId: 'motorista-1' });
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_A_CAMINHO });
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1', fcmToken: 'token-pass-1' });
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', name: 'Carlos Souza' });

      await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, tenantAdmin);
      await new Promise((resolve) => setImmediate(resolve));

      expect(mockNotificationsService.notifyDriverEnRoute).toHaveBeenCalledWith('token-pass-1', 'user-pass-1', 'tenant-A', 'corrida-1', 'Carlos');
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

    // 3ª passada (red-team): fail-CLOSED — papel de franquia sem tenantId não
    // recebe a rede inteira (fallback silencioso `?? undefined`).
    it('RT: papel de franquia SEM tenantId → lista vazia, nenhuma query de corridas', async () => {
      const semTenant = { role: Role.MANAGER, tenantId: undefined, sub: 'u' } as any;
      const res = await service.findAll(semTenant);
      expect(res).toEqual({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
      expect(mockOcupadosQB.getCount).not.toHaveBeenCalled();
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

    // Gate adversarial Central Operacional Live (F-02): o sentinela
    // '__nenhum__' usado aqui antes não é um UUID válido — filtrar
    // `passageiro_id = '__nenhum__'` contra uma coluna uuid derrubava a
    // query com QueryFailedError (500), nunca "0 resultados" como a
    // intenção original supunha. Agora curto-circuita ANTES de tocar o
    // query builder — mesmo padrão fail-closed do caso "sem tenant" logo
    // abaixo nesta suíte.
    it('PASSENGER sem registro de passageiro correspondente não vê nenhuma corrida (curto-circuito, sem tocar o banco com sentinela inválido)', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue(null);
      const passengerRequester = { tenantId: 'tenant-A', role: Role.PASSENGER, sub: 'user-sem-passageiro' };
      const result = await service.findAll(passengerRequester);
      expect(result).toEqual({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
      expect(mockOcupadosQB.andWhere).not.toHaveBeenCalledWith('c.passageiro_id = :passageiroId', { passageiroId: '__nenhum__' });
    });

    describe('listagem do painel (busca/endereço/categoria + nomes)', () => {
      // Roda a função interna do Brackets num qb falso e devolve as condições.
      const condicoesDoBrackets = () => {
        const brackets = mockOcupadosQB.andWhere.mock.calls.map((c: any[]) => c[0]).filter((a: any) => a?.whereFactory);
        return brackets.map((b: any) => {
          const conds: Array<[string, any]> = [];
          const qb: any = { where: (s: string, p: any) => { conds.push([s, p]); return qb; }, orWhere: (s: string, p: any) => { conds.push([s, p]); return qb; } };
          b.whereFactory(qb);
          return conds;
        });
      };

      it('nome comum não casa com código (só texto com cara de código usa o prefixo do id)', async () => {
        await service.findAll(masterAdmin, 'tenant-A', undefined, undefined, undefined, 1, 20, undefined, { busca: 'ana' });
        const [conds] = condicoesDoBrackets();
        expect(conds.map((c: any) => c[0]).join(' ')).not.toContain('CAST(c.id AS TEXT)');
        expect(conds[0][1]).toEqual({ termo: '%ana%' });
        // pessoa sempre do mesmo tenant da corrida
        expect(conds[0][0]).toContain('p.tenant_id = c.tenant_id');
        expect(conds[1][0]).toContain('m.tenant_id = c.tenant_id');
      });

      it('código (hex) busca pelo prefixo do id; curinga do LIKE digitado vale literalmente', async () => {
        await service.findAll(masterAdmin, 'tenant-A', undefined, undefined, undefined, 1, 20, undefined, { busca: 'A1B2C3D4', endereco: '50%_off' });
        const [endereco, busca] = condicoesDoBrackets();
        expect(endereco[0][1]).toEqual({ end: '%50\\%\\_off%' });
        expect(busca[2]).toEqual(['CAST(c.id AS TEXT) LIKE :codigo', { codigo: 'a1b2c3d4%' }]);
      });

      it('filtra por categoria e devolve nomes resolvidos, sem nome de outro tenant', async () => {
        mockOcupadosQB.getMany.mockResolvedValueOnce([
          { id: 'c1', tenantId: 'tenant-A', passageiroId: 'p1', motoristaId: 'm1', categoriaId: 'cat-1' },
          { id: 'c2', tenantId: 'tenant-A', passageiroId: 'p-intruso', motoristaId: null, categoriaId: 'cat-rede' },
        ]);
        mockPassageirosRepo.find.mockResolvedValueOnce([{ id: 'p1', name: 'Maria', tenantId: 'tenant-A' }, { id: 'p-intruso', name: 'Outro', tenantId: 'tenant-B' }]);
        mockMotoristasRepo.find.mockResolvedValueOnce([{ id: 'm1', name: 'João', tenantId: 'tenant-A' }]);
        mockServiceCategoriesRepo.find.mockResolvedValueOnce([{ id: 'cat-1', name: 'Econômico', tenantId: 'tenant-A' }, { id: 'cat-rede', name: 'Moto', tenantId: null }]);

        const res: any = await service.findAll(masterAdmin, 'tenant-A', undefined, undefined, undefined, 1, 20, undefined, { categoriaId: 'cat-1' });

        expect(mockOcupadosQB.andWhere).toHaveBeenCalledWith('c.categoria_id = :categoriaId', { categoriaId: 'cat-1' });
        expect(res.data[0]).toEqual(expect.objectContaining({ passageiroNome: 'Maria', motoristaNome: 'João', categoriaNome: 'Econômico' }));
        expect(res.data[1]).toEqual(expect.objectContaining({ passageiroNome: null, motoristaNome: null, categoriaNome: 'Moto' }));
      });

      it('chamada interna (sem filtros de listagem) não busca nomes', async () => {
        mockOcupadosQB.getMany.mockResolvedValueOnce([{ id: 'c1', tenantId: 'tenant-A', passageiroId: 'p1' }]);
        mockPassageirosRepo.find.mockClear();
        const res: any = await service.findAll(masterAdmin, 'tenant-A');
        expect(mockPassageirosRepo.find).not.toHaveBeenCalled();
        expect(res.data[0].passageiroNome).toBeUndefined();
      });
    });

    // C-06: teto de paginação.
    it('C-06: limit=999999 é capado em 100', async () => {
      const res = await service.findAll(masterAdmin, 'tenant-A', undefined, undefined, undefined, 1, 999999);
      expect(res.meta.limit).toBe(100);
      expect(mockOcupadosQB.take).toHaveBeenCalledWith(100);
    });

    it('C-06: limit inválido (0 / -1 / "abc") cai no default 20, sem 500', async () => {
      for (const bad of [0, -1, 'abc' as any]) {
        const res = await service.findAll(masterAdmin, 'tenant-A', undefined, undefined, undefined, 1, bad);
        expect(res.meta.limit).toBe(20);
      }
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

  // Gate Enterprise Central de Despacho — antes desta implementação, "Raio
  // Inicial"/"Incremento"/"Tempo Entre Expansões"/"Cancelar Automaticamente
  // Corridas Expiradas"/"Reencaminhar Recusadas"/"Registrar Histórico de
  // Distribuição" eram configuráveis na tela mas o motor SEMPRE fazia uma
  // única tentativa com o raio máximo — nenhuma expansão progressiva,
  // nenhum cancelamento automático, nenhuma reconvocação bloqueada.
  describe('processarDispatchFollowUp — expansão progressiva de raio / cancelamento automático (job por corrida)', () => {
    const cfgExpansivel = {
      metodo: 'PROXIMIDADE', tempoAceiteSeg: 30, raioInicialKm: 2, raioMaximoKm: 10, incrementoKm: 2,
      tempoEntreExpansoesSeg: 10, expandirAutomatico: true, criterioFilaRotativa: 'MAIS_TEMPO_SEM_CORRIDA', origemCascata: 'TENANT' as const,
    };

    it('não faz nada (e não reagenda) se a corrida não existe mais', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(null);
      await service.processarDispatchFollowUp('corrida-fantasma');
      expect(mockDispatchService.resolveEffectiveDispatchConfig).not.toHaveBeenCalled();
      expect(mockDispatchFollowUpQueue.add).not.toHaveBeenCalled();
    });

    it('não faz nada (e não reagenda) se a corrida já saiu de SOLICITADA/BUSCANDO_MOTORISTA', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      await service.processarDispatchFollowUp('corrida-1');
      expect(mockDispatchService.resolveEffectiveDispatchConfig).not.toHaveBeenCalled();
      expect(mockDispatchFollowUpQueue.add).not.toHaveBeenCalled();
    });

    it('cancela automaticamente quando expira e cancelarAutomaticamenteExpiradas=true (default) — reverte pagamento e avisa via WebSocket', async () => {
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { motoristasConvocados: ['d1'] })) // leitura inicial
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.CANCELADA, { pagamentoMetodo: null as any })); // this.findOne(id) pós-cancelamento
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgExpansivel);
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30, cancelarAutomaticamenteExpiradas: true });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '999' }]); // bem além do tempoAceiteSeg (30s)

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ status: CorridaStatus.CANCELADA, cancelamentoMotivo: CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO }),
      );
      expect(mockEventsGateway.broadcastToRide).toHaveBeenCalledWith('corrida-1', 'ride.cancelled', expect.objectContaining({ corridaId: 'corrida-1' }));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'RIDE_CANCELLED' }));
      expect(mockDispatchFollowUpQueue.add).not.toHaveBeenCalled(); // corrida terminou — não agenda mais nada
    });

    it('P0-22 / PUSH-03: fim da janela sem aceite manda push NO_DRIVER_FOUND à conta do passageiro', async () => {
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { motoristasConvocados: ['d1'], passageiroId: 'pass-1' }))
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.CANCELADA, { pagamentoMetodo: null as any, passageiroId: 'pass-1' }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgExpansivel);
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30, cancelarAutomaticamenteExpiradas: true });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '999' }]);
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass-1', fcmToken: 'token-pass-1' });

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockNotificationsService.notifyNoDriverFound).toHaveBeenCalledWith('token-pass-1', 'user-pass-1', 'tenant-A', 'corrida-1');
    });

    it('expirou mas cancelarAutomaticamenteExpiradas=false: NÃO cancela, fica disponível pra atribuição manual, não reagenda', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgExpansivel);
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30, cancelarAutomaticamenteExpiradas: false });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '999' }]);

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      expect(mockDispatchFollowUpQueue.add).not.toHaveBeenCalled();
    });

    it('expande o raio (raioInicialKm → +incrementoKm) quando ainda não expirou e expandirAutomatico=true, convoca só os NOVOS e reagenda a próxima onda', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, {
        raioAtualKm: 2 as any, dispatchWave: 0, motoristasConvocados: ['d-ja-convocado'],
      }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgExpansivel);
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30, cancelarAutomaticamenteExpiradas: true, reencaminharRecusadas: true, registrarHistoricoDistribuicao: true });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '10' }]); // 1ª expansão devida (10s), oferta de 30s ainda válida
      mockDispatchService.resolve.mockResolvedValueOnce({ metodo: 'OFERTA_ABERTA', algoritmoAplicado: 'OFERTA_ABERTA', convocados: ['d-novo'] });

      await service.processarDispatchFollowUp('corrida-1');

      // raioAtualKm 2 + incrementoKm 2 = 4 (dentro do teto de 10)
      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({ raioAtualKm: 4 }));
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ raioAtualKm: 4, dispatchWave: 1, motoristasConvocados: ['d-ja-convocado', 'd-novo'] }),
      );
      // só notifica quem é novo — quem já tinha sido convocado não recebe push de novo.
      expect(mockNotificationsService.notifyNewRideOffer).not.toHaveBeenCalled(); // sem fcmToken nos mocks, mas motoristasRepo.find precisa ter sido chamado com o novo
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({ event: 'DISPATCH_WAVE_EXPANDED', metadata: expect.objectContaining({ novosConvocados: ['d-novo'] }) }));
      // ainda não chegou no teto (4 < 10) — reagenda a próxima onda (aos 20s).
      expect(mockDispatchFollowUpQueue.add).toHaveBeenCalledWith('follow-up', { corridaId: 'corrida-1' }, expect.objectContaining({ delay: 10 * 1000 }));
    });

    it('RN-053: exclui SEMPRE quem já recusou explicitamente da próxima onda (antes só com reencaminharRecusadas=false)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, {
        raioAtualKm: 2 as any, motoristasConvocados: [], motoristasRecusaram: ['d-recusou'],
      }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgExpansivel);
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30, reencaminharRecusadas: true });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '5' }]);
      mockDispatchService.resolve.mockResolvedValueOnce({ metodo: 'PROXIMIDADE', algoritmoAplicado: 'PROXIMIDADE', convocados: [] });

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({ excluirIds: new Set(['d-recusou']) }));
    });

    it('registrarHistoricoDistribuicao=false: expande mas não grava evento de auditoria da onda', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { raioAtualKm: 2 as any, motoristasConvocados: [] }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgExpansivel);
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30, registrarHistoricoDistribuicao: false });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '5' }]);
      mockDispatchService.resolve.mockResolvedValueOnce({ metodo: 'PROXIMIDADE', algoritmoAplicado: 'PROXIMIDADE', convocados: ['d-novo'] });

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockRideEventsService.registrar).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'DISPATCH_WAVE_EXPANDED' }));
    });

    it('raio já no teto: não expande de novo, mas reagenda 1 tick final pra checar a expiração', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { raioAtualKm: 10 as any, dispatchWave: 4, motoristasConvocados: ['d1'] }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgExpansivel); // raioMaximoKm: 10
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30, cancelarAutomaticamenteExpiradas: true });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '20' }]); // oferta de d1 vence em 10s (30-20)

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockDispatchService.resolve).not.toHaveBeenCalled(); // não expande — já no teto
      expect(mockDispatchFollowUpQueue.add).toHaveBeenCalledWith('follow-up', { corridaId: 'corrida-1' }, expect.objectContaining({ delay: 10 * 1000 }));
    });

    it('expandirAutomatico=false: nunca expande, só reagenda o tick final de expiração', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { raioAtualKm: 2 as any, motoristasConvocados: ['d1'] }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce({ ...cfgExpansivel, expandirAutomatico: false });
      mockDispatchService.getGerais.mockResolvedValueOnce({ tempoPadraoAceiteSeg: 30, cancelarAutomaticamenteExpiradas: true });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '5' }]);

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockDispatchService.resolve).not.toHaveBeenCalled();
      expect(mockDispatchFollowUpQueue.add).toHaveBeenCalledWith('follow-up', { corridaId: 'corrida-1' }, expect.objectContaining({ delay: 25 * 1000 }));
    });
  });

  // P0-08 / RN-053 — antes, a janela inteira era tempoAceiteSeg contado de
  // created_at: a espera do Pix/aprovação operacional comia a janela e cabia
  // no máximo uma expansão de raio; a oferta não tinha timer próprio.
  describe('P0-08 / RN-053 — janela desde o início do despacho e timer por oferta', () => {
    const cfgPadrao = {
      metodo: 'PROXIMIDADE', tempoAceiteSeg: 15, raioInicialKm: 3, raioMaximoKm: 10, incrementoKm: 1,
      tempoEntreExpansoesSeg: 10, expandirAutomatico: true, criterioFilaRotativa: 'MAIS_TEMPO_SEM_CORRIDA', origemCascata: 'TENANT' as const,
    };

    it('o tempo da busca é medido no Postgres a partir de despacho_iniciado_at (created_at só como legado)', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { motoristasConvocados: ['d1'] }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgPadrao);
      mockDispatchService.getGerais.mockResolvedValueOnce({});
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '1', agora: '1000' }]);

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockCorridasRepo.manager.query).toHaveBeenCalledWith(
        expect.stringContaining('COALESCE(despacho_iniciado_at, created_at)'), ['corrida-1'],
      );
    });

    it('janela cabe todas as expansões: aos 40s (> tempoAceiteSeg de 15s) NÃO cancela e expande até a onda devida', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, {
        raioAtualKm: 4 as any, dispatchWave: 1, motoristasConvocados: ['d1'], ofertasEnviadasEm: { d1: 995 },
      }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgPadrao); // janela = 7×10 + 15 = 85s
      mockDispatchService.getGerais.mockResolvedValueOnce({ cancelarAutomaticamenteExpiradas: true });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '40', agora: '1000' }]);
      mockDispatchService.resolve.mockResolvedValueOnce({ metodo: 'PROXIMIDADE', algoritmoAplicado: 'PROXIMIDADE', convocados: ['d2'] });

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockCorridasRepo.update).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: CorridaStatus.CANCELADA }));
      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({ raioAtualKm: 7 })); // onda 4 = 3 + 4×1
      // sequencial: d1 ainda tem oferta válida (5s de 15s) — ninguém mais é chamado
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ raioAtualKm: 7, dispatchWave: 4, motoristasConvocados: ['d1'] }),
      );
    });

    it('cancela como MOTORISTA_NAO_ENCONTRADO só quando a janela inteira (85s) termina', async () => {
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA))
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.CANCELADA, { pagamentoMetodo: null as any }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgPadrao);
      mockDispatchService.getGerais.mockResolvedValueOnce({ cancelarAutomaticamenteExpiradas: true });
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '85', agora: '1000' }]);

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ status: CorridaStatus.CANCELADA, cancelamentoMotivo: CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO }),
      );
    });

    it('timer por oferta: oferta vencida sai dos convocados, vai pra motoristasExpiraram e a corrida passa ao próximo', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, {
        raioAtualKm: 3 as any, dispatchWave: 0, motoristasConvocados: ['d1'], ofertasEnviadasEm: { d1: 984 },
      }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce({ ...cfgPadrao, expandirAutomatico: false });
      mockDispatchService.getGerais.mockResolvedValueOnce({});
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '9', agora: '1000' }]); // oferta de d1 tem 16s > 15s
      mockDispatchService.resolve.mockResolvedValueOnce({ metodo: 'PROXIMIDADE', algoritmoAplicado: 'PROXIMIDADE', convocados: ['d2'] });

      await service.processarDispatchFollowUp('corrida-1');

      expect(mockDispatchService.resolve).toHaveBeenCalledWith(expect.objectContaining({ excluirIds: new Set(['d1']) }));
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1' }),
        expect.objectContaining({ motoristasConvocados: ['d2'], motoristasExpiraram: ['d1'], ofertasEnviadasEm: { d1: 984, d2: 1000 } }),
      );
      // próximo tick = vencimento da oferta nova (15s), antes do fim da janela (15 − 9 = 6s)
      expect(mockDispatchFollowUpQueue.add).toHaveBeenCalledWith('follow-up', { corridaId: 'corrida-1' }, expect.objectContaining({ delay: 6 * 1000 }));
    });

    it('aceitar: oferta recém-enviada a este motorista vale mesmo com a busca rodando há mais que tempoAceiteSeg', async () => {
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, { ofertasEnviadasEm: { 'driver-1': 995 } }))
        .mockResolvedValueOnce(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgPadrao);
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '40', agora: '1000' }]);
      mockCorridasRepo.update.mockResolvedValueOnce({ affected: 1 });

      const result = await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');
      expect(result.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
    });

    it('aceitar: motorista cuja oferta já venceu (motoristasExpiraram) recebe 409 OFFER_EXPIRED', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA, {
        motoristasExpiraram: ['driver-1'], ofertasEnviadasEm: { 'driver-1': 980 },
      }));
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce(cfgPadrao);
      mockCorridasRepo.manager.query.mockResolvedValueOnce([{ elapsed: '20', agora: '1000' }]);

      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toMatchObject({ status: 409, response: { code: 'OFFER_EXPIRED' } });
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });
  });

  // Gate Enterprise — iniciarDespacho() (chamado por create()) agenda o job
  // de acompanhamento assim que a corrida entra em despacho.
  describe('iniciarDespacho — agendamento do follow-up de despacho', () => {
    it('agenda o 1º follow-up com o intervalo de expansão quando há espaço pra expandir', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      mockDispatchService.resolveEffectiveDispatchConfig.mockResolvedValueOnce({
        metodo: 'PROXIMIDADE', tempoAceiteSeg: 15, raioInicialKm: 2, raioMaximoKm: 10, incrementoKm: 2,
        tempoEntreExpansoesSeg: 8, expandirAutomatico: true, criterioFilaRotativa: 'MAIS_TEMPO_SEM_CORRIDA', origemCascata: 'TENANT',
      });

      await service.create(dto);

      expect(mockDispatchFollowUpQueue.add).toHaveBeenCalledWith('follow-up', { corridaId: 'new-1' }, expect.objectContaining({ delay: 8 * 1000 }));
    });
  });

  // Achado da regressão HTTP da RLS Fase C (Lote 4): corrida gravada com id
  // de serviço personalizado de OUTRA franquia tinha o nome dele resolvido na
  // listagem (SERVICO_SECRETO_T2 na lista do motorista).
  describe('enriquecimento de serviços — só do tenant da corrida', () => {
    it('ignora serviço de outra franquia mesmo que o id esteja gravado na corrida', async () => {
      mockPassageirosRepo.find.mockResolvedValue([]);
      mockServiceCategoriesRepo.find.mockResolvedValue([]);
      mockCustomServicesRepo.find.mockResolvedValue([
        { id: 'srv-A', nome: 'Pet', icone: 'Dog', tenantId: 'tenant-A' },
        { id: 'srv-B', nome: 'SERVICO_SECRETO_T2', icone: 'Gift', tenantId: 'tenant-B' },
      ]);
      const [c] = await (service as any).enrichComPassageiroECategoria([
        { id: 'c1', tenantId: 'tenant-A', passageiroId: null, categoriaId: null, serviceOptionIds: ['srv-A', 'srv-B'] },
      ]);
      expect(c.servicos).toEqual([{ id: 'srv-A', nome: 'Pet', icone: 'Dog' }]);
      expect(c.servicosNomes).toEqual(['Pet']);
    });
  });
  // ─── Etapa 2 — pagamento da corrida pelo Motor de Roteamento ─────────────
  describe('Etapa 2 — pagamento da corrida', () => {
    const dtoCartao = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B', pagamentoMetodo: PagamentoMetodo.CARTAO_CREDITO } as any;
    const sendPush = jest.fn().mockResolvedValue(undefined);

    beforeEach(() => {
      (mockNotificationsService as any).sendPush = sendPush;
      mockPaymentsService.pixPendenteDoPassageiro.mockResolvedValue(null);
      mockMetodosCorrida.assertMetodoDisponivel.mockResolvedValue(undefined);
      mockIdempotencyKeysRepo.findOne.mockResolvedValue(null);
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', tenantId: 'tenant-A', userId: 'user-pass-1', fcmToken: 'fcm-1' });
      const saved = { ...dtoCartao, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);
      mockCorridasRepo.findOne.mockResolvedValue(saved);
      jest.spyOn(service as any, 'valorEstimadoParaCobranca').mockResolvedValue(25);
    });

    it('P0-04 — cartão RECUSADO: corrida fica com pagamento RECUSADO, sem despacho, e o passageiro recebe push (PUSH-04)', async () => {
      mockPaymentsService.cobrarCartaoCorrida.mockResolvedValue({ situacao: 'RECUSADO', motivo: 'saldo insuficiente', payment: {} });

      await service.create(dtoCartao, tenantAdmin);

      expect(mockPaymentsService.cobrarCartaoCorrida).toHaveBeenCalledWith(expect.objectContaining({ rideId: 'new-1', amount: 25, method: 'CARTAO_CREDITO' }));
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', { pagamentoStatus: 'RECUSADO' });
      expect(mockDispatchService.resolve).not.toHaveBeenCalled();
      expect(mockEventsGateway.broadcastToRide).toHaveBeenCalledWith('new-1', 'ride.payment.updated', expect.objectContaining({ pagamentoStatus: 'RECUSADO' }));
      await new Promise((r) => setImmediate(r));
      expect(sendPush).toHaveBeenCalledWith('user-pass-1', 'tenant-A', 'Pagamento recusado', expect.stringContaining('saldo insuficiente'), 'fcm-1', expect.objectContaining({ type: 'PAYMENT_RECUSADO' }), expect.anything());
    });

    it('cartão GARANTIDO (pré-autorizado) → pagamento APROVADO na corrida e despacho', async () => {
      mockPaymentsService.cobrarCartaoCorrida.mockResolvedValue({ situacao: 'GARANTIDO', payment: {} });
      await service.create(dtoCartao, tenantAdmin);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', { pagamentoStatus: 'APROVADO' });
      expect(mockDispatchService.resolve).toHaveBeenCalled();
    });

    it('RN-047 — resultado incerto (PENDENTE) não despacha até a conciliação', async () => {
      mockPaymentsService.cobrarCartaoCorrida.mockResolvedValue({ situacao: 'PENDENTE', payment: {} });
      await service.create(dtoCartao, tenantAdmin);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', { pagamentoStatus: 'PENDENTE' });
      expect(mockDispatchService.resolve).not.toHaveBeenCalled();
    });

    it('F3-02 — o cartão escolhido no app vai para a cobrança', async () => {
      mockPaymentsService.cobrarCartaoCorrida.mockResolvedValue({ situacao: 'GARANTIDO', payment: {} });
      await service.create({ ...dtoCartao, cartaoId: 'card-2' }, tenantAdmin);
      expect(mockPaymentsService.cobrarCartaoCorrida).toHaveBeenCalledWith(expect.objectContaining({ cartaoId: 'card-2' }));
    });

    it('D3 — Pix é pós-pago: nada é cobrado na criação e a corrida vai direto ao despacho', async () => {
      await service.create({ ...dtoCartao, pagamentoMetodo: PagamentoMetodo.PIX }, tenantAdmin);
      expect(mockPaymentsService.cobrarCartaoCorrida).not.toHaveBeenCalled();
      expect(mockPaymentsService.create).not.toHaveBeenCalled();
      expect(mockDispatchService.resolve).toHaveBeenCalled();
    });

    it('RN-045 — método não liberado pela franquia/roteador é recusado antes de gravar a corrida', async () => {
      mockMetodosCorrida.assertMetodoDisponivel.mockRejectedValue(new BadRequestException('Forma de pagamento não aceita nesta cidade.'));
      await expect(service.create({ ...dtoCartao, pagamentoMetodo: PagamentoMetodo.DINHEIRO }, tenantAdmin)).rejects.toThrow('não aceita nesta cidade');
      expect(mockMetodosCorrida.assertMetodoDisponivel).toHaveBeenCalledWith('tenant-A', PagamentoMetodo.DINHEIRO, expect.objectContaining({ id: 'pass-1' }));
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });

    it('CAP-11 — Pix pós-pago de corrida anterior em aberto bloqueia nova solicitação (409 PIX_PENDENTE)', async () => {
      mockPaymentsService.pixPendenteDoPassageiro.mockResolvedValue({ id: 'pay-old', rideId: 'corrida-velha', amount: 18.5 });
      const err = await service.create(dtoCartao, tenantAdmin).catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.getResponse()).toEqual(expect.objectContaining({ code: 'PIX_PENDENTE', corridaId: 'corrida-velha' }));
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
    });

    it('T-04 — retry com a mesma Idempotency-Key devolve a MESMA corrida, sem gravar nem cobrar de novo', async () => {
      mockIdempotencyKeysRepo.findOne.mockResolvedValue({ recursoId: 'corrida-ja-criada' });
      mockCorridasRepo.findOne.mockResolvedValue({ id: 'corrida-ja-criada', status: CorridaStatus.SOLICITADA });

      const r = await service.create(dtoCartao, { ...tenantAdmin, sub: 'user-admin' } as any, 'chave-123456');

      expect(r.id).toBe('corrida-ja-criada');
      expect(mockCorridasRepo.save).not.toHaveBeenCalled();
      expect(mockPaymentsService.cobrarCartaoCorrida).not.toHaveBeenCalled();
    });

    it('T-04 — primeira requisição grava a chave na mesma transação da corrida', async () => {
      mockPaymentsService.cobrarCartaoCorrida.mockResolvedValue({ situacao: 'GARANTIDO', payment: {} });
      await service.create(dtoCartao, { ...tenantAdmin, sub: 'user-admin' } as any, 'chave-123456');
      expect(mockIdempotencyKeysRepo.save).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-admin', escopo: 'CORRIDA_CREATE', chave: 'chave-123456', recursoId: 'new-1' }));
    });

    it('COMP-F3-03 — carteira inexistente não é engolida: recusa clara e a corrida é cancelada', async () => {
      (mockWalletsService as any).bloquearSaldoInterno = jest.fn().mockRejectedValue(new NotFoundException('Carteira não encontrada'));
      await expect(service.create({ ...dtoCartao, pagamentoMetodo: PagamentoMetodo.CARTEIRA_DIGITAL }, tenantAdmin))
        .rejects.toThrow('ainda não tem carteira');
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('new-1', expect.objectContaining({ status: CorridaStatus.CANCELADA }));
      expect(mockDispatchService.resolve).not.toHaveBeenCalled();
    });

    describe('P0-06 / RN-050 — gate de pagamento', () => {
      it('aceitar() recusa corrida com cartão sem pagamento garantido', async () => {
        mockCorridasRepo.findOne.mockReset();
        mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { pagamentoMetodo: PagamentoMetodo.CARTAO_CREDITO, pagamentoStatus: 'RECUSADO' as any }));
        await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toThrow(ConflictException);
        expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      });

      it('aceitar() recusa carteira com reserva não confirmada', async () => {
        mockCorridasRepo.findOne.mockReset();
        mockCorridasRepo.findOne.mockResolvedValueOnce(makeCorrida(CorridaStatus.SOLICITADA, { pagamentoMetodo: PagamentoMetodo.CARTEIRA_DIGITAL, pagamentoStatus: 'PENDENTE' as any }));
        await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toThrow('ainda não foi confirmado');
      });

      it('PATCH /:id/status também exige o pagamento garantido', async () => {
        mockCorridasRepo.findOne.mockReset();
        mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_ACEITO, { pagamentoMetodo: PagamentoMetodo.CARTAO_DEBITO, pagamentoStatus: 'PENDENTE' as any }));
        await expect(service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, masterAdmin as any)).rejects.toThrow(ConflictException);
      });
    });

    describe('efeitos de pagamento (webhook / worker)', () => {
      const ef = (status: GwStatus, extra: object = {}) => ({
        paymentId: 'pay-1', referenciaTipo: ReferenciaPagamento.CORRIDA, referenciaId: null, rideId: 'corrida-1' as string | null, tenantId: 'tenant-A',
        passengerId: 'pass-1', driverId: null, status, anterior: GwStatus.PENDENTE, valor: 30, ...extra,
      });

      it('Pix pago depois do cancelamento da corrida → reversão (devolução) pelo PaymentsService', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.CANCELADA, { pagamentoMetodo: PagamentoMetodo.PIX }));
        await service.aplicarEfeitosPagamento([ef(GwStatus.APROVADO)]);
        expect(mockPaymentsService.reverterPorCancelamentoCorrida).toHaveBeenCalledWith('corrida-1');
      });

      it('Pix do fim da corrida pago → pagamento APROVADO na corrida', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA, { pagamentoMetodo: PagamentoMetodo.PIX }));
        await service.aplicarEfeitosPagamento([ef(GwStatus.APROVADO)]);
        expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', { pagamentoStatus: 'APROVADO' });
      });

      it('PUSH-04 — estorno concluído pelo worker avisa o passageiro', async () => {
        mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.CANCELADA, { pagamentoMetodo: PagamentoMetodo.CARTAO_CREDITO, pagamentoStatus: 'ESTORNO_PENDENTE' as any }));
        await service.aplicarEfeitosPagamento([ef(GwStatus.ESTORNADO, { anterior: GwStatus.ESTORNO_PENDENTE })]);
        expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', { pagamentoStatus: 'ESTORNADO' });
        await new Promise((r) => setImmediate(r));
        expect(sendPush).toHaveBeenCalledWith('user-pass-1', 'tenant-A', 'Pagamento estornado', expect.any(String), 'fcm-1', expect.anything(), expect.anything());
      });

      it('efeito de mensalidade/diária não mexe em corrida', async () => {
        mockCorridasRepo.findOne.mockReset();
        await service.aplicarEfeitosPagamento([ef(GwStatus.APROVADO, { referenciaTipo: ReferenciaPagamento.MENSALIDADE, rideId: null })]);
        expect(mockCorridasRepo.findOne).not.toHaveBeenCalled();
      });
    });

    it('F3-13 — recusa sem nova tentativa na janela cancela a corrida com PAGAMENTO_RECUSADO', async () => {
      mockCorridasRepo.find.mockResolvedValue([{ id: 'corrida-1', tenantId: 'tenant-A' }]);
      const n = await service.cancelarRecusasExpiradas();
      expect(n).toBe(1);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'corrida-1', pagamentoStatus: 'RECUSADO' }),
        expect.objectContaining({ status: CorridaStatus.CANCELADA, cancelamentoMotivo: CancelamentoMotivo.PAGAMENTO_RECUSADO }),
      );
    });
  });
});
