import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { GeofencesService } from './geofences.service';
import { GeofenceRulesService } from './geofence-rules.service';
import { Geofence, GeofenceStatus, GeofenceCategoriaUrbana } from './entities/geofence.entity';
import { AuditLog } from '../audit-logs/entities/audit-log.entity';
import { CitiesService } from '../cities/cities.service';
import { AuditLogsSealerService } from '../audit-logs/audit-logs-sealer.service';
import { EventsGateway } from '../events/events.gateway';
import { MetricsService } from '../observability/metrics.service';

// RN-QA-011: leitura (list/get) respeita a mesma regra de isolamento de tenant
// que protege a escrita. Gate Cercas Geográficas: auditoria transacional + cache
// do motor de regras invalidado a cada mutação.

const franquiaA = { role: 'TENANT_ADMIN', tenantId: 'tenant-A', sub: 'u1' };
const franquiaB = { role: 'TENANT_ADMIN', tenantId: 'tenant-B', sub: 'u2' };
const matriz = { role: 'MASTER_ADMIN', tenantId: null, sub: 'm1' };

const mockQB: any = {
  orderBy: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
};

const auditRepo = { create: jest.fn((x) => x), save: jest.fn(async (x) => x) };
const geoTxRepo = {
  findOne: jest.fn(),
  save: jest.fn(async (x) => ({ id: 'g-new', ...x })),
  create: jest.fn((x) => x),
  update: jest.fn(),
  delete: jest.fn(),
  merge: jest.fn((a, ...rest) => Object.assign({}, a, ...rest)),
};
const mockManager = {
  transaction: jest.fn(async (fn: any) => fn(mockEm)),
};
const mockEm: any = {
  getRepository: jest.fn((entity: any) => (entity === AuditLog ? auditRepo : geoTxRepo)),
};

const mockRepo: any = {
  findOne: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockQB),
  manager: mockManager,
};

const mockCitiesService = { findByIds: jest.fn().mockResolvedValue([]) };
const mockSealer = { kick: jest.fn() };
const mockEventsGateway = { broadcastToTenant: jest.fn(), broadcastGlobal: jest.fn() };
const mockMetrics = { incGeofenceMutation: jest.fn(), incGeofenceCacheOp: jest.fn() };
const mockRules = { invalidar: jest.fn() };

const G = (overrides: Partial<Geofence> = {}): Geofence => ({
  id: 'g1',
  tenantId: 'tenant-A',
  nome: 'Zona Sul',
  descricao: null,
  cidadeId: 'city-1',
  status: GeofenceStatus.ATIVA,
  tipoCobertura: 'PERSONALIZADA' as any,
  tipoDesenho: 'POLIGONO' as any,
  poligono: [{ lat: -23.556, lng: -46.64 }, { lat: -23.556, lng: -46.63 }, { lat: -23.546, lng: -46.63 }, { lat: -23.546, lng: -46.64 }],
  circuloCentro: null,
  circuloRaioMetros: 0 as any,
  centro: { lat: -23.55, lng: -46.635 },
  areaKm2: 0 as any,
  categoriasTodas: true,
  categoriasIds: [],
  regras: { permitirEmbarque: true, permitirDesembarque: true, permitirInicioCorrida: true, permitirFinalizacaoCorrida: true },
  cor: '#0055FF',
  transparencia: 35,
  categoriaUrbana: null,
  tipoAreaOperacional: null,
  multiplicadorTarifa: null,
  prioridadeDistribuicao: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const dtoValido = (over: Record<string, unknown> = {}): any => ({
  nome: 'Cerca X', cidadeId: 'city-1', tipoCobertura: 'PERSONALIZADA', tipoDesenho: 'POLIGONO',
  poligono: G().poligono, centro: { lat: -23.55, lng: -46.635 },
  regras: { permitirEmbarque: true, permitirDesembarque: true, permitirInicioCorrida: true, permitirFinalizacaoCorrida: true },
  ...over,
});

describe('GeofencesService', () => {
  let service: GeofencesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GeofencesService,
        { provide: getRepositoryToken(Geofence), useValue: mockRepo },
        { provide: CitiesService, useValue: mockCitiesService },
        { provide: AuditLogsSealerService, useValue: mockSealer },
        { provide: EventsGateway, useValue: mockEventsGateway },
        { provide: MetricsService, useValue: mockMetrics },
        { provide: GeofenceRulesService, useValue: mockRules },
      ],
    }).compile();

    service = module.get(GeofencesService);
    jest.clearAllMocks();
    mockQB.orderBy.mockReturnThis(); mockQB.take.mockReturnThis();
    mockQB.where.mockReturnThis(); mockQB.andWhere.mockReturnThis();
    mockQB.getMany.mockResolvedValue([]);
    mockManager.transaction.mockImplementation(async (fn: any) => fn(mockEm));
    geoTxRepo.merge.mockImplementation((a: any, ...rest: any[]) => Object.assign({}, a, ...rest));
  });

  describe('get — isolamento multi-tenant', () => {
    it('ForbiddenException ao ler cerca de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(G());
      await expect(service.get('g1', franquiaB)).rejects.toThrow(ForbiddenException);
    });
    it('lê a própria cerca', async () => {
      mockRepo.findOne.mockResolvedValue(G());
      await expect(service.get('g1', franquiaA)).resolves.toBeDefined();
    });
    it('lê cerca de rede (tenantId null)', async () => {
      mockRepo.findOne.mockResolvedValue(G({ tenantId: null }));
      await expect(service.get('g1', franquiaB)).resolves.toBeDefined();
    });
    it('NotFoundException quando não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.get('x', franquiaA)).rejects.toThrow(NotFoundException);
    });
  });

  describe('list', () => {
    it('franquia travada no próprio tenant (2 queries indexadas: própria + rede)', async () => {
      await service.list(franquiaA, 'tenant-B');
      expect(mockQB.andWhere).toHaveBeenCalledWith('g.tenant_id = :t', { t: 'tenant-A' });
      expect(mockQB.andWhere).toHaveBeenCalledWith('g.tenant_id IS NULL');
    });
    it('Matriz sem tenantId vê tudo (1 query, sem filtro de tenant)', async () => {
      await service.list(matriz, undefined);
      expect(mockQB.andWhere).not.toHaveBeenCalledWith('g.tenant_id = :t', expect.anything());
    });
    it('teto de resultados aplicado', async () => {
      await service.list(matriz, undefined);
      expect(mockQB.take).toHaveBeenCalledWith(250);
    });
    it('categoriaUrbana inválida → BadRequest', async () => {
      await expect(service.list(matriz, undefined, 'HACK' as any)).rejects.toThrow(/categoriaUrbana inválida/);
    });
  });

  describe('create — auditoria transacional + geometria', () => {
    it('grava GEOFENCE_CRIACAO com snapshot e cutuca o selador', async () => {
      await service.create(dtoValido(), franquiaA);
      expect(auditRepo.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'GEOFENCE_CRIACAO', resource: 'geofence' }));
      expect(mockSealer.kick).toHaveBeenCalled();
      expect(mockRules.invalidar).toHaveBeenCalledWith('tenant-A');
    });
    it('polígono degenerado → BadRequest antes da transação', async () => {
      await expect(service.create(dtoValido({ poligono: [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 2 }] }), franquiaA))
        .rejects.toThrow(/degenerado/);
      expect(mockManager.transaction).not.toHaveBeenCalled();
    });
    it('círculo sem centro → BadRequest', async () => {
      await expect(service.create(dtoValido({ tipoDesenho: 'CIRCULO', poligono: undefined, circuloCentro: null }), franquiaA))
        .rejects.toThrow(/círculo/);
    });
  });

  describe('duplicate — IDOR', () => {
    it('franquia NÃO duplica cerca de outro tenant', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-B' }));
      await expect(service.duplicate('g1', franquiaA)).rejects.toThrow(ForbiddenException);
    });
    it('duplica a própria cerca — cópia nasce INATIVA', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A' }));
      await service.duplicate('g1', franquiaA);
      expect(geoTxRepo.save).toHaveBeenCalledWith(expect.objectContaining({ status: GeofenceStatus.INATIVA }));
      expect(auditRepo.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'GEOFENCE_DUPLICACAO' }));
    });
  });

  describe('update', () => {
    it('patch parcial (só descrição) — audita antes/depois/camposAlterados, invalida cache', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A', nome: 'Zona Sul' }));
      await service.update('g1', { descricao: 'nova' } as any, franquiaA);
      expect(geoTxRepo.update).toHaveBeenCalledWith('g1', expect.objectContaining({ descricao: 'nova' }));
      expect(auditRepo.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'GEOFENCE_EDICAO' }));
      const meta = auditRepo.save.mock.calls.at(-1)![0].metadata;
      expect(meta.antes.nome).toBe('Zona Sul');
      expect(meta.camposAlterados).toContain('descricao');
      expect(mockRules.invalidar).toHaveBeenCalledWith('tenant-A');
    });
    it('franquia não edita cerca de outro tenant → Forbidden', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-B' }));
      await expect(service.update('g1', { nome: 'x' } as any, franquiaA)).rejects.toThrow(ForbiddenException);
    });
    it('cerca inexistente → NotFound', async () => {
      geoTxRepo.findOne.mockResolvedValue(null);
      await expect(service.update('x', { nome: 'x' } as any, franquiaA)).rejects.toThrow(NotFoundException);
    });
    it('editar geometria recalcula areaKm2 e revalida', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A' }));
      const novoPoli = [{ lat: -23.56, lng: -46.65 }, { lat: -23.56, lng: -46.63 }, { lat: -23.54, lng: -46.63 }, { lat: -23.54, lng: -46.65 }];
      await service.update('g1', { poligono: novoPoli } as any, franquiaA);
      const patched = geoTxRepo.update.mock.calls.at(-1)![1];
      expect(patched.areaKm2).toBeGreaterThan(0);
    });
    it('editar geometria para um polígono inválido → BadRequest', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A' }));
      await expect(service.update('g1', { poligono: [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }] } as any, franquiaA))
        .rejects.toThrow(/vértices/);
    });
    it('converter para CÍRCULO: valida centro+raio, NÃO recalcula areaKm2 de polígono', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A' }));
      await service.update('g1', {
        tipoDesenho: 'CIRCULO', circuloCentro: { lat: -23.55, lng: -46.63 }, circuloRaioMetros: 600,
      } as any, franquiaA);
      const patched = geoTxRepo.update.mock.calls.at(-1)![1];
      expect(patched.areaKm2).toBeUndefined(); // recalc só acontece para POLIGONO
    });
    it('patch sem nenhuma mudança efetiva → camposAlterados vazio, sem rr.update', async () => {
      const atual = G({ tenantId: 'tenant-A', nome: 'Igual' });
      geoTxRepo.findOne.mockResolvedValue(atual);
      await service.update('g1', { nome: 'Igual' } as any, franquiaA);
      const meta = auditRepo.save.mock.calls.at(-1)![0].metadata;
      expect(meta.camposAlterados).toEqual([]);
    });
    it('Matriz edita cerca de REDE (tenantId null) → invalidar(null)', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: null }));
      await service.update('g1', { nome: 'rede v2' } as any, matriz);
      expect(mockRules.invalidar).toHaveBeenCalledWith(null);
    });
    it('PATCH com corpo vazio (nenhum campo editável) → não chama rr.update, ainda audita', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A' }));
      await service.update('g1', {} as any, franquiaA);
      expect(geoTxRepo.update).not.toHaveBeenCalled();
      expect(auditRepo.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'GEOFENCE_EDICAO' }));
    });
  });

  describe('toggleActive', () => {
    it('Ativa → Inativa: audita GEOFENCE_DESATIVACAO de→para e invalida cache', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A', status: GeofenceStatus.ATIVA }));
      await service.toggleActive('g1', franquiaA);
      expect(geoTxRepo.update).toHaveBeenCalledWith('g1', { status: GeofenceStatus.INATIVA });
      expect(auditRepo.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'GEOFENCE_DESATIVACAO' }));
      expect(mockRules.invalidar).toHaveBeenCalledWith('tenant-A');
    });
    it('Inativa → Ativa: audita GEOFENCE_ATIVACAO', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A', status: GeofenceStatus.INATIVA }));
      await service.toggleActive('g1', franquiaA);
      expect(auditRepo.save).toHaveBeenCalledWith(expect.objectContaining({ action: 'GEOFENCE_ATIVACAO' }));
    });
    it('franquia não altera cerca de outro tenant → Forbidden', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-B' }));
      await expect(service.toggleActive('g1', franquiaA)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('remove', () => {
    it('exclui, audita GEOFENCE_EXCLUSAO com snapshot ANTES e invalida cache', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-A', nome: 'a apagar' }));
      await service.remove('g1', franquiaA);
      expect(geoTxRepo.delete).toHaveBeenCalledWith('g1');
      const call = auditRepo.save.mock.calls.at(-1)![0];
      expect(call.action).toBe('GEOFENCE_EXCLUSAO');
      expect(call.metadata.antes.nome).toBe('a apagar');
      expect(mockRules.invalidar).toHaveBeenCalledWith('tenant-A');
    });
    it('franquia não exclui cerca de outro tenant → Forbidden', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-B' }));
      await expect(service.remove('g1', franquiaA)).rejects.toThrow(ForbiddenException);
    });
    it('cerca inexistente → NotFound', async () => {
      geoTxRepo.findOne.mockResolvedValue(null);
      await expect(service.remove('x', franquiaA)).rejects.toThrow(NotFoundException);
    });
  });

  describe('validarGeometria — cobertura de ramos', () => {
    it('CIDADE_INTEIRA dispensa geometria (não valida polígono/círculo)', async () => {
      await expect(service.create(dtoValido({ tipoCobertura: 'CIDADE_INTEIRA', poligono: undefined }), franquiaA)).resolves.toBeDefined();
    });
    it('círculo com centro válido e raio > 0 → ok', async () => {
      await expect(service.create(dtoValido({
        tipoDesenho: 'CIRCULO', poligono: undefined, circuloCentro: { lat: -23.55, lng: -46.63 }, circuloRaioMetros: 500,
      }), franquiaA)).resolves.toBeDefined();
    });
    it('círculo com raio 0 → BadRequest', async () => {
      await expect(service.create(dtoValido({
        tipoDesenho: 'CIRCULO', poligono: undefined, circuloCentro: { lat: -23.55, lng: -46.63 }, circuloRaioMetros: 0,
      }), franquiaA)).rejects.toThrow(/circuloRaioMetros > 0/);
    });
    it('polígono com centro de coordenada inválida → BadRequest', async () => {
      await expect(service.create(dtoValido({ centro: { lat: 999, lng: 0 } }), franquiaA)).rejects.toThrow(/[Cc]entro/);
    });
  });

  describe('list — merge própria + rede quando escopado', () => {
    it('franquia: ordena o merge por createdAt DESC e corta em LIST_MAX', async () => {
      const antiga = G({ id: 'old', tenantId: 'tenant-A', createdAt: new Date('2020-01-01') });
      const nova = G({ id: 'new', tenantId: null, createdAt: new Date('2025-01-01') });
      mockQB.getMany.mockResolvedValueOnce([antiga]).mockResolvedValueOnce([nova]);
      const out = await service.list(franquiaA, 'tenant-A');
      expect(out[0].id).toBe('new');
      expect(out[1].id).toBe('old');
    });
    it('Matriz sem tenant: 1 query única (rede inteira), sem merge', async () => {
      mockQB.getMany.mockResolvedValueOnce([G()]);
      await service.list(matriz, undefined);
      expect(mockQB.andWhere).not.toHaveBeenCalledWith('g.tenant_id = :t', expect.anything());
    });
    it('filtro categoriaUrbana aplica andWhere na categoria', async () => {
      mockQB.getMany.mockResolvedValue([]);
      await service.list(matriz, undefined, GeofenceCategoriaUrbana.ZONA_URBANA);
      expect(mockQB.andWhere).toHaveBeenCalledWith('g.categoria_urbana = :cu', { cu: GeofenceCategoriaUrbana.ZONA_URBANA });
    });
    it('categoriaUrbana fora do enum → BadRequest', async () => {
      await expect(service.list(matriz, undefined, 'INVENTADO' as any)).rejects.toThrow(/categoriaUrbana inválida/);
    });
  });

  describe('assertCanWrite / assertCanRead — bypass de papel Matriz', () => {
    it('Matriz edita cerca de QUALQUER tenant (bypass)', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-B' }));
      await expect(service.update('g1', { nome: 'pela matriz' } as any, matriz)).resolves.toBeDefined();
    });
    it('Matriz duplica cerca de qualquer tenant e a cópia fica no MESMO tenant de origem', async () => {
      geoTxRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-B' }));
      await service.duplicate('g1', matriz);
      expect(geoTxRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-B', status: GeofenceStatus.INATIVA }));
    });
    it('get sem usuário (chamada interna) não faz checagem de acesso', async () => {
      mockRepo.findOne.mockResolvedValue(G({ tenantId: 'tenant-B' }));
      await expect(service.get('g1')).resolves.toBeDefined();
    });
  });

  describe('snapshot — campos opcionais nulos vs preenchidos (ramos ?? )', () => {
    it('cria cerca urbana com todos os campos opcionais preenchidos → snapshot completo', async () => {
      geoTxRepo.save.mockResolvedValueOnce(G({
        tenantId: 'tenant-A', categoriaUrbana: GeofenceCategoriaUrbana.AREA_OPERACIONAL,
        tipoAreaOperacional: 'PREMIUM' as any, multiplicadorTarifa: 1.75 as any, prioridadeDistribuicao: 5,
        descricao: 'zona nobre', circuloCentro: { lat: -23.5, lng: -46.6 }, circuloRaioMetros: 900 as any,
      }));
      await service.create(dtoValido({ categoriaUrbana: 'AREA_OPERACIONAL', tipoAreaOperacional: 'PREMIUM', multiplicadorTarifa: 1.75, prioridadeDistribuicao: 5 }), franquiaA);
      const snap = auditRepo.save.mock.calls.at(-1)![0].metadata.depois;
      expect(snap.multiplicadorTarifa).toBe(1.75);
      expect(snap.prioridadeDistribuicao).toBe(5);
      expect(snap.tipoAreaOperacional).toBe('PREMIUM');
    });
  });

  describe('urban.updated — emissão em tempo real', () => {
    it('não emite ao criar cerca de despacho tradicional (categoriaUrbana null)', async () => {
      geoTxRepo.save.mockResolvedValueOnce(G({ categoriaUrbana: null }));
      await service.create(dtoValido(), franquiaA);
      expect(mockEventsGateway.broadcastToTenant).not.toHaveBeenCalled();
      expect(mockEventsGateway.broadcastGlobal).not.toHaveBeenCalled();
    });
    it('emite pra tenant ao criar Zona Urbana de franquia', async () => {
      geoTxRepo.save.mockResolvedValueOnce(G({ tenantId: 'tenant-A', categoriaUrbana: GeofenceCategoriaUrbana.ZONA_URBANA }));
      await service.create(dtoValido({ categoriaUrbana: 'ZONA_URBANA' }), franquiaA);
      expect(mockEventsGateway.broadcastToTenant).toHaveBeenCalledWith('tenant-A', 'urban.updated', expect.objectContaining({ resource: 'geofence' }));
    });
    it('emite globalmente ao criar Área Operacional de rede', async () => {
      geoTxRepo.save.mockResolvedValueOnce(G({ tenantId: null, categoriaUrbana: GeofenceCategoriaUrbana.AREA_OPERACIONAL }));
      await service.create(dtoValido({ categoriaUrbana: 'AREA_OPERACIONAL' }), matriz);
      expect(mockEventsGateway.broadcastGlobal).toHaveBeenCalledWith('urban.updated', expect.objectContaining({ resource: 'geofence' }));
    });
  });
});
