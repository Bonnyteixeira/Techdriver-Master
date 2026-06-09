import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { CuponsService } from './cupons.service';
import { Cupom, CupomStatus, TipoDesconto } from './entities/cupom.entity';

// RN-QA-006: isolamento multi-tenant obrigatório

const mockQB: any = {
  andWhere: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getCount: jest.fn().mockResolvedValue(1),
  getMany: jest.fn().mockResolvedValue([]),
};

const mockRepo = {
  findOne: jest.fn(),
  find: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  increment: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(mockQB),
};

const makeCupom = (tenantId: string | null, overrides: Partial<Cupom> = {}): Partial<Cupom> => ({
  id: `cupom-${tenantId ?? 'global'}`,
  tenantId,
  codigo: 'DESC10',
  tipoDesconto: TipoDesconto.PERCENTUAL,
  valorDesconto: 10,
  valorMinimoCorrida: 0,
  limiteUsoTotal: 100,
  totalUsado: 0,
  validoDe: null,
  validoAte: new Date(Date.now() + 86_400_000),
  status: CupomStatus.ATIVO,
  ...overrides,
});

describe('CuponsService', () => {
  let service: CuponsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CuponsService,
        { provide: getRepositoryToken(Cupom), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<CuponsService>(CuponsService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(mockQB);
    mockQB.andWhere.mockReturnThis();
    mockQB.skip.mockReturnThis();
    mockQB.take.mockReturnThis();
    mockQB.orderBy.mockReturnThis();
    mockQB.getCount.mockResolvedValue(1);
    mockQB.getMany.mockResolvedValue([makeCupom('tenant-A')]);
    mockRepo.update.mockResolvedValue({ affected: 1 });
    mockRepo.delete.mockResolvedValue({ affected: 1 });
  });

  describe('create', () => {
    it('cria cupom com codigo em maiúsculas', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const dto: any = { codigo: 'desc10', tipoDesconto: TipoDesconto.PERCENTUAL, valorDesconto: 10, tenantId: 'tenant-A' };
      const saved = makeCupom('tenant-A', { codigo: 'DESC10' });
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto);
      expect(result.codigo).toBe('DESC10');
    });

    it('lança ConflictException quando código já existe', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A'));
      await expect(
        service.create({ codigo: 'DESC10', tipoDesconto: TipoDesconto.PERCENTUAL, valorDesconto: 10 } as any),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll — isolamento multi-tenant (RN-QA-006)', () => {
    it('filtra por tenantId na query quando fornecido', async () => {
      mockQB.getMany.mockResolvedValue([makeCupom('tenant-A')]);
      await service.findAll({ tenantId: 'tenant-A' });
      expect(mockQB.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        { tenantId: 'tenant-A' },
      );
    });

    it('retorna todos quando tenantId não é fornecido', async () => {
      mockQB.getMany.mockResolvedValue([makeCupom(null)]);
      await service.findAll();
      expect(mockQB.andWhere).not.toHaveBeenCalled();
    });
  });

  describe('validar', () => {
    it('retorna válido:true e desconto percentual correto para R$100', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A', { valorDesconto: 15 }));
      const result = await service.validar({ codigo: 'DESC10', passageiroId: 'pass-1', valorCorrida: 100 });
      expect(result.valido).toBe(true);
      expect(result.desconto).toBeCloseTo(15);
    });

    it('retorna válido:false quando cupom não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const result = await service.validar({ codigo: 'INEXISTENTE', passageiroId: 'pass-1' });
      expect(result.valido).toBe(false);
    });

    it('retorna válido:false quando cupom está inativo', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A', { status: CupomStatus.INATIVO }));
      const result = await service.validar({ codigo: 'DESC10', passageiroId: 'pass-1' });
      expect(result.valido).toBe(false);
    });

    it('retorna válido:false quando limite de uso foi atingido', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A', { limiteUsoTotal: 10, totalUsado: 10 }));
      const result = await service.validar({ codigo: 'DESC10', passageiroId: 'pass-1' });
      expect(result.valido).toBe(false);
    });

    it('retorna válido:false quando cupom expirou', async () => {
      mockRepo.update.mockResolvedValue({ affected: 1 });
      mockRepo.findOne.mockResolvedValue(
        makeCupom('tenant-A', { validoAte: new Date(Date.now() - 1000) }),
      );
      const result = await service.validar({ codigo: 'DESC10', passageiroId: 'pass-1' });
      expect(result.valido).toBe(false);
    });

    it('desconto tipo VALOR_FIXO retorna valor fixo independente da corrida', async () => {
      mockRepo.findOne.mockResolvedValue(
        makeCupom('tenant-A', { tipoDesconto: TipoDesconto.VALOR_FIXO, valorDesconto: 5 }),
      );
      const result = await service.validar({ codigo: 'DESC10', passageiroId: 'pass-1', valorCorrida: 200 });
      expect(result.desconto).toBeCloseTo(5);
    });
  });

  describe('ativar / desativar', () => {
    it('ativa cupom inativo', async () => {
      const cupom = makeCupom('tenant-A', { status: CupomStatus.INATIVO });
      mockRepo.findOne
        .mockResolvedValueOnce(cupom)
        .mockResolvedValueOnce({ ...cupom, status: CupomStatus.ATIVO });
      const result = await service.ativar(cupom.id!);
      expect(result.status).toBe(CupomStatus.ATIVO);
    });

    it('desativa cupom ativo', async () => {
      const cupom = makeCupom('tenant-A');
      mockRepo.findOne
        .mockResolvedValueOnce(cupom)
        .mockResolvedValueOnce({ ...cupom, status: CupomStatus.INATIVO });
      const result = await service.desativar(cupom.id!);
      expect(result.status).toBe(CupomStatus.INATIVO);
    });
  });

  describe('remover', () => {
    it('lança NotFoundException para cupom inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.remover('ghost')).rejects.toThrow(NotFoundException);
    });

    it('remove cupom existente', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A'));
      await service.remover('cupom-tenant-A');
      expect(mockRepo.delete).toHaveBeenCalledWith('cupom-tenant-A');
    });
  });
});
