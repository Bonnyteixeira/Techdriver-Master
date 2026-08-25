import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PassengerFavoritesService } from './passenger-favorites.service';
import { PassengerFavoritePlace, FavoritePlaceType, FavoritePlaceCategoria } from '../security/entities/passenger-favorite-place.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';

const mockRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((v: any) => v),
  save: jest.fn((v: any) => Promise.resolve({ id: 'fav-1', ...v })),
  update: jest.fn(),
  delete: jest.fn(),
  increment: jest.fn(),
};
const mockPassageirosRepo = { findOne: jest.fn() };

const passageiro = { id: 'passageiro-1', userId: 'user-1', tenantId: 'tenant-A' } as Passageiro;

describe('PassengerFavoritesService', () => {
  let service: PassengerFavoritesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PassengerFavoritesService,
        { provide: getRepositoryToken(PassengerFavoritePlace), useValue: mockRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageirosRepo },
      ],
    }).compile();

    service = module.get(PassengerFavoritesService);
    jest.clearAllMocks();
    mockPassageirosRepo.findOne.mockResolvedValue(passageiro);
  });

  it('lança ForbiddenException quando o usuário logado não corresponde a um passageiro', async () => {
    mockPassageirosRepo.findOne.mockResolvedValue(null);
    await expect(service.list('user-x')).rejects.toThrow(ForbiddenException);
  });

  describe('create', () => {
    it('exige label pra tipo=OUTRO', async () => {
      await expect(service.create('user-1', { tipo: FavoritePlaceType.OUTRO, address: 'Rua X', lat: 1, lng: 1 } as any))
        .rejects.toThrow(BadRequestException);
    });

    it('persiste categoria/observacoes só pra tipo=OUTRO', async () => {
      const dto = {
        tipo: FavoritePlaceType.OUTRO, label: 'Academia', address: 'Rua X', lat: 1, lng: 1,
        categoria: FavoritePlaceCategoria.LAZER, observacoes: 'Perto do metrô',
      } as any;
      await service.create('user-1', dto);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({
        categoria: FavoritePlaceCategoria.LAZER,
        observacoes: 'Perto do metrô',
      }));
    });

    it('ignora categoria enviada pra CASA/TRABALHO (já são a própria categoria)', async () => {
      const dto = { tipo: FavoritePlaceType.CASA, address: 'Rua X', lat: 1, lng: 1, categoria: FavoritePlaceCategoria.LAZER } as any;
      await service.create('user-1', dto);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ categoria: null }));
    });

    it('CASA/TRABALHO substituem o anterior (upsert) — nunca acumulam duplicata', async () => {
      await service.create('user-1', { tipo: FavoritePlaceType.CASA, address: 'Rua X', lat: 1, lng: 1 } as any);
      expect(mockRepo.delete).toHaveBeenCalledWith({ passengerId: 'passageiro-1', tipo: FavoritePlaceType.CASA });
    });
  });

  describe('registrarUso — "Utilizado N vezes" / "Última utilização"', () => {
    it('rejeita favorito que não pertence ao passageiro autenticado', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'fav-1', passengerId: 'outro-passageiro' });
      await expect(service.registrarUso('user-1', 'fav-1')).rejects.toThrow(NotFoundException);
      expect(mockRepo.increment).not.toHaveBeenCalled();
    });

    it('incrementa usageCount e grava lastUsedAt', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'fav-1', passengerId: 'passageiro-1' });
      await service.registrarUso('user-1', 'fav-1');
      expect(mockRepo.increment).toHaveBeenCalledWith({ id: 'fav-1' }, 'usageCount', 1);
      expect(mockRepo.update).toHaveBeenCalledWith('fav-1', { lastUsedAt: expect.any(Date) });
    });
  });

  describe('remove', () => {
    it('rejeita exclusão de favorito de outro passageiro', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'fav-1', passengerId: 'outro-passageiro' });
      await expect(service.remove('user-1', 'fav-1')).rejects.toThrow(NotFoundException);
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });
  });
});
