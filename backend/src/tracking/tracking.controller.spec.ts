import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { TrackingController } from './tracking.controller';
import { TrackingService } from './tracking.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
const user = { role: Role.TENANT_ADMIN, tenantId: 't1' };

const mockTrackingService = {
  updateLocation: jest.fn(),
  getLatestByRide: jest.fn(),
  getHistoryByRide: jest.fn(),
  getLatestByDriver: jest.fn(),
  getDriversOnline: jest.fn(),
  getDriverPositions: jest.fn(),
  calculateRoute: jest.fn(),
  placesAutocomplete: jest.fn(),
  placeDetails: jest.fn(),
};

describe('TrackingController', () => {
  let controller: TrackingController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TrackingController],
      providers: [{ provide: TrackingService, useValue: mockTrackingService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<TrackingController>(TrackingController);
    jest.clearAllMocks();
  });

  describe('updateLocation', () => {
    it('delega ao service e envelopa a resposta', async () => {
      const dto = { rideId: 'r1', lat: -23.5, lng: -46.6 } as any;
      mockTrackingService.updateLocation.mockResolvedValue({ id: 'loc1' });

      const result = await controller.updateLocation(dto, { sub: 'u1', role: 'DRIVER' } as any);

      expect(mockTrackingService.updateLocation).toHaveBeenCalledWith(dto, expect.objectContaining({ sub: 'u1' }));
      expect(result).toEqual({ success: true, data: { id: 'loc1' } });
    });
  });

  // Antes: `input` ausente estourava `undefined.trim()` no MapsService (500).
  describe('proxy de Places — parâmetros obrigatórios', () => {
    it('autocomplete sem input → 400, sem chamar o Google', async () => {
      await expect(controller.placesAutocomplete(undefined as any, 'sess')).rejects.toThrow(BadRequestException);
      expect(mockTrackingService.placesAutocomplete).not.toHaveBeenCalled();
    });

    it('autocomplete sem sessionToken → 400', async () => {
      await expect(controller.placesAutocomplete('av paulista', undefined as any)).rejects.toThrow(BadRequestException);
    });

    it('details sem placeId → 400', async () => {
      await expect(controller.placeDetails(undefined as any, 'sess')).rejects.toThrow(BadRequestException);
      expect(mockTrackingService.placeDetails).not.toHaveBeenCalled();
    });
  });

  describe('getLatestByRide', () => {
    it('retorna a última localização da corrida, repassando o requester', async () => {
      mockTrackingService.getLatestByRide.mockResolvedValue({ lat: -23.5, lng: -46.6 });
      const result = await controller.getLatestByRide('r1', user);
      expect(mockTrackingService.getLatestByRide).toHaveBeenCalledWith('r1', user);
      expect(result).toEqual({ success: true, data: { lat: -23.5, lng: -46.6 } });
    });
  });

  describe('getHistory', () => {
    it('repassa o limit convertido para número e o requester', async () => {
      mockTrackingService.getHistoryByRide.mockResolvedValue([{ lat: -23.5, lng: -46.6 }]);
      const result = await controller.getHistory('r1', user, 50 as any);
      expect(mockTrackingService.getHistoryByRide).toHaveBeenCalledWith('r1', user, 50);
      expect(result).toEqual({ success: true, data: [{ lat: -23.5, lng: -46.6 }] });
    });
  });

  describe('getLatestByDriver', () => {
    it('retorna a última localização do motorista, repassando o requester', async () => {
      mockTrackingService.getLatestByDriver.mockResolvedValue({ lat: -23.5, lng: -46.6 });
      const result = await controller.getLatestByDriver('m1', user);
      expect(mockTrackingService.getLatestByDriver).toHaveBeenCalledWith('m1', user);
      expect(result).toEqual({ success: true, data: { lat: -23.5, lng: -46.6 } });
    });
  });

  describe('getDriversOnline', () => {
    it('retorna os motoristas online do tenant', async () => {
      mockTrackingService.getDriversOnline.mockResolvedValue([{ id: 'm1' }]);
      const result = await controller.getDriversOnline(user, 't1');
      expect(mockTrackingService.getDriversOnline).toHaveBeenCalledWith(user, 't1');
      expect(result).toEqual({ success: true, data: [{ id: 'm1' }] });
    });
  });

  describe('getDriverPositions', () => {
    it('retorna as últimas posições conhecidas', async () => {
      mockTrackingService.getDriverPositions.mockResolvedValue([{ id: 'm1', lat: -23.5 }]);
      const result = await controller.getDriverPositions(user, 't1');
      expect(mockTrackingService.getDriverPositions).toHaveBeenCalledWith(user, 't1');
      expect(result).toEqual({ success: true, data: [{ id: 'm1', lat: -23.5 }] });
    });
  });

  describe('calculateRoute', () => {
    it('converte todas as coordenadas de string para número', async () => {
      mockTrackingService.calculateRoute.mockResolvedValue({ distanceKm: 5.2 });

      const result = await controller.calculateRoute('-23.5', '-46.6', '-23.6', '-46.7');

      expect(mockTrackingService.calculateRoute).toHaveBeenCalledWith(-23.5, -46.6, -23.6, -46.7);
      expect(result).toEqual({ success: true, data: { distanceKm: 5.2 } });
    });
  });
});
