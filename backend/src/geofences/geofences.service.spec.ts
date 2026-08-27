import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { GeofencesService } from './geofences.service';
import { Geofence, GeofenceStatus, GeofenceCategoriaUrbana } from './entities/geofence.entity';
import { CitiesService } from '../cities/cities.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EventsGateway } from '../events/events.gateway';

// RN-QA-011: leitura (list/get) precisa respeitar a mesma regra de isolamento de
// tenant que já protegia a escrita (achado real de auditoria — list/get estavam
// completamente abertos, sem @Roles nem tenant scoping).

const franquiaA = { role: 'TENANT_ADMIN', tenantId: 'tenant-A' };
const franquiaB = { role: 'TENANT_ADMIN', tenantId: 'tenant-B' };
const matriz = { role: 'MASTER_ADMIN', tenantId: null };

const mockQB: any = {
  orderBy: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
};

const mockRepo = {
  findOne: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockQB),
  save: jest.fn(),
  create: jest.fn((x) => x),
  update: jest.fn(),
  delete: jest.fn(),
};
const mockCitiesService = { findByIds: jest.fn().mockResolvedValue([]) };
const mockAuditLogsService = { log: jest.fn() };
const mockEventsGateway = { broadcastToTenant: jest.fn(), broadcastGlobal: jest.fn() };

const makeGeofence = (overrides: Partial<Geofence> = {}): Partial<Geofence> => ({
  id: 'g1',
  tenantId: 'tenant-A',
  nome: 'Zona Sul',
  cidadeId: 'city-1',
  status: GeofenceStatus.ATIVA,
  circuloRaioMetros: 0 as any,
  areaKm2: 0 as any,
  ...overrides,
});

describe('GeofencesService — isolamento multi-tenant em leitura (RN-QA-011)', () => {
  let service: GeofencesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GeofencesService,
        { provide: getRepositoryToken(Geofence), useValue: mockRepo },
        { provide: CitiesService, useValue: mockCitiesService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<GeofencesService>(GeofencesService);
    jest.clearAllMocks();
    mockQB.orderBy.mockReturnThis();
    mockQB.where.mockReturnThis();
    mockQB.andWhere.mockReturnThis();
    mockQB.getMany.mockResolvedValue([]);
  });

  describe('get', () => {
    it('lança ForbiddenException ao ler cerca de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makeGeofence());
      await expect(service.get('g1', franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('permite ler cerca do próprio tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makeGeofence());
      await expect(service.get('g1', franquiaA)).resolves.toBeDefined();
    });

    it('permite ler cerca de rede (tenantId null) de qualquer franquia', async () => {
      mockRepo.findOne.mockResolvedValue(makeGeofence({ tenantId: null }));
      await expect(service.get('g1', franquiaB)).resolves.toBeDefined();
    });

    it('MASTER_ADMIN lê cerca de qualquer tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makeGeofence());
      await expect(service.get('g1', matriz)).resolves.toBeDefined();
    });

    it('lança NotFoundException quando a cerca não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.get('inexistente', franquiaA)).rejects.toThrow(NotFoundException);
    });
  });

  describe('list', () => {
    it('franquia é sempre travada no próprio tenant, ignorando tenantId da query', async () => {
      await service.list(franquiaA, 'tenant-B');
      expect(mockQB.where).toHaveBeenCalledWith('g.tenant_id IS NULL OR g.tenant_id = :tenantId', { tenantId: 'tenant-A' });
    });

    it('MASTER_ADMIN pode filtrar por qualquer tenantId da query', async () => {
      await service.list(matriz, 'tenant-B');
      expect(mockQB.where).toHaveBeenCalledWith('g.tenant_id IS NULL OR g.tenant_id = :tenantId', { tenantId: 'tenant-B' });
    });

    it('MASTER_ADMIN sem tenantId vê tudo (sem filtro)', async () => {
      await service.list(matriz, undefined);
      expect(mockQB.where).not.toHaveBeenCalled();
    });

    it('filtra por categoriaUrbana quando informado (abas da Central de Inteligência Urbana)', async () => {
      await service.list(matriz, undefined, GeofenceCategoriaUrbana.ZONA_URBANA);
      expect(mockQB.andWhere).toHaveBeenCalledWith('g.categoria_urbana = :categoriaUrbana', {
        categoriaUrbana: GeofenceCategoriaUrbana.ZONA_URBANA,
      });
    });

    it('não filtra por categoriaUrbana quando omitido (cercas-geograficas continua vendo tudo)', async () => {
      await service.list(matriz, undefined);
      expect(mockQB.andWhere).not.toHaveBeenCalled();
    });
  });

  describe('urban.updated — emissão em tempo real (BR-CIU-008)', () => {
    it('não emite nada ao criar cerca de despacho tradicional (categoriaUrbana null)', async () => {
      mockRepo.save.mockResolvedValue(makeGeofence({ categoriaUrbana: null } as any));
      await service.create({ nome: 'Cerca despacho' } as any, franquiaA, 'user-1');
      expect(mockEventsGateway.broadcastToTenant).not.toHaveBeenCalled();
      expect(mockEventsGateway.broadcastGlobal).not.toHaveBeenCalled();
    });

    it('emite pra tenant ao criar Zona Urbana de uma franquia', async () => {
      mockRepo.save.mockResolvedValue(
        makeGeofence({ tenantId: 'tenant-A', categoriaUrbana: GeofenceCategoriaUrbana.ZONA_URBANA } as any),
      );
      await service.create({ nome: 'Zona Centro' } as any, franquiaA, 'user-1');
      expect(mockEventsGateway.broadcastToTenant).toHaveBeenCalledWith(
        'tenant-A',
        'urban.updated',
        expect.objectContaining({ resource: 'geofence' }),
      );
      expect(mockEventsGateway.broadcastGlobal).not.toHaveBeenCalled();
    });

    it('emite globalmente ao criar Área Operacional de rede (tenantId null)', async () => {
      mockRepo.save.mockResolvedValue(
        makeGeofence({ tenantId: null, categoriaUrbana: GeofenceCategoriaUrbana.AREA_OPERACIONAL } as any),
      );
      await service.create({ nome: 'Área Premium Rede' } as any, matriz, 'user-1');
      expect(mockEventsGateway.broadcastGlobal).toHaveBeenCalledWith('urban.updated', expect.objectContaining({ resource: 'geofence' }));
      expect(mockEventsGateway.broadcastToTenant).not.toHaveBeenCalled();
    });
  });
});
