import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { RatingsService } from './ratings.service';
import { Rating, RatingTarget } from './entities/rating.entity';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Role } from '../roles/roles.enum';

const requester = { sub: 'passenger-user-1', tenantId: 'tenant-1' };

const mockCorrida: Partial<Corrida> = {
  id: 'ride-uuid-1',
  tenantId: 'tenant-1',
  passageiroId: 'passenger-uuid-1',
  motoristaId: 'driver-uuid-1',
  status: CorridaStatus.FINALIZADA,
  finalizadoAt: new Date(Date.now() - 60 * 60 * 1000),
};

const mockPassageiro: Partial<Passageiro> = { id: 'passenger-uuid-1', userId: 'passenger-user-1' };
const mockMotorista: Partial<Motorista> = { id: 'driver-uuid-1', userId: 'driver-user-1' } as any;

const mockRating: Partial<Rating> = {
  id: 'rating-uuid-1',
  rideId: 'ride-uuid-1',
  tenantId: 'tenant-1',
  fromUserId: 'passenger-user-1',
  toUserId: 'driver-user-1',
  target: RatingTarget.DRIVER,
  score: 5,
  comment: 'Ótimo motorista!',
};

// QueryBuilder chain mock
const qbMock: any = {
  where: jest.fn(),
  andWhere: jest.fn(),
  select: jest.fn(),
  skip: jest.fn(),
  take: jest.fn(),
  orderBy: jest.fn(),
  getCount: jest.fn(),
  getMany: jest.fn(),
  getRawOne: jest.fn(),
};
Object.values(qbMock).forEach((fn: any) => {
  if (typeof fn === 'function') fn.mockReturnValue(qbMock);
});

const mockRepo = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(qbMock),
};
const mockCorridasRepo = { findOne: jest.fn(), update: jest.fn(), query: jest.fn() };
const mockMotoristasRepo = { findOne: jest.fn(), manager: { query: jest.fn() } };
const mockPassageirosRepo = { findOne: jest.fn(), manager: { query: jest.fn() } };

describe('RatingsService', () => {
  let service: RatingsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RatingsService,
        { provide: getRepositoryToken(Rating), useValue: mockRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageirosRepo },
      ],
    }).compile();

    service = module.get<RatingsService>(RatingsService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(qbMock);
    Object.values(qbMock).forEach((fn: any) => {
      if (typeof fn === 'function') fn.mockReturnValue(qbMock);
    });
  });

  // ────────────────────────────────────────────
  // create
  // ────────────────────────────────────────────
  describe('create', () => {
    const dto = { rideId: 'ride-uuid-1', target: RatingTarget.DRIVER, score: 5, comment: 'Ótimo motorista!' } as any;

    it('throws BadRequestException when score is 0 (below minimum)', async () => {
      await expect(service.create({ ...dto, score: 0 }, requester)).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when score is 6 (above maximum)', async () => {
      await expect(service.create({ ...dto, score: 6 }, requester)).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when the ride does not exist', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(null);
      await expect(service.create(dto, requester)).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when the ride does not belong to the requesting passenger', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
      mockPassageirosRepo.findOne.mockResolvedValue({ id: 'someone-else', userId: 'passenger-user-1' });
      await expect(service.create(dto, requester)).rejects.toThrow(ForbiddenException);
    });

    it('ignores a spoofed toUserId/tenantId — resolves them from the ride itself', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
      mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
      mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v) => v);
      mockRepo.save.mockImplementation((v) => Promise.resolve(v));

      const spoofed = { ...dto, toUserId: 'attacker-controlled', tenantId: 'other-tenant' };
      const result = await service.create(spoofed, requester);

      expect(result.fromUserId).toBe('passenger-user-1');
      expect(result.toUserId).toBe('driver-user-1');
      expect(result.tenantId).toBe('tenant-1');
    });

    it('throws ConflictException when rating already exists for this ride+user+target', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
      mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
      mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
      mockRepo.findOne.mockResolvedValue(mockRating);
      await expect(service.create(dto, requester)).rejects.toThrow(ConflictException);
    });

    it('creates and returns rating when score is 1 (lower boundary)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
      mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
      mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
      mockRepo.findOne.mockResolvedValue(null);
      const ratingScore1 = { ...mockRating, score: 1 };
      mockRepo.create.mockReturnValue(ratingScore1);
      mockRepo.save.mockResolvedValue(ratingScore1);
      const result = await service.create({ ...dto, score: 1 }, requester);
      expect(result.score).toBe(1);
      expect(mockRepo.save).toHaveBeenCalledTimes(1);
    });

    it('resolves the driver→passenger direction symmetrically', async () => {
      const driverRequester = { sub: 'driver-user-1', tenantId: 'tenant-1' };
      mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
      mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
      mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v) => v);
      mockRepo.save.mockImplementation((v) => Promise.resolve(v));

      const result = await service.create({ ...dto, target: RatingTarget.PASSENGER }, driverRequester);
      expect(result.fromUserId).toBe('driver-user-1');
      expect(result.toUserId).toBe('passenger-user-1');
    });

    it('recalculates motoristas.rating after a DRIVER-target rating is created', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
      mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
      mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v) => v);
      mockRepo.save.mockImplementation((v) => Promise.resolve(v));

      await service.create(dto, requester);

      expect(mockMotoristasRepo.manager.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE motoristas SET rating'),
        ['driver-user-1'],
      );
      expect(mockPassageirosRepo.manager.query).not.toHaveBeenCalled();
    });

    it('recalculates passageiros.rating after a PASSENGER-target rating is created', async () => {
      const driverRequester = { sub: 'driver-user-1', tenantId: 'tenant-1' };
      mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
      mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
      mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v) => v);
      mockRepo.save.mockImplementation((v) => Promise.resolve(v));

      await service.create({ ...dto, target: RatingTarget.PASSENGER }, driverRequester);

      expect(mockPassageirosRepo.manager.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE passageiros SET rating'),
        ['passenger-uuid-1'],
      );
      expect(mockMotoristasRepo.manager.query).not.toHaveBeenCalled();
    });

    describe('F7-03 — tags da avaliação', () => {
      beforeEach(() => {
        mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
        mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
        mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
        mockRepo.findOne.mockResolvedValue(null);
        mockRepo.create.mockImplementation((v) => v);
        mockRepo.save.mockImplementation((v) => Promise.resolve(v));
      });

      it('grava as tags do catálogo do alvo, sem repetição', async () => {
        const r = await service.create({ ...dto, tags: ['CARRO_LIMPO', 'pontual', 'CARRO_LIMPO'] }, requester);
        expect(r.tags).toEqual(['CARRO_LIMPO', 'PONTUAL']);
      });

      it('recusa tag fora do catálogo (ou de outro alvo)', async () => {
        await expect(service.create({ ...dto, tags: ['SUJOU_VEICULO'] }, requester)).rejects.toThrow('Tag de avaliação inválida: SUJOU_VEICULO');
        expect(mockRepo.save).not.toHaveBeenCalled();
      });

      it('recusa mais tags que o limite (a rota PATCH /corridas/:id/avaliar não passa pelo DTO de /ratings)', async () => {
        await expect(service.create({ ...dto, tags: ['DIRECAO_SEGURA', 'CARRO_LIMPO', 'PONTUAL', 'EDUCADO', 'BOA_ROTA', 'ATRASOU'] }, requester)).rejects.toThrow(BadRequestException);
      });

      it('sem tags grava lista vazia', async () => {
        const r = await service.create(dto, requester);
        expect(r.tags).toEqual([]);
      });
    });

    describe('F7-05 — fonte única da nota do passageiro', () => {
      const driverRequester = { sub: 'driver-user-1', tenantId: 'tenant-1' };
      beforeEach(() => {
        mockCorridasRepo.findOne.mockResolvedValue(mockCorrida);
        mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
        mockRepo.findOne.mockResolvedValue(null);
        mockRepo.create.mockImplementation((v) => v);
        mockRepo.save.mockImplementation((v) => Promise.resolve(v));
      });

      it('média do passageiro sai só da tabela ratings, pela corrida (não de corridas.rating_passageiro)', async () => {
        mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
        await service.create({ ...dto, target: RatingTarget.PASSENGER, score: 3 }, driverRequester);
        const [sql] = mockPassageirosRepo.manager.query.mock.calls[0];
        expect(sql).toContain('FROM ratings r');
        expect(sql).toContain('c.passageiro_id = $1');
        expect(sql).not.toContain('AVG(rating_passageiro)');
      });

      it('espelha nota e comentário em corridas.rating_passageiro', async () => {
        mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
        await service.create({ ...dto, target: RatingTarget.PASSENGER, score: 3, comment: 'atrasou' }, driverRequester);
        expect(mockCorridasRepo.update).toHaveBeenCalledWith('ride-uuid-1', { ratingPassageiro: 3, comentarioPassageiro: 'atrasou' });
      });

      it('passageiro avulso (sem conta) também é avaliável: to_user_id NULL', async () => {
        mockPassageirosRepo.findOne.mockResolvedValue({ id: 'passenger-uuid-1', userId: null });
        const r = await service.create({ ...dto, target: RatingTarget.PASSENGER, score: 4 }, driverRequester);
        expect(r.toUserId).toBeNull();
        expect(mockPassageirosRepo.manager.query).toHaveBeenCalledWith(expect.any(String), ['passenger-uuid-1']);
      });
    });

    describe('P1-07 — só FINALIZADA, prazo de 7 dias, unicidade, rating_motorista', () => {
      const prepara = (corrida: Partial<Corrida>) => {
        mockCorridasRepo.findOne.mockResolvedValue(corrida);
        mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
        mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
        mockRepo.findOne.mockResolvedValue(null);
        mockRepo.create.mockImplementation((v) => v);
        mockRepo.save.mockImplementation((v) => Promise.resolve(v));
      };

      it.each([CorridaStatus.EM_ANDAMENTO, CorridaStatus.CANCELADA, CorridaStatus.MOTORISTA_CHEGOU])(
        'recusa avaliar corrida em %s', async (status) => {
          prepara({ ...mockCorrida, status, finalizadoAt: undefined });
          await expect(service.create(dto, requester)).rejects.toThrow('Só é possível avaliar após a corrida ser finalizada');
          expect(mockRepo.save).not.toHaveBeenCalled();
        },
      );

      it('recusa depois de 7 dias da finalização', async () => {
        prepara({ ...mockCorrida, finalizadoAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) });
        await expect(service.create(dto, requester)).rejects.toThrow(/prazo de 7 dias/);
        expect(mockRepo.save).not.toHaveBeenCalled();
      });

      it('aceita no 6º dia', async () => {
        prepara({ ...mockCorrida, finalizadoAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000) });
        await expect(service.create(dto, requester)).resolves.toBeDefined();
      });

      it('corrida concorrente: violação do índice único (23505) vira 409, não 500', async () => {
        prepara(mockCorrida);
        mockRepo.save.mockRejectedValue(Object.assign(new Error('duplicate key'), { code: '23505' }));
        await expect(service.create(dto, requester)).rejects.toThrow(ConflictException);
      });

      it('grava corridas.rating_motorista quando o passageiro avalia o motorista', async () => {
        prepara(mockCorrida);
        await service.create({ ...dto, score: 4 }, requester);
        expect(mockCorridasRepo.update).toHaveBeenCalledWith('ride-uuid-1', { ratingMotorista: 4 });
      });
    });
  });

  // ────────────────────────────────────────────
  // findAll
  // ────────────────────────────────────────────
  describe('RN-076 / D7 — avaliações pendentes', () => {
    const fim = new Date('2026-11-01T12:00:00Z');
    const linha = { id: 'ride-uuid-1', finalizado_at: fim.toISOString(), origem_endereco: 'Rua A', destino_endereco: 'Rua B', valor_total: '25.50', nome: 'Carlos Mendes' };

    it('passageiro: corridas dele sem avaliação ao motorista, dentro do prazo', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue(mockPassageiro);
      mockCorridasRepo.query.mockResolvedValue([linha]);
      const r = await service.pendentes({ sub: 'passenger-user-1', role: Role.PASSENGER, tenantId: 'tenant-1' });
      expect(mockPassageirosRepo.findOne).toHaveBeenCalledWith({ where: { userId: 'passenger-user-1' } });
      const [sql, params] = mockCorridasRepo.query.mock.calls[0];
      expect(sql).toContain('c.passageiro_id = $1');
      expect(sql).toContain("r.target = 'DRIVER'");
      expect(sql).toContain("c.status = 'FINALIZADA'");
      expect(params).toEqual(['passenger-uuid-1', 'passenger-user-1', '7']);
      expect(r).toEqual([{
        rideId: 'ride-uuid-1', alvo: RatingTarget.DRIVER, nome: 'Carlos', origemEndereco: 'Rua A', destinoEndereco: 'Rua B',
        valorTotal: 25.5, finalizadoAt: fim, prazoAte: new Date('2026-11-08T12:00:00Z'),
      }]);
    });

    it('motorista: lado oposto (avalia o passageiro depois — TELA-37)', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(mockMotorista);
      mockCorridasRepo.query.mockResolvedValue([]);
      await service.pendentes({ sub: 'driver-user-1', role: Role.DRIVER, tenantId: 'tenant-1' });
      const [sql, params] = mockCorridasRepo.query.mock.calls[0];
      expect(sql).toContain('c.motorista_id = $1');
      expect(sql).toContain("r.target = 'PASSENGER'");
      expect(params[0]).toBe('driver-uuid-1');
    });

    it('sem perfil do papel ativo devolve vazio; papel administrativo é recusado', async () => {
      mockPassageirosRepo.findOne.mockResolvedValue(null);
      await expect(service.pendentes({ sub: 'x', role: Role.PASSENGER })).resolves.toEqual([]);
      expect(mockCorridasRepo.query).not.toHaveBeenCalled();
      await expect(service.pendentes({ sub: 'x', role: Role.TENANT_ADMIN })).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findAll', () => {
    it('returns paginated result with correct meta', async () => {
      qbMock.getCount.mockResolvedValue(2);
      qbMock.getMany.mockResolvedValue([mockRating, { ...mockRating, id: 'rating-uuid-2', score: 3 }]);
      const result = await service.findAll();
      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
    });

    it('filters by target=PASSENGER when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll(undefined, RatingTarget.PASSENGER);
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.target = :target', { target: RatingTarget.PASSENGER });
    });

    it('filters by toUserId when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll(undefined, undefined, 'driver-uuid-1');
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.to_user_id = :toUserId', { toUserId: 'driver-uuid-1' });
    });

    it('filters by rideId when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll(undefined, undefined, undefined, 'ride-uuid-1');
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.ride_id = :rideId', { rideId: 'ride-uuid-1' });
    });

    it('filters by tenantId when provided', async () => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
      await service.findAll('tenant-1');
      expect(qbMock.where).toHaveBeenCalledWith('r.tenant_id = :tenantId', { tenantId: 'tenant-1' });
    });
  });

  // M-13: escopo obrigatório por papel.
  describe('findAllScoped', () => {
    beforeEach(() => {
      qbMock.getCount.mockResolvedValue(0);
      qbMock.getMany.mockResolvedValue([]);
    });

    it('MASTER escolhe o tenant livremente', async () => {
      await service.findAllScoped({ sub: 'u1', role: Role.MASTER_ADMIN, tenantId: null }, { tenantId: 'tenant-X' });
      expect(qbMock.where).toHaveBeenCalledWith('r.tenant_id = :tenantId', { tenantId: 'tenant-X' });
    });

    it('TENANT_ADMIN é travado no próprio tenant, ignorando o param', async () => {
      await service.findAllScoped({ sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-1' }, { tenantId: 'tenant-OUTRO' });
      expect(qbMock.where).toHaveBeenCalledWith('r.tenant_id = :tenantId', { tenantId: 'tenant-1' });
    });

    it('DRIVER/PASSENGER só veem as avaliações que eles mesmos emitiram (from_user_id)', async () => {
      await service.findAllScoped({ sub: 'user-99', role: Role.PASSENGER, tenantId: null }, { rideId: 'ride-1' });
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.from_user_id = :fromUserId', { fromUserId: 'user-99' });
      // nunca filtra por um tenant arbitrário nesse caminho
      expect(qbMock.where).not.toHaveBeenCalledWith('r.tenant_id = :tenantId', expect.anything());
    });
  });

  // ────────────────────────────────────────────
  // getAverageForUser
  // ────────────────────────────────────────────
  describe('getAverageForUser', () => {
    it('returns parsed average when user has ratings', async () => {
      qbMock.getRawOne.mockResolvedValue({ avg: '4.75' });
      const avg = await service.getAverageForUser('driver-uuid-1', RatingTarget.DRIVER);
      expect(avg).toBe(4.75);
    });

    it('returns 0 when user has no ratings (avg is null)', async () => {
      qbMock.getRawOne.mockResolvedValue({ avg: null });
      const avg = await service.getAverageForUser('new-driver', RatingTarget.DRIVER);
      expect(avg).toBe(0);
    });

    it('returns 0 when getRawOne returns null entirely', async () => {
      qbMock.getRawOne.mockResolvedValue(null);
      const avg = await service.getAverageForUser('new-driver', RatingTarget.DRIVER);
      expect(avg).toBe(0);
    });

    it('filters by target type in query', async () => {
      qbMock.getRawOne.mockResolvedValue({ avg: '3.0' });
      await service.getAverageForUser('passenger-uuid-1', RatingTarget.PASSENGER);
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.target = :target', { target: RatingTarget.PASSENGER });
    });

    // Achado de auditoria (Mobility Core): sem escopo de tenant, um
    // TENANT_ADMIN/MANAGER/FRANCHISEE de uma franquia lia a média de
    // avaliação de QUALQUER userId, inclusive de outro tenant.
    it('escopa por tenant quando o requester é papel de franquia (não Matriz)', async () => {
      qbMock.getRawOne.mockResolvedValue({ avg: '4.0' });
      const franquiaAdmin = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-1' };
      await service.getAverageForUser('driver-uuid-1', RatingTarget.DRIVER, franquiaAdmin);
      expect(qbMock.andWhere).toHaveBeenCalledWith('r.tenant_id = :tenantId', { tenantId: 'tenant-1' });
    });

    it('MASTER_ADMIN/SUPER_ADMIN seguem sem escopo de tenant (bypass global já documentado)', async () => {
      qbMock.getRawOne.mockResolvedValue({ avg: '4.0' });
      const matriz = { sub: 'u1', role: Role.MASTER_ADMIN, tenantId: null };
      await service.getAverageForUser('driver-uuid-1', RatingTarget.DRIVER, matriz as any);
      expect(qbMock.andWhere).not.toHaveBeenCalledWith('r.tenant_id = :tenantId', expect.anything());
    });

    it('papel de franquia sem tenantId vinculado é fail-closed (0, nunca consulta sem escopo)', async () => {
      const semTenant = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: undefined };
      const avg = await service.getAverageForUser('driver-uuid-1', RatingTarget.DRIVER, semTenant as any);
      expect(avg).toBe(0);
      expect(qbMock.getRawOne).not.toHaveBeenCalled();
    });
  });

});
