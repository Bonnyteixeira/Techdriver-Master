import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DispatchService, disponivelPeloStatusOnline, matchDriverCategories, matchDriverServices } from './dispatch.service';
import { DispatchSettings } from './entities/dispatch-settings.entity';
import { DispatchCategoryRule } from './entities/dispatch-category-rule.entity';
import { DispatchModel } from './entities/dispatch-model.entity';
import { Motorista, MotoristaOnlineStatus, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { DriverServiceOption } from '../motoristas/entities/driver-service-option.entity';
import { DriverDocument, DriverDocumentStatus } from '../motoristas/entities/driver-document.entity';
import { DriverDocumentType } from '../motoristas/entities/driver-document-type.entity';
import { Veiculo, VeiculoStatus } from '../veiculos/entities/veiculo.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { TrackingService } from '../tracking/tracking.service';
import { MetricsService } from '../observability/metrics.service';
import { Role } from '../roles/roles.enum';
import { BUSCA_PROXIMIDADE } from './busca-proximidade';
import { DiariaElegibilidadeService } from '../billing-plans/diaria-elegibilidade.service';
import { ProgressaoService } from '../progressao/progressao.service';

// P3 (hardening) + Gate Enterprise Central de Despacho: antes desta
// implementação, nada no backend consumia os métodos/raio/exceções
// configurados. Estes testes travam o comportamento do motor de matching
// real (`resolve()`), método a método, incluindo a cascata Categoria→Tenant
// →Rede e as exceções operacionais que o Gate encontrou apenas persistidas.

const mockSettingsRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn() };
const mockRuleRepo = { findOne: jest.fn() };
const mockModelRepo = { find: jest.fn(), findOne: jest.fn(), save: jest.fn(), create: jest.fn(), delete: jest.fn() };
const mockMotoristaRepo = { find: jest.fn() };
const mockVeiculoRepo = { find: jest.fn() };
const mockDriverServiceOptionRepo = { find: jest.fn() };
const mockDriverDocumentTypeRepo = { find: jest.fn() };
const mockDriverDocumentRepo = { find: jest.fn() };
const mockCustomServiceRepo = { find: jest.fn() };
const mockAudit = { log: jest.fn() };
const mockTracking = { getDriverPositions: jest.fn() };
const mockMetrics = { startDispatchResolve: jest.fn(() => jest.fn()), observeDispatchConvocados: jest.fn(), incDispatchWaveExpanded: jest.fn(), incDispatchAutoCancelled: jest.fn() };

// COMP-F4-01 — todo motorista de teste está ONLINE no servidor por padrão
// (é o estado que o app grava ao tocar "Ficar online").
const motorista = (id: string, overrides: Partial<Motorista> = {}): Partial<Motorista> => ({
  id, tenantId: 'tenant-A', status: MotoristaSatus.ATIVO, onlineStatus: MotoristaOnlineStatus.ONLINE, rating: 4.5, lastRideAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z') as any, profilePhotoUrl: 'https://x/photo.jpg' as any,
  ...overrides,
});

// Todo motorista usado em qualquer teste tem, por padrão, 1 veículo ATIVO —
// `exigeVeiculoAprovado` (default true) exige isso pra qualquer convocação;
// testes que exercitam esse filtro especificamente sobrescrevem este mock.
const TODOS_IDS_DE_TESTE = [
  'd-longe', 'd-perto', 'd-recente', 'd-antigo', 'd-nota-baixa', 'd-nota-alta',
  'd1', 'd2', 'd3', 'd-ocupado', 'd-livre', 'd-cnh-ok', 'd-cnh-vencida',
  'd-muito-longe', 'd-tenant-a', 'd-go', 'd-suv', 'd-completo', 'd-parcial',
  'd-antigo-cadastro', 'd-novo-cadastro', 'd-aleatorio-1', 'd-aleatorio-2',
  'd-doc-ok', 'd-doc-vencido', 'd-sem-veiculo', 'd-sem-foto', 'd-com-foto',
  'd-sem-ping', 'd-10km', 'd-8km', 'd-recusou', 'd-nao-recusou', 'd-com-veiculo',
];
const veiculosPadrao = () => TODOS_IDS_DE_TESTE.map((id) => ({ motoristaId: id, status: VeiculoStatus.ATIVO }));

describe('DispatchService.resolve — Dispatch Engine (Gate Enterprise)', () => {
  let service: DispatchService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DispatchService,
        { provide: getRepositoryToken(DispatchSettings), useValue: mockSettingsRepo },
        { provide: getRepositoryToken(DispatchCategoryRule), useValue: mockRuleRepo },
        { provide: getRepositoryToken(DispatchModel), useValue: mockModelRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Veiculo), useValue: mockVeiculoRepo },
        { provide: getRepositoryToken(DriverServiceOption), useValue: mockDriverServiceOptionRepo },
        { provide: getRepositoryToken(DriverDocumentType), useValue: mockDriverDocumentTypeRepo },
        { provide: getRepositoryToken(DriverDocument), useValue: mockDriverDocumentRepo },
        { provide: getRepositoryToken(CustomService), useValue: mockCustomServiceRepo },
        { provide: AuditLogsService, useValue: mockAudit },
        { provide: TrackingService, useValue: mockTracking },
        { provide: MetricsService, useValue: mockMetrics },
      ],
    }).compile();

    service = module.get(DispatchService);
    jest.clearAllMocks();
    mockSettingsRepo.findOne.mockResolvedValue(null); // sem config salva → defaults
    mockSettingsRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'settings-1', ...v }));
    mockSettingsRepo.create.mockImplementation((v: any) => v);
    mockRuleRepo.findOne.mockResolvedValue(null); // sem regra de categoria → usa método do tenant
    mockVeiculoRepo.find.mockResolvedValue(veiculosPadrao());
    mockDriverServiceOptionRepo.find.mockResolvedValue([]);
    mockDriverDocumentTypeRepo.find.mockResolvedValue([]);
    mockDriverDocumentRepo.find.mockResolvedValue([]);
    mockCustomServiceRepo.find.mockResolvedValue([]);
  });

  it('não convoca ninguém quando nenhum motorista tem ping recente (realidade sem app mobile)', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toEqual([]);
    expect(mockMotoristaRepo.find).not.toHaveBeenCalled();
  });

  it('PROXIMIDADE (default): convoca o motorista elegível mais próximo dentro do raio', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-longe', lat: -23.9, lng: -47.0, onlineSinceMinutes: 10 },
      { driverId: 'd-perto', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-longe'), motorista('d-perto')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.metodo).toBe('OFERTA_ABERTA'); // default de DEFAULT_METODOS.metodoAtivo
    expect(result.convocados).toEqual(expect.arrayContaining(['d-perto']));
  });

  it('FILA_ROTATIVA (MAIS_TEMPO_SEM_CORRIDA, default): convoca quem está há mais tempo sem corrida', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'FILA_ROTATIVA' } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-recente', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-antigo', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d-recente', { lastRideAt: new Date('2026-07-29T00:00:00Z') as any }),
      motorista('d-antigo', { lastRideAt: new Date('2026-01-01T00:00:00Z') as any }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.metodo).toBe('FILA_ROTATIVA');
    expect(result.convocados).toEqual(['d-antigo']);
  });

  // Gate Enterprise — os outros 3 critérios de Fila Rotativa eram configuráveis
  // na tela mas o motor SEMPRE aplicava MAIS_TEMPO_SEM_CORRIDA por baixo,
  // qualquer que fosse o valor salvo.
  it('FILA_ROTATIVA (MENOS_CORRIDAS_DIA): convoca quem tem menos corridas hoje', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'FILA_ROTATIVA', filaRotativa: { criterio: 'MENOS_CORRIDAS_DIA' } } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd2', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1'), motorista('d2')]);

    const result = await service.resolve({
      tenantId: 'tenant-A',
      corridasHojePorMotorista: new Map([['d1', 5], ['d2', 1]]),
    });

    expect(result.convocados).toEqual(['d2']);
  });

  it('FILA_ROTATIVA (ORDEM_ENTRADA): convoca o motorista com cadastro mais antigo', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'FILA_ROTATIVA', filaRotativa: { criterio: 'ORDEM_ENTRADA' } } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-antigo-cadastro', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-novo-cadastro', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d-antigo-cadastro', { createdAt: new Date('2020-01-01T00:00:00Z') as any }),
      motorista('d-novo-cadastro', { createdAt: new Date('2026-01-01T00:00:00Z') as any }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.convocados).toEqual(['d-antigo-cadastro']);
  });

  it('FILA_ROTATIVA (ALEATORIO): escolhe sempre dentre os elegíveis (não é sempre o mesmo)', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'FILA_ROTATIVA', filaRotativa: { criterio: 'ALEATORIO' } } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-aleatorio-1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-aleatorio-2', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-aleatorio-1'), motorista('d-aleatorio-2')]);

    const escolhidos = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const result = await service.resolve({ tenantId: 'tenant-A' });
      expect(['d-aleatorio-1', 'd-aleatorio-2']).toContain(result.convocados[0]);
      escolhidos.add(result.convocados[0]);
    }
    // Com 30 tentativas e 2 candidatos, a chance de nunca variar é ~1 em 5e8 — sinaliza aleatoriedade real.
    expect(escolhidos.size).toBe(2);
  });

  // Gate Enterprise — antes, FAVORITO ordenava por avaliação e chamava isso de
  // "motorista favorito", o que é falso: não existe vínculo de motorista
  // preferido do passageiro em NENHUMA entidade do produto. Agora cai
  // IMEDIATAMENTE no algoritmo real configurado em `aposTempoEsgotado`.
  it('FAVORITO: sem motorista-preferido modelado, cai imediatamente no fallback configurado (aposTempoEsgotado)', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({
      id: 'settings-1',
      metodos: { metodoAtivo: 'FAVORITO', favorito: { aposTempoEsgotado: 'PROXIMIDADE' } },
    });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-nota-baixa', lat: -23.9, lng: -47.0, onlineSinceMinutes: 5 }, // longe
      { driverId: 'd-nota-alta', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 }, // perto
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d-nota-baixa', { rating: 3.2 }),
      motorista('d-nota-alta', { rating: 4.9 }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.metodo).toBe('FAVORITO');
    expect(result.algoritmoAplicado).toBe('PROXIMIDADE');
    // PROXIMIDADE escolhe o mais PERTO, não o de melhor avaliação — prova que
    // não é mais um "sort por rating" disfarçado de FAVORITO.
    expect(result.convocados).toEqual(['d-nota-alta']);
  });

  // F4-03 (decisão registrada) — ESPECIFICO não tem "motorista solicitado" na
  // corrida: o motor nunca finge uma escolha específica, convoca por
  // Proximidade (um por vez, com timer de oferta e repasse — RN-053).
  it('F4-03: ESPECIFICO sem motorista solicitado modelado cai em PROXIMIDADE (um convocado por vez)', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'ESPECIFICO' } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-longe', lat: -23.9, lng: -47.0, onlineSinceMinutes: 5 },
      { driverId: 'd-perto', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-longe'), motorista('d-perto')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.metodo).toBe('ESPECIFICO');
    expect(result.algoritmoAplicado).toBe('PROXIMIDADE');
    expect(result.convocados).toEqual(['d-perto']);
  });

  it('OFERTA_ABERTA (Leilão): convoca até maxMotoristas mais próximos simultaneamente', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'OFERTA_ABERTA', ofertaAberta: { maxMotoristas: 2 } } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd1', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 },
      { driverId: 'd2', lat: -23.502, lng: -46.602, onlineSinceMinutes: 5 },
      { driverId: 'd3', lat: -23.9, lng: -47.0, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1'), motorista('d2'), motorista('d3')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toHaveLength(2);
    expect(result.convocados).toEqual(expect.arrayContaining(['d1', 'd2']));
  });

  it('INTELIGENTE: combina distância e avaliação numa pontuação — confirmado, não é um stub morto', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'INTELIGENTE' } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd1', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 }, // perto, nota baixa
      { driverId: 'd2', lat: -23.9, lng: -47.0, onlineSinceMinutes: 5 }, // longe, nota alta — não deve vencer sozinho
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d1', { rating: 3.0 }),
      motorista('d2', { rating: 5.0 }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.metodo).toBe('INTELIGENTE');
    expect(result.algoritmoAplicado).toBe('INTELIGENTE');
    expect(result.convocados).toEqual(['d1']); // proximidade pesa mais (0.6) e domina aqui
  });

  it('exclui motoristas ocupados em outra corrida quando a exceção não permite múltiplas corridas simultâneas', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-ocupado', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 },
      { driverId: 'd-livre', lat: -23.502, lng: -46.602, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-ocupado'), motorista('d-livre')]);

    const result = await service.resolve({
      tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6,
      ocupados: new Set(['d-ocupado']),
    });

    expect(result.convocados).not.toContain('d-ocupado');
  });

  // Gate Enterprise — `reencaminharRecusadas=false`: motorista que recusou
  // explicitamente esta corrida não pode ser reconvocado numa onda seguinte
  // (ver CorridasService.recusar/motoristasRecusaram).
  it('excluirIds: não reconvoca quem já recusou explicitamente esta corrida', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-recusou', lat: -23.501, lng: -46.601, onlineSinceMinutes: 5 },
      { driverId: 'd-nao-recusou', lat: -23.502, lng: -46.602, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-recusou'), motorista('d-nao-recusou')]);

    const result = await service.resolve({
      tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6,
      excluirIds: new Set(['d-recusou']),
    });

    expect(result.convocados).not.toContain('d-recusou');
  });

  // M-17: motorista ATIVO com CNH vencida sai da fila quando `exigeCnhValida`
  // está ligada (default). Antes esse flag de exceção era só declarativo.
  it('M-17: exclui motorista com CNH vencida (exigeCnhValida default)', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-cnh-ok', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-cnh-vencida', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d-cnh-ok', { cnhExpiry: new Date(Date.now() + 86400000) as any }),
      motorista('d-cnh-vencida', { cnhExpiry: new Date(Date.now() - 86400000) as any }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toContain('d-cnh-ok');
    expect(result.convocados).not.toContain('d-cnh-vencida');
  });

  // Gate Enterprise — `exigeVeiculoAprovado`: cobre o motorista ATIVO cujo
  // veículo foi desativado DEPOIS da aprovação (CRLV/seguro/vistoria
  // vencidos) — não redundante com o porteiro de ATIVO (MotoristasService),
  // que só checa no momento da promoção.
  it('exigeVeiculoAprovado (default true): exclui motorista sem veículo ATIVO vinculado', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-com-veiculo', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-sem-veiculo', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-com-veiculo'), motorista('d-sem-veiculo')]);
    mockVeiculoRepo.find.mockResolvedValue([{ motoristaId: 'd-com-veiculo', status: VeiculoStatus.ATIVO }]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.convocados).toContain('d-com-veiculo');
    expect(result.convocados).not.toContain('d-sem-veiculo');
  });

  it('exigeVeiculoAprovado=false: não exige veículo ATIVO', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', excecoes: { exigeVeiculoAprovado: false } });
    mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd-sem-veiculo', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 }]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-sem-veiculo')]);
    mockVeiculoRepo.find.mockResolvedValue([]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.convocados).toContain('d-sem-veiculo');
  });

  // Gate Enterprise — `exigeDocumentacaoValida`: cobre documento aprovado que
  // VENCEU depois (tipo com controlarVencimento=true) — não reduplica o
  // porteiro de "nunca aprovado", impossível pra um ATIVO real.
  it('exigeDocumentacaoValida (default true): exclui motorista com documento obrigatório vencido', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-doc-ok', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-doc-vencido', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-doc-ok'), motorista('d-doc-vencido')]);
    mockDriverDocumentTypeRepo.find.mockResolvedValue([{ id: 'tipo-crlv', tenantId: 'tenant-A', ativo: true, obrigatorio: true, controlarVencimento: true }]);
    mockDriverDocumentRepo.find.mockResolvedValue([
      { motoristaId: 'd-doc-ok', tipoDocumentoId: 'tipo-crlv', status: DriverDocumentStatus.APROVADO, validade: new Date(Date.now() + 86400000) },
      { motoristaId: 'd-doc-vencido', tipoDocumentoId: 'tipo-crlv', status: DriverDocumentStatus.APROVADO, validade: new Date(Date.now() - 86400000) },
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.convocados).toContain('d-doc-ok');
    expect(result.convocados).not.toContain('d-doc-vencido');
  });

  it('exigeDocumentacaoValida: tenant sem tipo de documento com controle de vencimento não exige nada (honesto, mesmo espírito de assertDriverEligibility)', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 }]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1')]);
    mockDriverDocumentTypeRepo.find.mockResolvedValue([]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.convocados).toContain('d1');
  });

  // Gate Enterprise — `permiteCorridaSemFotoAprovada=false` (default):
  // motorista sem foto de perfil não recebe corrida. Antes, salvo mas nunca
  // lido — "BUG CRÍTICO" segundo o próprio critério do Gate.
  it('permiteCorridaSemFotoAprovada=false (default): exclui motorista sem foto de perfil', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-com-foto', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd-sem-foto', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([
      motorista('d-com-foto'),
      motorista('d-sem-foto', { profilePhotoUrl: null as any }),
    ]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.convocados).toContain('d-com-foto');
    expect(result.convocados).not.toContain('d-sem-foto');
  });

  it('permiteCorridaSemFotoAprovada=true: não exige foto de perfil', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', excecoes: { permiteCorridaSemFotoAprovada: true } });
    mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd-sem-foto', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 }]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-sem-foto', { profilePhotoUrl: null as any })]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(result.convocados).toContain('d-sem-foto');
  });

  // Gate Enterprise — `exigeOnline=false`: antes tinha zero efeito (sempre
  // exigia ping recente independente do valor salvo).
  it('exigeOnline=false: considera motorista ATIVO mesmo sem ping recente', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', excecoes: { exigeOnline: false } });
    mockTracking.getDriverPositions.mockResolvedValue([]); // ninguém com ping
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-sem-ping')]);

    const result = await service.resolve({ tenantId: 'tenant-A' });

    expect(mockMotoristaRepo.find).toHaveBeenCalled();
    expect(result.convocados).toContain('d-sem-ping');
  });

  describe('COMP-F4-01 — estado online do servidor (motoristas.online_status)', () => {
    it('motorista OFFLINE no servidor não é convocado mesmo com ping recente', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 2 },
        { driverId: 'd2', lat: -23.5, lng: -46.6, onlineSinceMinutes: 2 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([
        motorista('d1', { onlineStatus: MotoristaOnlineStatus.OFFLINE }),
        motorista('d2'),
      ]);
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'OFERTA_ABERTA' } });

      const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

      expect(result.convocados).toEqual(['d2']);
    });

    it('motorista que nunca ficou online (online_status nulo) não é convocado com exigeOnline padrão', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 2 }]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d1', { onlineStatus: null })]);

      const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

      expect(result.convocados).toEqual([]);
    });

    it('exigeOnline=false: OFFLINE explícito continua fora, sem estado (nulo) entra', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', excecoes: { exigeOnline: false }, metodos: { metodoAtivo: 'OFERTA_ABERTA' } });
      mockTracking.getDriverPositions.mockResolvedValue([]);
      mockMotoristaRepo.find.mockResolvedValue([
        motorista('d1', { onlineStatus: MotoristaOnlineStatus.OFFLINE }),
        motorista('d2', { onlineStatus: null }),
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A' });

      expect(result.convocados).toEqual(['d2']);
    });

    it('disponivelPeloStatusOnline (função pura)', () => {
      expect(disponivelPeloStatusOnline(MotoristaOnlineStatus.ONLINE, true)).toBe(true);
      expect(disponivelPeloStatusOnline(MotoristaOnlineStatus.OFFLINE, true)).toBe(false);
      expect(disponivelPeloStatusOnline(MotoristaOnlineStatus.BUSY, true)).toBe(false);
      expect(disponivelPeloStatusOnline(null, true)).toBe(false);
      expect(disponivelPeloStatusOnline(MotoristaOnlineStatus.OFFLINE, false)).toBe(false);
      expect(disponivelPeloStatusOnline(null, false)).toBe(true);
    });
  });

  it('M-18: corrida sem categoria convoca motorista mesmo sem match de categoria (comportamento oficial)', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 }]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1')]);
    mockVeiculoRepo.find.mockResolvedValue([{ motoristaId: 'd1', status: VeiculoStatus.ATIVO }]); // sem categoria no veículo

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 }); // sem categoriaId

    expect(result.convocados).toContain('d1');
  });

  it('não convoca motorista fora do raio inicial efetivo (1ª onda usa raioInicialKm, não raioMaximoKm)', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', raio: { raioInicialKm: 2, raioMaximoKm: 50 } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-10km', lat: -23.59, lng: -46.6, onlineSinceMinutes: 5 }, // ~10km
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-10km')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toEqual([]); // 10km > raioInicialKm efetivo (2km)
  });

  it('raioAtualKm explícito (onda de expansão) substitui o raioInicialKm da 1ª onda', async () => {
    // FILA_ROTATIVA não tem raioMaximoKm próprio — isola a variável testada
    // (raio.raioMaximoKm/gerais.raioMaximoPadraoKm, que compõem por MIN, ver
    // teste dedicado abaixo) do teto method-specific de OFERTA_ABERTA/
    // PROXIMIDADE (que senão dominaria com seu próprio default de 10km).
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'FILA_ROTATIVA' }, raio: { raioInicialKm: 2, raioMaximoKm: 50 }, gerais: { raioMaximoPadraoKm: 50 } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-10km', lat: -23.59, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-10km')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6, raioAtualKm: 15 });

    expect(result.convocados).toContain('d-10km');
  });

  it('raioAtualKm explícito nunca ultrapassa o teto (raioMaximoKm) mesmo se o chamador pedir mais', async () => {
    mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', raio: { raioMaximoKm: 5 } });
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd-8km', lat: -23.572, lng: -46.6, onlineSinceMinutes: 5 }, // ~8km — dentro dos 999 pedidos, fora do teto de 5
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d-8km')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6, raioAtualKm: 999 });

    expect(result.convocados).toEqual([]);
  });

  it('regra de categoria sobrepõe o método padrão do tenant quando existe e está ativa', async () => {
    mockRuleRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', categoriaId: 'cat-1', metodo: 'PROXIMIDADE', ativo: true, tempoAceiteSeg: 20, raioInicialKm: 4, raioMaximoKm: 12, expansaoAutomatica: true });
    mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 }]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1', { rating: 5 })]);

    const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-1' });

    expect(result.metodo).toBe('PROXIMIDADE');
  });

  // Gate Enterprise — Critério 2: cascata completa testada isoladamente pelo
  // método público resolveEffectiveDispatchConfig, os 4 cenários pedidos.
  describe('resolveEffectiveDispatchConfig — cascata Categoria → Tenant → Rede', () => {
    it('categoria configurada e ATIVA: regra da categoria vence (raio/tempo/método)', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', raio: { raioInicialKm: 3, raioMaximoKm: 10 }, gerais: { tempoPadraoAceiteSeg: 15 } });
      mockRuleRepo.findOne.mockResolvedValue({ tenantId: 'tenant-A', categoriaId: 'cat-1', metodo: 'FILA_ROTATIVA', ativo: true, tempoAceiteSeg: 40, raioInicialKm: 7, raioMaximoKm: 20, expansaoAutomatica: false });

      const cfg = await service.resolveEffectiveDispatchConfig('tenant-A', 'cat-1');

      expect(cfg.metodo).toBe('FILA_ROTATIVA');
      expect(cfg.tempoAceiteSeg).toBe(40);
      expect(cfg.raioInicialKm).toBe(7);
      expect(cfg.raioMaximoKm).toBe(20);
      expect(cfg.expandirAutomatico).toBe(false);
      expect(cfg.origemCascata).toBe('CATEGORIA');
    });

    it('categoria sem configuração própria: cai pro padrão do tenant', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'PROXIMIDADE', proximidade: { raioInicialKm: 6, tempoAceiteSeg: 25 } } });
      mockRuleRepo.findOne.mockResolvedValue(null);

      const cfg = await service.resolveEffectiveDispatchConfig('tenant-A', 'cat-sem-regra');

      expect(cfg.metodo).toBe('PROXIMIDADE');
      expect(cfg.tempoAceiteSeg).toBe(25);
      expect(cfg.raioInicialKm).toBe(6);
      expect(cfg.origemCascata).toBe('TENANT');
    });

    it('categoria com regra DESATIVADA (ativo=false): tratada como sem configuração, cai pro tenant', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'PROXIMIDADE' } });
      // ruleRepo.findOne já filtra `ativo: true` na query real — o mock simula
      // o Postgres não achando nenhuma linha porque a regra existe mas está inativa.
      mockRuleRepo.findOne.mockResolvedValue(null);

      const cfg = await service.resolveEffectiveDispatchConfig('tenant-A', 'cat-desativada');

      expect(cfg.metodo).toBe('PROXIMIDADE');
      expect(cfg.origemCascata).toBe('TENANT');
    });

    it('categoria removida (id não existe mais): mesmo comportamento de "sem regra", nunca quebra', async () => {
      // FILA_ROTATIVA não tem tempoAceiteSeg próprio — só assim dá pra
      // observar isoladamente o fallback de Configurações Gerais (métodos
      // com tempoAceiteSeg próprio sempre o sobrepõem, mesmo no valor
      // default, que é uma config tão real quanto qualquer outra).
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { metodoAtivo: 'FILA_ROTATIVA' }, gerais: { tempoPadraoAceiteSeg: 33 } });
      mockRuleRepo.findOne.mockResolvedValue(null);

      const cfg = await service.resolveEffectiveDispatchConfig('tenant-A', 'cat-removida-do-catalogo');

      expect(cfg.tempoAceiteSeg).toBe(33);
      expect(cfg.origemCascata).toBe('TENANT');
    });

    it('sem categoria nenhuma (categoriaId ausente): usa direto o tenant, nunca consulta ruleRepo', async () => {
      mockSettingsRepo.findOne.mockResolvedValue(null);

      const cfg = await service.resolveEffectiveDispatchConfig('tenant-A');

      expect(mockRuleRepo.findOne).not.toHaveBeenCalled();
      expect(cfg.origemCascata).toBe('TENANT');
    });

    it('Configurações Gerais e Raio de Atendimento compõem por MIN (Gerais só aperta, nunca afrouxa)', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({
        id: 'settings-1',
        raio: { raioInicialKm: 8, raioMaximoKm: 30 },
        gerais: { raioInicialPadraoKm: 3, raioMaximoPadraoKm: 10 }, // mais apertado que Raio de Atendimento
      });

      const cfg = await service.resolveEffectiveDispatchConfig('tenant-A');

      expect(cfg.raioInicialKm).toBe(3); // MIN(8, 3)
      expect(cfg.raioMaximoKm).toBe(10); // MIN(30, 10)
    });
  });

  // Split 2 — Card de Oferta de Corrida: matchDriverCategories()/matchDriverServices().
  describe('matchDriverCategories (função pura)', () => {
    it('corrida sem categoria não filtra ninguém', () => {
      expect(matchDriverCategories(new Set(), null)).toBe(true);
    });
    it('motorista com a categoria da corrida recebe', () => {
      expect(matchDriverCategories(new Set(['cat-go', 'cat-plus', 'cat-black']), 'cat-go')).toBe(true);
    });
    it('motorista sem a categoria da corrida não recebe', () => {
      expect(matchDriverCategories(new Set(['cat-suv']), 'cat-go')).toBe(false);
    });
  });

  describe('matchDriverServices (função pura)', () => {
    it('corrida sem serviços solicitados não filtra ninguém', () => {
      expect(matchDriverServices(new Set(), [])).toBe(true);
      expect(matchDriverServices(new Set(), undefined)).toBe(true);
    });
    it('motorista com TODOS os serviços solicitados recebe', () => {
      expect(matchDriverServices(new Set(['pet', 'cadeirinha']), ['pet', 'cadeirinha'])).toBe(true);
    });
    it('motorista com apenas parte dos serviços solicitados não recebe', () => {
      expect(matchDriverServices(new Set(['pet']), ['pet', 'cadeirinha'])).toBe(false);
    });
  });

  describe('resolve() — filtro real de categoria e serviços aplicado antes de convocar', () => {
    it('só convoca motorista cuja categoria do veículo bate com a da corrida', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-go', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
        { driverId: 'd-suv', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-go'), motorista('d-suv')]);
      mockVeiculoRepo.find.mockResolvedValue([
        { motoristaId: 'd-go', serviceCategoryId: 'cat-go', status: VeiculoStatus.ATIVO },
        { motoristaId: 'd-suv', serviceCategoryId: 'cat-suv', status: VeiculoStatus.ATIVO },
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-go' });

      expect(result.convocados).toEqual(['d-go']);
    });

    it('só convoca motorista que possui TODOS os Serviços Personalizados solicitados', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-completo', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
        { driverId: 'd-parcial', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-completo'), motorista('d-parcial')]);
      mockDriverServiceOptionRepo.find.mockResolvedValue([
        { driverId: 'd-completo', serviceOptionId: 'pet', active: true },
        { driverId: 'd-completo', serviceOptionId: 'cadeirinha', active: true },
        { driverId: 'd-parcial', serviceOptionId: 'pet', active: true },
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A', serviceOptionIds: ['pet', 'cadeirinha'] });

      expect(result.convocados).toEqual(['d-completo']);
    });

    it('isolamento multi-tenant: só considera veículos/serviços dos motoristas realmente candidatos (filtrados por tenant a montante)', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-tenant-a', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-tenant-a', { tenantId: 'tenant-A' })]);
      mockVeiculoRepo.find.mockResolvedValue([{ motoristaId: 'd-tenant-a', serviceCategoryId: 'cat-go', status: VeiculoStatus.ATIVO }]);

      const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-go' });

      expect(mockMotoristaRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-A' }) }));
      expect(result.convocados).toEqual(['d-tenant-a']);
    });
  });

  // Gate Final (Achado C/C2) — Elegibilidade real dos Serviços Personalizados.
  // Antes desta correção nenhum destes critérios era lido em resolve()
  // (provado ao vivo na auditoria adversarial) — estes testes travam a
  // execução real do filtro, não apenas a intenção declarada em comentário.
  describe('resolve() — elegibilidade de Serviços Personalizados (Achado C/C2)', () => {
    it('avaliacaoMinima: só convoca o motorista com nota suficiente', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-nota-baixa', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
        { driverId: 'd-nota-alta', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([
        motorista('d-nota-baixa', { rating: 4.0 as any }),
        motorista('d-nota-alta', { rating: 4.9 as any }),
      ]);
      // matchDriverServices (mecanismo pré-existente, opt-in por motorista)
      // é ortogonal ao critério NOVO de elegibilidade — os dois motoristas
      // já oferecem o serviço, então quem decide aqui é só a nota mínima.
      mockDriverServiceOptionRepo.find.mockResolvedValue([
        { driverId: 'd-nota-baixa', serviceOptionId: 'srv-premium', active: true },
        { driverId: 'd-nota-alta', serviceOptionId: 'srv-premium', active: true },
      ]);
      mockCustomServiceRepo.find.mockResolvedValue([
        { id: 'srv-premium', tenantId: 'tenant-A', config: { compatibilidade: { avaliacaoMinima: 4.5 } } },
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A', serviceOptionIds: ['srv-premium'] });

      expect(result.convocados).toEqual(['d-nota-alta']);
    });

    it('veiculosPermitidos: só convoca motorista com veículo do tipo real correspondente (SUV)', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-go', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
        { driverId: 'd-suv', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-go'), motorista('d-suv')]);
      mockVeiculoRepo.find.mockResolvedValue([
        { motoristaId: 'd-go', status: VeiculoStatus.ATIVO, categoria: 'ECONOMICO' },
        { motoristaId: 'd-suv', status: VeiculoStatus.ATIVO, categoria: 'SUV' },
      ]);
      mockDriverServiceOptionRepo.find.mockResolvedValue([
        { driverId: 'd-go', serviceOptionId: 'srv-bagagem', active: true },
        { driverId: 'd-suv', serviceOptionId: 'srv-bagagem', active: true },
      ]);
      mockCustomServiceRepo.find.mockResolvedValue([
        { id: 'srv-bagagem', tenantId: 'tenant-A', config: { compatibilidade: { veiculosPermitidos: ['SUV'] } } },
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A', serviceOptionIds: ['srv-bagagem'] });

      expect(result.convocados).toEqual(['d-suv']);
    });

    it('documentacaoObrigatoria do serviço vale mesmo com a exceção geral do tenant desligada', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-doc-ok', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
        { driverId: 'd-doc-vencido', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-doc-ok'), motorista('d-doc-vencido')]);
      // Exceção operacional geral do tenant DESLIGADA — sem isto, o motorista
      // com documento vencido já seria filtrado pelo mecanismo antigo,
      // mascarando o teste do requisito NOVO (por serviço).
      mockSettingsRepo.findOne.mockResolvedValue({ excecoes: { exigeDocumentacaoValida: false } });
      mockDriverDocumentTypeRepo.find.mockResolvedValue([{ id: 'tipo-crlv' }]);
      mockDriverDocumentRepo.find.mockResolvedValue([
        { motoristaId: 'd-doc-vencido', tipoDocumentoId: 'tipo-crlv', status: 'APROVADO', validade: new Date('2020-01-01') },
      ]);
      mockDriverServiceOptionRepo.find.mockResolvedValue([
        { driverId: 'd-doc-ok', serviceOptionId: 'srv-doc', active: true },
        { driverId: 'd-doc-vencido', serviceOptionId: 'srv-doc', active: true },
      ]);
      mockCustomServiceRepo.find.mockResolvedValue([
        { id: 'srv-doc', tenantId: 'tenant-A', config: { compatibilidade: { documentacaoObrigatoria: true } } },
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A', serviceOptionIds: ['srv-doc'] });

      expect(result.convocados).toEqual(['d-doc-ok']);
    });

    it('bloquearDespachoIncompativel=false: elegibilidade do serviço vira apenas informativa (não filtra)', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-nota-baixa', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-nota-baixa', { rating: 2.0 as any })]);
      mockDriverServiceOptionRepo.find.mockResolvedValue([
        { driverId: 'd-nota-baixa', serviceOptionId: 'srv-flex', active: true },
      ]);
      mockCustomServiceRepo.find.mockResolvedValue([
        { id: 'srv-flex', tenantId: 'tenant-A', config: { compatibilidade: { avaliacaoMinima: 4.9 }, regras: { bloquearDespachoIncompativel: false } } },
      ]);

      const result = await service.resolve({ tenantId: 'tenant-A', serviceOptionIds: ['srv-flex'] });

      expect(result.convocados).toEqual(['d-nota-baixa']);
    });

    it('serviço de OUTRO tenant no id solicitado nunca influencia quem é convocado (defesa em profundidade)', async () => {
      mockTracking.getDriverPositions.mockResolvedValue([
        { driverId: 'd-nota-baixa', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d-nota-baixa', { rating: 2.0 as any })]);
      mockDriverServiceOptionRepo.find.mockResolvedValue([
        { driverId: 'd-nota-baixa', serviceOptionId: 'srv-de-outro-tenant', active: true },
      ]);
      // O repo mockado simula a query real filtrando por tenantId: um id de
      // serviço de outro tenant não é retornado (Achado A aplicado aqui
      // também), então nenhum critério de elegibilidade chega a ser avaliado.
      mockCustomServiceRepo.find.mockResolvedValue([]);

      const result = await service.resolve({ tenantId: 'tenant-A', serviceOptionIds: ['srv-de-outro-tenant'] });

      expect(mockCustomServiceRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-A' }) }));
      expect(result.convocados).toEqual(['d-nota-baixa']);
    });
  });

  // Gate Enterprise — Critério 5 (criar/EDITAR/aplicar/remover): antes só
  // existiam create/delete/aplicar — editar um modelo salvo não tinha
  // endpoint nenhum.
  describe('updateModel', () => {
    it('dono do modelo pode editar nome/descrição/configuracoes', async () => {
      mockModelRepo.findOne.mockResolvedValue({ id: 'model-a', tenantId: 'tenant-A', nome: 'Antigo', descricao: 'd', metodoPrincipal: 'PROXIMIDADE', configuracoes: {}, padrao: false });
      mockModelRepo.save.mockImplementation((v: any) => Promise.resolve(v));

      const result = await service.updateModel('model-a', { nome: 'Novo Nome' }, { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'u1' });

      expect(result.nome).toBe('Novo Nome');
    });

    it('rejeita editar modelo de outro tenant (IDOR)', async () => {
      mockModelRepo.findOne.mockResolvedValue({ id: 'model-b', tenantId: 'tenant-B', configuracoes: {}, padrao: false });
      await expect(
        service.updateModel('model-b', { nome: 'x' }, { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'u1' }),
      ).rejects.toThrow('Acesso negado a modelo de outro tenant');
    });

    it('rejeita editar modelo padrão da plataforma', async () => {
      mockModelRepo.findOne.mockResolvedValue({ id: 'model-padrao', tenantId: null, configuracoes: {}, padrao: true });
      await expect(
        service.updateModel('model-padrao', { nome: 'x' }, { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u1' }),
      ).rejects.toThrow('não podem ser editados');
    });
  });

  // Gate Enterprise — Critério 8: segurança ofensiva.
  describe('applyModel — IDOR corrigido', () => {
    it('CRÍTICO (corrigido): franquia não pode aplicar modelo de OUTRA franquia', async () => {
      mockModelRepo.findOne.mockResolvedValue({ id: 'model-b', tenantId: 'tenant-B', configuracoes: { metodoAtivo: 'PROXIMIDADE' } });

      await expect(
        service.applyModel('tenant-A', 'model-b', 'user-1', { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'user-1' }),
      ).rejects.toThrow('Acesso negado a modelo de outro tenant');
    });

    it('franquia PODE aplicar modelo de REDE (tenantId null — biblioteca pública)', async () => {
      mockModelRepo.findOne.mockResolvedValue({ id: 'model-rede', tenantId: null, configuracoes: { metodoAtivo: 'PROXIMIDADE' } });

      const result = await service.applyModel('tenant-A', 'model-rede', 'user-1', { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'user-1' });

      expect(result.metodoAtivo).toBe('PROXIMIDADE');
    });

    it('franquia PODE aplicar o próprio modelo', async () => {
      mockModelRepo.findOne.mockResolvedValue({ id: 'model-a', tenantId: 'tenant-A', configuracoes: { metodoAtivo: 'PROXIMIDADE' } });

      const result = await service.applyModel('tenant-A', 'model-a', 'user-1', { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'user-1' });

      expect(result.metodoAtivo).toBe('PROXIMIDADE');
    });

    it('Matriz (ADMIN_ROLES) pode aplicar modelo de qualquer tenant', async () => {
      mockModelRepo.findOne.mockResolvedValue({ id: 'model-b', tenantId: 'tenant-B', configuracoes: { metodoAtivo: 'PROXIMIDADE' } });

      const result = await service.applyModel('tenant-B', 'model-b', 'admin-1', { role: Role.MASTER_ADMIN, tenantId: null, sub: 'admin-1' });

      expect(result.metodoAtivo).toBe('PROXIMIDADE');
    });
  });

  // Gate Enterprise — Critério 1/9: RBAC real dos 3 toggles "Quem pode
  // utilizar" de Motorista Específico (antes, puramente decorativos).
  describe('ESPECIFICO — gate de RBAC em updateMetodos/upsertCategoryRule', () => {
    it('rejeita TENANT_ADMIN configurar ESPECIFICO quando permiteFranquia=false', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { especifico: { permiteFranquia: false } } });

      await expect(
        service.updateMetodos('tenant-A', { metodoAtivo: 'ESPECIFICO' } as any, 'u1', Role.TENANT_ADMIN),
      ).rejects.toThrow('Motorista Específico');
    });

    it('permite MASTER_ADMIN configurar ESPECIFICO independente de permiteFranquia', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { especifico: { permiteFranquia: false, permiteMatriz: true } } });

      await expect(
        service.updateMetodos(null, { metodoAtivo: 'ESPECIFICO' } as any, 'u1', Role.MASTER_ADMIN),
      ).resolves.toBeDefined();
    });

    it('rejeita upsertCategoryRule com metodo=ESPECIFICO quando o papel não é permitido', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', metodos: { especifico: { permiteFranquia: false } } });

      await expect(
        service.upsertCategoryRule('tenant-A', { categoriaId: 'c1', metodo: 'ESPECIFICO', tempoAceiteSeg: 15, raioInicialKm: 3, raioMaximoKm: 10, expansaoAutomatica: true, ativo: true }, 'u1', Role.TENANT_ADMIN),
      ).rejects.toThrow('Motorista Específico');
    });
  });

  // Gate Enterprise — portões de segurança não desativáveis (redundantes com
  // status ATIVO da plataforma inteira).
  describe('updateExcecoes — portões travados', () => {
    it('força exigeAprovado/semBloqueiosAdministrativos/semSuspensaoOperacional pra true mesmo se o payload tentar desligar', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', excecoes: {} });

      const resultado = await service.updateExcecoes('tenant-A', {
        exigeAprovado: false, semBloqueiosAdministrativos: false, semSuspensaoOperacional: false,
      } as any, 'u1');

      expect(resultado.exigeAprovado).toBe(true);
      expect(resultado.semBloqueiosAdministrativos).toBe(true);
      expect(resultado.semSuspensaoOperacional).toBe(true);
    });

    it('getExcecoes também nunca devolve esses 3 campos como false, mesmo se alguém escreveu direto no banco', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({ id: 'settings-1', excecoes: { exigeAprovado: false } });

      const resultado = await service.getExcecoes('tenant-A');

      expect(resultado.exigeAprovado).toBe(true);
    });
  });

  // Gate Final Enterprise (2ª passagem) — higienização de chaves de config
  // legadas removidas do produto (categoriasAplicaveis por método, sub-objeto
  // `inteligente`, toggles pararAoAtingirMaximo/ignorarIndisponiveis do raio).
  // Sem isso, um GET devolvendo a chave legada faria o PATCH seguinte (que
  // reenvia o objeto do GET) tomar 400 no ValidationPipe `forbidNonWhitelisted`.
  describe('higienização de config legada (Gate Final Enterprise)', () => {
    it('getMetodos nunca devolve categoriasAplicaveis nem o sub-objeto inteligente, mesmo persistidos', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({
        id: 'settings-1',
        metodos: {
          metodoAtivo: 'PROXIMIDADE',
          ofertaAberta: { ativo: true, maxMotoristas: 8, categoriasAplicaveis: { tipo: 'ESPECIFICAS', categoriaIds: ['x'] } },
          proximidade: { raioInicialKm: 4, categoriasAplicaveis: { tipo: 'TODAS', categoriaIds: [] } },
          inteligente: { categoriasAplicaveis: { tipo: 'TODAS', categoriaIds: [] } },
        },
      });

      const r = await service.getMetodos('tenant-A');

      expect(r.metodoAtivo).toBe('PROXIMIDADE');
      expect(r.ofertaAberta).not.toHaveProperty('categoriasAplicaveis');
      expect(r.ofertaAberta.maxMotoristas).toBe(8);
      expect(r.proximidade).not.toHaveProperty('categoriasAplicaveis');
      expect(r.proximidade.raioInicialKm).toBe(4);
      expect(r).not.toHaveProperty('inteligente');
    });

    it('getRaio nunca devolve pararAoAtingirMaximo/ignorarIndisponiveis, mesmo persistidos', async () => {
      mockSettingsRepo.findOne.mockResolvedValue({
        id: 'settings-1',
        raio: { raioInicialKm: 2, raioMaximoKm: 12, expandirAteEncontrar: false, pararAoAtingirMaximo: false, ignorarIndisponiveis: false },
      });

      const r = await service.getRaio('tenant-A');

      expect(r).not.toHaveProperty('pararAoAtingirMaximo');
      expect(r).not.toHaveProperty('ignorarIndisponiveis');
      expect(r.raioInicialKm).toBe(2);
      expect(r.raioMaximoKm).toBe(12);
      expect(r.expandirAteEncontrar).toBe(false); // `pick` preserva `false` explícito
    });
  });
});

// D9 — com o provider BUSCA_PROXIMIDADE, o raio é decidido no Postgres
// (ST_DWithin/earth_box + GIST): resolve() não usa mais o haversine em memória.
describe('DispatchService.resolve — D9 filtro de proximidade no Postgres', () => {
  let service: DispatchService;
  const mockBusca = { nome: 'earthdistance' as const, distanciasNoRaio: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DispatchService,
        { provide: getRepositoryToken(DispatchSettings), useValue: mockSettingsRepo },
        { provide: getRepositoryToken(DispatchCategoryRule), useValue: mockRuleRepo },
        { provide: getRepositoryToken(DispatchModel), useValue: mockModelRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Veiculo), useValue: mockVeiculoRepo },
        { provide: getRepositoryToken(DriverServiceOption), useValue: mockDriverServiceOptionRepo },
        { provide: getRepositoryToken(DriverDocumentType), useValue: mockDriverDocumentTypeRepo },
        { provide: getRepositoryToken(DriverDocument), useValue: mockDriverDocumentRepo },
        { provide: getRepositoryToken(CustomService), useValue: mockCustomServiceRepo },
        { provide: AuditLogsService, useValue: mockAudit },
        { provide: TrackingService, useValue: mockTracking },
        { provide: MetricsService, useValue: mockMetrics },
        { provide: BUSCA_PROXIMIDADE, useValue: mockBusca },
      ],
    }).compile();
    service = module.get(DispatchService);
    jest.clearAllMocks();
    mockSettingsRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'settings-1', ...v }));
    mockSettingsRepo.create.mockImplementation((v: any) => v);
    mockRuleRepo.findOne.mockResolvedValue(null);
    mockVeiculoRepo.find.mockResolvedValue(veiculosPadrao());
    mockDriverServiceOptionRepo.find.mockResolvedValue([]);
    mockDriverDocumentTypeRepo.find.mockResolvedValue([]);
    mockDriverDocumentRepo.find.mockResolvedValue([]);
    mockCustomServiceRepo.find.mockResolvedValue([]);
  });

  it('passa ao banco só os elegíveis com posição, o raio atual e o corte de ping; quem o banco não devolve fica de fora', async () => {
    // posições "mentem" (as duas no mesmo ponto da origem): quem decide é o banco
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd2', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1'), motorista('d2')]);
    mockBusca.distanciasNoRaio.mockResolvedValue(new Map([['d2', 1.2]]));

    const antes = Date.now();
    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6, raioAtualKm: 4 });

    expect(result.convocados).toEqual(['d2']);
    const [p] = mockBusca.distanciasNoRaio.mock.calls[0];
    expect(p).toMatchObject({ tenantId: 'tenant-A', lat: -23.5, lng: -46.6, raioKm: 4 });
    expect(p.motoristaIds.sort()).toEqual(['d1', 'd2']);
    expect(antes - p.desde.getTime()).toBeGreaterThanOrEqual(5 * 60 * 1000 - 50);
  });

  it('consulta do banco falhando não derruba o despacho: cai no haversine em memória', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd2', lat: -22.9, lng: -43.2, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1'), motorista('d2')]);
    mockBusca.distanciasNoRaio.mockRejectedValue(new Error('function ll_to_earth does not exist'));

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6, raioAtualKm: 4 });

    expect(result.convocados).toEqual(['d1']);
  });

  it('sem origem conhecida não consulta o banco (distância 0, comportamento anterior)', async () => {
    mockTracking.getDriverPositions.mockResolvedValue([{ driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 }]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1')]);

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: null as any, origemLng: null as any });

    expect(mockBusca.distanciasNoRaio).not.toHaveBeenCalled();
    expect(result.convocados).toEqual(['d1']);
  });

  // F2-07 — prévia do motorista mais próximo de cada categoria (ETA de chegada).
  describe('motoristaMaisProximoPorCategoria (F2-07)', () => {
    const base = { tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6, categoriaIds: ['cat-go', 'cat-black'] };

    it('menor distância por categoria; ocupado, OFFLINE e fora do raio não contam; categoria sem ninguém = null', async () => {
      mockVeiculoRepo.find.mockResolvedValue([
        { motoristaId: 'd1', status: VeiculoStatus.ATIVO, serviceCategoryId: 'cat-go' },
        { motoristaId: 'd2', status: VeiculoStatus.ATIVO, serviceCategoryId: 'cat-go' },
        { motoristaId: 'd3', status: VeiculoStatus.ATIVO, serviceCategoryId: 'cat-go' },
        { motoristaId: 'd4', status: VeiculoStatus.ATIVO, serviceCategoryId: 'cat-black' },
        { motoristaId: 'd5', status: VeiculoStatus.ATIVO, serviceCategoryId: 'cat-black' },
      ]);
      mockMotoristaRepo.find.mockResolvedValue([
        motorista('d1'), motorista('d2'), motorista('d4', { onlineStatus: MotoristaOnlineStatus.OFFLINE }), motorista('d5'),
      ]);
      // d5 está a 50 km — além do raio máximo efetivo padrão (10 km).
      mockBusca.distanciasNoRaio.mockResolvedValue(new Map([['d1', 3.2], ['d2', 1.4], ['d5', 50]]));

      const r = await service.motoristaMaisProximoPorCategoria({ ...base, ocupados: new Set(['d3']) });

      expect(r.get('cat-go')).toBe(1.4);
      expect(r.get('cat-black')).toBeNull();
      const [p] = mockBusca.distanciasNoRaio.mock.calls[0];
      expect(p.motoristaIds.sort()).toEqual(['d1', 'd2', 'd5']); // d3 ocupado, d4 OFFLINE
      expect(mockVeiculoRepo.find).toHaveBeenCalledWith({ where: expect.objectContaining({ tenantId: 'tenant-A', status: VeiculoStatus.ATIVO }) });
    });

    it('sem veículo ativo na categoria não consulta o banco', async () => {
      mockVeiculoRepo.find.mockResolvedValue([]);
      const r = await service.motoristaMaisProximoPorCategoria({ ...base, ocupados: new Set() });
      expect([...r.values()]).toEqual([null, null]);
      expect(mockBusca.distanciasNoRaio).not.toHaveBeenCalled();
    });

    it('falha da consulta de proximidade vira "sem motorista", nunca erro', async () => {
      mockVeiculoRepo.find.mockResolvedValue([{ motoristaId: 'd1', status: VeiculoStatus.ATIVO, serviceCategoryId: 'cat-go' }]);
      mockMotoristaRepo.find.mockResolvedValue([motorista('d1')]);
      mockBusca.distanciasNoRaio.mockRejectedValue(new Error('function ll_to_earth does not exist'));
      const r = await service.motoristaMaisProximoPorCategoria({ ...base, ocupados: new Set() });
      expect(r.get('cat-go')).toBeNull();
    });
  });
});

describe('DispatchService.resolve — DIA-02 diária paga como requisito de elegibilidade', () => {
  let service: DispatchService;
  const mockDiaria = { semDiariaPagaHoje: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DispatchService,
        { provide: getRepositoryToken(DispatchSettings), useValue: mockSettingsRepo },
        { provide: getRepositoryToken(DispatchCategoryRule), useValue: mockRuleRepo },
        { provide: getRepositoryToken(DispatchModel), useValue: mockModelRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Veiculo), useValue: mockVeiculoRepo },
        { provide: getRepositoryToken(DriverServiceOption), useValue: mockDriverServiceOptionRepo },
        { provide: getRepositoryToken(DriverDocumentType), useValue: mockDriverDocumentTypeRepo },
        { provide: getRepositoryToken(DriverDocument), useValue: mockDriverDocumentRepo },
        { provide: getRepositoryToken(CustomService), useValue: mockCustomServiceRepo },
        { provide: AuditLogsService, useValue: mockAudit },
        { provide: TrackingService, useValue: mockTracking },
        { provide: MetricsService, useValue: mockMetrics },
        { provide: DiariaElegibilidadeService, useValue: mockDiaria },
      ],
    }).compile();
    service = module.get(DispatchService);
    jest.clearAllMocks();
    mockSettingsRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'settings-1', ...v }));
    mockSettingsRepo.create.mockImplementation((v: any) => v);
    mockRuleRepo.findOne.mockResolvedValue(null);
    mockVeiculoRepo.find.mockResolvedValue(veiculosPadrao());
    mockDriverServiceOptionRepo.find.mockResolvedValue([]);
    mockDriverDocumentTypeRepo.find.mockResolvedValue([]);
    mockDriverDocumentRepo.find.mockResolvedValue([]);
    mockCustomServiceRepo.find.mockResolvedValue([]);
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd2', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1'), motorista('d2')]);
  });

  it('motorista sem a diária de hoje paga não é convocado, mesmo online e no raio', async () => {
    mockDiaria.semDiariaPagaHoje.mockResolvedValue(new Set(['d1']));

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados).toEqual(['d2']);
    const [tenantId, ids] = mockDiaria.semDiariaPagaHoje.mock.calls[0];
    expect(tenantId).toBe('tenant-A');
    expect([...ids].sort()).toEqual(['d1', 'd2']);
  });

  it('diária paga (nenhum pendente) → todos seguem elegíveis', async () => {
    mockDiaria.semDiariaPagaHoje.mockResolvedValue(new Set());

    const result = await service.resolve({ tenantId: 'tenant-A', origemLat: -23.5, origemLng: -46.6 });

    expect(result.convocados.sort()).toEqual(['d1', 'd2']);
  });
});

// Progressão de motoristas — com a progressão ligada, quem atende cada
// categoria são as categorias LIBERADAS ao motorista (não só a do veículo), e
// a prioridade do nível só desempata distâncias equivalentes.
describe('DispatchService.resolve — progressão de motoristas', () => {
  let service: DispatchService;
  const fakeProgressao = { categoriasDespachaveis: jest.fn(), prioridades: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DispatchService,
        { provide: getRepositoryToken(DispatchSettings), useValue: mockSettingsRepo },
        { provide: getRepositoryToken(DispatchCategoryRule), useValue: mockRuleRepo },
        { provide: getRepositoryToken(DispatchModel), useValue: mockModelRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: getRepositoryToken(Veiculo), useValue: mockVeiculoRepo },
        { provide: getRepositoryToken(DriverServiceOption), useValue: mockDriverServiceOptionRepo },
        { provide: getRepositoryToken(DriverDocumentType), useValue: mockDriverDocumentTypeRepo },
        { provide: getRepositoryToken(DriverDocument), useValue: mockDriverDocumentRepo },
        { provide: getRepositoryToken(CustomService), useValue: mockCustomServiceRepo },
        { provide: AuditLogsService, useValue: mockAudit },
        { provide: TrackingService, useValue: mockTracking },
        { provide: MetricsService, useValue: mockMetrics },
        { provide: ProgressaoService, useValue: fakeProgressao },
      ],
    }).compile();
    service = module.get(DispatchService);
    jest.clearAllMocks();
    mockSettingsRepo.findOne.mockResolvedValue(null);
    mockSettingsRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'settings-1', ...v }));
    mockSettingsRepo.create.mockImplementation((v: any) => v);
    mockRuleRepo.findOne.mockResolvedValue(null);
    mockDriverServiceOptionRepo.find.mockResolvedValue([]);
    mockDriverDocumentTypeRepo.find.mockResolvedValue([]);
    mockDriverDocumentRepo.find.mockResolvedValue([]);
    mockCustomServiceRepo.find.mockResolvedValue([]);
    fakeProgressao.prioridades.mockResolvedValue(null);
    // os dois têm veículo da categoria básica
    mockVeiculoRepo.find.mockResolvedValue([
      { motoristaId: 'd1', serviceCategoryId: 'cat-basica', status: VeiculoStatus.ATIVO },
      { motoristaId: 'd2', serviceCategoryId: 'cat-basica', status: VeiculoStatus.ATIVO },
    ]);
    mockTracking.getDriverPositions.mockResolvedValue([
      { driverId: 'd1', lat: -23.5, lng: -46.6, onlineSinceMinutes: 5 },
      { driverId: 'd2', lat: -23.5005, lng: -46.6005, onlineSinceMinutes: 5 },
    ]);
    mockMotoristaRepo.find.mockResolvedValue([motorista('d1'), motorista('d2')]);
  });

  it('corrida Conforto só vai para quem tem Conforto liberado (mesmo com o veículo cadastrado na básica)', async () => {
    fakeProgressao.categoriasDespachaveis.mockResolvedValue(new Map([['d1', new Set(['cat-basica'])], ['d2', new Set(['cat-basica', 'cat-conforto'])]]));
    const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-conforto', origemLat: -23.5, origemLng: -46.6 });
    expect(result.convocados).toEqual(['d2']);
  });

  it('categoria rebaixada/pausada some da elegibilidade', async () => {
    fakeProgressao.categoriasDespachaveis.mockResolvedValue(new Map([['d1', new Set<string>()], ['d2', new Set(['cat-basica'])]]));
    const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-basica', origemLat: -23.5, origemLng: -46.6 });
    expect(result.convocados).toEqual(['d2']);
  });

  it('progressão desligada (null) mantém a regra antiga: categoria do veículo', async () => {
    fakeProgressao.categoriasDespachaveis.mockResolvedValue(null);
    const conforto = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-conforto', origemLat: -23.5, origemLng: -46.6 });
    expect(conforto.convocados).toEqual([]);
    const basica = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-basica', origemLat: -23.5, origemLng: -46.6 });
    expect(basica.convocados.sort()).toEqual(['d1', 'd2']);
  });

  it('falha da progressão nunca derruba o despacho (cai na categoria do veículo)', async () => {
    fakeProgressao.categoriasDespachaveis.mockRejectedValue(new Error('db fora'));
    const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-basica', origemLat: -23.5, origemLng: -46.6 });
    expect(result.convocados.sort()).toEqual(['d1', 'd2']);
  });

  it('prioridade do nível desempata distâncias equivalentes (ordem da oferta)', async () => {
    fakeProgressao.categoriasDespachaveis.mockResolvedValue(null);
    fakeProgressao.prioridades.mockResolvedValue({ toleranciaKm: 1, mapa: new Map([['d2', 2]]) });
    const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-basica', origemLat: -23.5, origemLng: -46.6 });
    // d2 está ~70 m mais longe, dentro da tolerância de 1 km: a prioridade o põe na frente.
    expect(result.convocados).toEqual(['d2', 'd1']);
  });

  it('fora da tolerância vale o mais perto, mesmo com prioridade', async () => {
    fakeProgressao.categoriasDespachaveis.mockResolvedValue(null);
    fakeProgressao.prioridades.mockResolvedValue({ toleranciaKm: 0.01, mapa: new Map([['d2', 2]]) });
    const result = await service.resolve({ tenantId: 'tenant-A', categoriaId: 'cat-basica', origemLat: -23.5, origemLng: -46.6 });
    expect(result.convocados).toEqual(['d1', 'd2']);
  });
});
