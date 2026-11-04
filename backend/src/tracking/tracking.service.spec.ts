import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TrackingService } from './tracking.service';
import { Location } from './entities/location.entity';
import { MapsService } from './maps.service';
import { Role } from '../roles/roles.enum';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { RideEventsService } from '../ride-events/ride-events.service';
import { EventsGateway } from '../events/events.gateway';

// RN-QA-009: localização em tempo real é dado sensível — isolamento multi-tenant
// (achado real de auditoria: nenhum GET filtrava por tenant antes desta correção).

const tenantA = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const tenantB = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const master = { role: Role.MASTER_ADMIN, tenantId: undefined };

const mockRepo = { findOne: jest.fn(), find: jest.fn(), create: jest.fn(), save: jest.fn(), createQueryBuilder: jest.fn() };
const mockMapsService = { getRoute: jest.fn() };
const mockCorridasRepo = { findOne: jest.fn(), update: jest.fn() };
const mockMotoristasRepo = { findOne: jest.fn() };
const mockRideEventsService = { registrar: jest.fn().mockResolvedValue(undefined), listByRide: jest.fn() };
const mockEventsGateway = { broadcastToRide: jest.fn() };

// M-08: a partir da correção, updateLocation resolve o motorista pelo JWT.
const driverReq = { sub: 'user-driver-A', role: Role.DRIVER, tenantId: 'tenant-A' };

describe('TrackingService — isolamento multi-tenant (RN-QA-009)', () => {
  let service: TrackingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TrackingService,
        { provide: getRepositoryToken(Location), useValue: mockRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: MapsService, useValue: mockMapsService },
        { provide: RideEventsService, useValue: mockRideEventsService },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<TrackingService>(TrackingService);
    jest.clearAllMocks();
    mockRepo.create.mockImplementation((v) => v);
    mockRepo.save.mockImplementation((v) => Promise.resolve({ id: 'loc-1', ...v }));
    mockCorridasRepo.findOne.mockResolvedValue(null);
    // M-08: por padrão o JWT resolve pro motorista dos testes de zona (motorista-1) no tenant-A.
    mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', tenantId: 'tenant-A', userId: 'user-driver-A' });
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
      innerJoin: jest.fn().mockReturnThis(),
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
      mockQ.innerJoin.mockReturnThis();
      mockQ.where.mockReturnThis();
      mockQ.andWhere.mockReturnThis();
      mockQ.orderBy.mockReturnThis();
      mockQ.addOrderBy.mockReturnThis();
      mockQ.getRawMany.mockResolvedValue([]);
    });

    it('Etapa 9 — filtra só motoristas ATIVO (INNER JOIN em motoristas.status)', async () => {
      await service.getDriversOnline(tenantA, undefined);
      expect(mockQ.innerJoin).toHaveBeenCalledWith(
        'motoristas', 'm',
        expect.stringContaining("m.status = 'ATIVO'"),
      );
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

  // Card 02 — Corrida Aceita: detecção de zona de chegada (100m/50m), só
  // preparada aqui, sem nenhuma tela consumindo ainda.
  describe('P0-18 — posição ao vivo para o passageiro', () => {
    const dto = { rideId: 'ride-1', latitude: -21.13, longitude: -48.97, heading: 90, speed: 8, recordedAt: '2026-11-02T10:00:00.000Z' };

    it('ping da corrida do próprio motorista vira `driver.location` na sala da corrida', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce({ id: 'ride-1', motoristaId: 'motorista-1' });
      await service.updateLocation(dto as any, driverReq as any);
      expect(mockEventsGateway.broadcastToRide).toHaveBeenCalledWith('ride-1', 'driver.location', expect.objectContaining({
        driverId: 'motorista-1', rideId: 'ride-1', lat: -21.13, lng: -48.97, heading: 90, speed: 8, recordedAt: '2026-11-02T10:00:00.000Z',
      }));
    });

    it('rideId de corrida alheia não é retransmitido', async () => {
      mockCorridasRepo.findOne.mockResolvedValueOnce({ id: 'ride-1', motoristaId: 'outro-motorista' });
      await service.updateLocation(dto as any, driverReq as any);
      expect(mockEventsGateway.broadcastToRide).not.toHaveBeenCalledWith('ride-1', 'driver.location', expect.anything());
    });

    // P0-17 / F5-10 — a tarefa de GPS em segundo plano não manda rideId.
    it('ping sem rideId vai para a corrida ao vivo do motorista do JWT (trilha sem buracos)', async () => {
      const { rideId: _ignorado, ...semRide } = dto;
      mockCorridasRepo.findOne.mockResolvedValueOnce({ id: 'ride-viva' });
      const salvo = await service.updateLocation(semRide as any, driverReq as any);
      const where = mockCorridasRepo.findOne.mock.calls[0][0].where;
      expect(where.motoristaId).toBe('motorista-1');
      expect(where.tenantId).toBe('tenant-A');
      expect(salvo.rideId).toBe('ride-viva');
      expect(mockEventsGateway.broadcastToRide).toHaveBeenCalledWith('ride-viva', 'driver.location', expect.objectContaining({ lat: -21.13 }));
    });

    it('ping sem rideId e sem corrida ao vivo fica sem corrida (motorista só online)', async () => {
      const { rideId: _ignorado, ...semRide } = dto;
      mockCorridasRepo.findOne.mockResolvedValueOnce(null);
      const salvo = await service.updateLocation(semRide as any, driverReq as any);
      expect(salvo.rideId).toBeUndefined();
      expect(mockEventsGateway.broadcastToRide).not.toHaveBeenCalledWith(expect.anything(), 'driver.location', expect.anything());
    });
  });

  describe('updateLocation — Matriz sem driverId', () => {
    it('→ 400, sem consultar motorista (antes: where { id: undefined } → 500)', async () => {
      mockMotoristasRepo.findOne.mockClear();
      await expect(service.updateLocation({ latitude: -21, longitude: -48 } as any, master as any))
        .rejects.toThrow(BadRequestException);
      expect(mockMotoristasRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('updateLocation — detecção de zona de chegada (Card 02)', () => {
    const baseDto = { driverId: 'motorista-1', tenantId: 'tenant-A', latitude: -21.1376, longitude: -48.9764, recordedAt: new Date().toISOString() };

    it('sempre salva a localização mesmo sem nenhuma corrida ativa do motorista', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(null);
      const result = await service.updateLocation(baseDto as any, driverReq as any);
      expect(result).toEqual(expect.objectContaining({ driverId: 'motorista-1' }));
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    // M-08 (CRÍTICO): DRIVER não grava ping com driverId/tenantId de outro.
    it('M-08: ignora driverId/tenantId do corpo e usa a identidade do JWT', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(null);
      const saved = await service.updateLocation(
        { driverId: 'motorista-VITIMA', tenantId: 'tenant-OUTRO', latitude: -21.1, longitude: -48.9, recordedAt: new Date().toISOString() } as any,
        driverReq as any,
      );
      expect(saved).toEqual(expect.objectContaining({ driverId: 'motorista-1', tenantId: 'tenant-A' }));
    });

    it('M-08: sem sessão de motorista → ForbiddenException', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.updateLocation(baseDto as any, driverReq as any)).rejects.toThrow();
    });

    it('não faz nada quando o motorista está longe do embarque (> 100m)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.MOTORISTA_ACEITO,
        origemLat: -21.1400, origemLng: -48.9800, arrivalZoneEnteredAt: null, readyForArrivalAt: null,
      });
      // ~700m de distância (coordenadas propositalmente afastadas)
      await service.updateLocation({ ...baseDto, latitude: -21.1330, longitude: -48.9720 } as any, driverReq as any);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      expect(mockRideEventsService.registrar).not.toHaveBeenCalled();
    });

    it('cruzar 100m seta arrivalZoneEnteredAt e audita driver.near_pickup via RideEventsService', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.MOTORISTA_ACEITO,
        origemLat: -21.1376, origemLng: -48.9764, arrivalZoneEnteredAt: null, readyForArrivalAt: null,
      });
      // mesma coordenada da origem — distância ~0
      await service.updateLocation({ ...baseDto, latitude: -21.1376, longitude: -48.9764 } as any, driverReq as any);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ arrivalZoneEnteredAt: expect.any(Date) }));
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
        rideId: 'corrida-1', tenantId: 'tenant-A', event: 'driver.near_pickup',
        metadata: expect.objectContaining({ driverId: 'motorista-1' }),
      }));
    });

    it('cruzar 50m também seta readyForArrivalAt, sem evento dedicado (não exibido ainda)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.MOTORISTA_ACEITO,
        origemLat: -21.1376, origemLng: -48.9764, arrivalZoneEnteredAt: null, readyForArrivalAt: null,
      });
      await service.updateLocation({ ...baseDto, latitude: -21.1376, longitude: -48.9764 } as any, driverReq as any);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({ readyForArrivalAt: expect.any(Date) }));
      expect(mockRideEventsService.registrar).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'ready_for_arrival' }));
    });

    it('idempotente — não regrava arrivalZoneEnteredAt nem reaudita quando já setado', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.MOTORISTA_ACEITO,
        origemLat: -21.1376, origemLng: -48.9764, arrivalZoneEnteredAt: new Date(), readyForArrivalAt: new Date(),
      });
      await service.updateLocation({ ...baseDto, latitude: -21.1376, longitude: -48.9764 } as any, driverReq as any);

      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
      expect(mockRideEventsService.registrar).not.toHaveBeenCalled();
    });

    it('nunca derruba o salvamento da localização se a detecção falhar', async () => {
      mockCorridasRepo.findOne.mockRejectedValue(new Error('db indisponível'));
      const result = await service.updateLocation(baseDto as any, driverReq as any);
      expect(result).toEqual(expect.objectContaining({ driverId: 'motorista-1' }));
    });
  });

  describe('detectarZonaDeParada (dinâmica de paradas)', () => {
    const baseDto = { driverId: 'motorista-1', tenantId: 'tenant-A', latitude: -21.1376, longitude: -48.9764, recordedAt: new Date().toISOString() };

    it('cruzar 100m da primeira parada não visitada audita driver.near_stop e marca zonaEnteradaAt', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.EM_ANDAMENTO,
        paradas: [
          { endereco: 'Padaria', lat: -21.1376, lng: -48.9764 },
          { endereco: 'Farmácia', lat: -21.15, lng: -48.99 },
        ],
      });
      // mesma coordenada da 1ª parada — distância ~0
      await service.updateLocation({ ...baseDto, latitude: -21.1376, longitude: -48.9764 } as any, driverReq as any);

      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', {
        paradas: expect.arrayContaining([expect.objectContaining({ endereco: 'Padaria', zonaEnteradaAt: expect.any(String) })]),
      });
      expect(mockRideEventsService.registrar).toHaveBeenCalledWith(expect.objectContaining({
        event: 'driver.near_stop', metadata: expect.objectContaining({ driverId: 'motorista-1', paradaIndex: 0 }),
      }));
    });

    it('mira a próxima parada não visitada quando a primeira já tem chegadaAt', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.EM_ANDAMENTO,
        paradas: [
          { endereco: 'Padaria', lat: -21.1376, lng: -48.9764, chegadaAt: new Date().toISOString() },
          { endereco: 'Farmácia', lat: -21.15, lng: -48.99 },
        ],
      });
      // mesma coordenada da 1ª parada (já visitada, ignorada) — longe da 2ª, que é o alvo real agora
      await service.updateLocation({ ...baseDto, latitude: -21.1376, longitude: -48.9764 } as any, driverReq as any);

      expect(mockRideEventsService.registrar).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'driver.near_stop' }));
    });

    it('não emite de novo quando zonaEnteradaAt já está setado (idempotente)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.EM_ANDAMENTO,
        paradas: [{ endereco: 'Padaria', lat: -21.1376, lng: -48.9764, zonaEnteradaAt: new Date().toISOString() }],
      });
      await service.updateLocation({ ...baseDto, latitude: -21.1376, longitude: -48.9764 } as any, driverReq as any);

      expect(mockRideEventsService.registrar).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'driver.near_stop' }));
    });

    it('não faz nada quando todas as paradas já foram concluídas', async () => {
      mockCorridasRepo.findOne.mockResolvedValue({
        id: 'corrida-1', tenantId: 'tenant-A', status: CorridaStatus.EM_ANDAMENTO,
        paradas: [{ endereco: 'Padaria', lat: -21.1376, lng: -48.9764, chegadaAt: new Date().toISOString(), concluidaAt: new Date().toISOString() }],
      });
      await service.updateLocation({ ...baseDto, latitude: -21.1376, longitude: -48.9764 } as any, driverReq as any);

      expect(mockRideEventsService.registrar).not.toHaveBeenCalledWith(expect.objectContaining({ event: 'driver.near_stop' }));
    });
  });
});
