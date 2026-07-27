import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { TrackingService } from './tracking.service';
import { Location } from './entities/location.entity';
import { MapsService } from './maps.service';
import { Role } from '../roles/roles.enum';

// RN-QA-009: localização em tempo real é dado sensível — isolamento multi-tenant
// (achado real de auditoria: nenhum GET filtrava por tenant antes desta correção).

const tenantA = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const tenantB = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const master = { role: Role.MASTER_ADMIN, tenantId: undefined };

const mockRepo = { findOne: jest.fn(), find: jest.fn(), create: jest.fn(), save: jest.fn(), createQueryBuilder: jest.fn() };
const mockMapsService = { getRoute: jest.fn() };

describe('TrackingService — isolamento multi-tenant (RN-QA-009)', () => {
  let service: TrackingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TrackingService,
        { provide: getRepositoryToken(Location), useValue: mockRepo },
        { provide: MapsService, useValue: mockMapsService },
      ],
    }).compile();

    service = module.get<TrackingService>(TrackingService);
    jest.clearAllMocks();
  });

  describe('getLatestByRide', () => {
    it('filtra por tenantId do requester quando não-master', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'loc1', rideId: 'r1', tenantId: 'tenant-A' });
      await service.getLatestByRide('r1', tenantA);
      expect(mockRepo.findOne).toHaveBeenCalledWith({
        where: { rideId: 'r1', tenantId: 'tenant-A' },
        order: { recordedAt: 'DESC' },
      });
    });

    it('MASTER_ADMIN não filtra por tenantId', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'loc1', rideId: 'r1', tenantId: 'tenant-A' });
      await service.getLatestByRide('r1', master);
      expect(mockRepo.findOne).toHaveBeenCalledWith({
        where: { rideId: 'r1' },
        order: { recordedAt: 'DESC' },
      });
    });

    it('lança NotFoundException quando não encontrado', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.getLatestByRide('ghost', tenantA)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getLatestByDriver', () => {
    it('filtra por tenantId do requester quando não-master', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'loc1', driverId: 'd1', tenantId: 'tenant-A' });
      await service.getLatestByDriver('d1', tenantB);
      expect(mockRepo.findOne).toHaveBeenCalledWith({
        where: { driverId: 'd1', tenantId: 'tenant-B' },
        order: { recordedAt: 'DESC' },
      });
    });
  });

  describe('getDriversOnline', () => {
    const mockQ: any = {
      distinctOn: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    };

    beforeEach(() => {
      mockRepo.createQueryBuilder.mockReturnValue(mockQ);
      Object.values(mockQ).forEach((fn: any) => fn.mockClear?.());
      mockQ.distinctOn.mockReturnThis();
      mockQ.select.mockReturnThis();
      mockQ.addSelect.mockReturnThis();
      mockQ.where.mockReturnThis();
      mockQ.andWhere.mockReturnThis();
      mockQ.orderBy.mockReturnThis();
      mockQ.addOrderBy.mockReturnThis();
      mockQ.getRawMany.mockResolvedValue([]);
    });

    it('não-master sempre filtra pelo próprio tenantId, ignorando o param', async () => {
      await service.getDriversOnline(tenantA, 'tenant-outro');
      expect(mockQ.andWhere).toHaveBeenCalledWith('l.tenant_id = :tenantId', { tenantId: 'tenant-A' });
    });

    it('MASTER_ADMIN pode filtrar por qualquer tenantId informado', async () => {
      await service.getDriversOnline(master, 'tenant-X');
      expect(mockQ.andWhere).toHaveBeenCalledWith('l.tenant_id = :tenantId', { tenantId: 'tenant-X' });
    });
  });
});
