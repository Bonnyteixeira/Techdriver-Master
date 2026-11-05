import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CuponsService, RequestingUser } from './cupons.service';
import { Cupom, CupomStatus, TipoDesconto } from './entities/cupom.entity';
import { CupomUso } from './entities/cupom-uso.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Role } from '../roles/roles.enum';

// RN-QA-006 + TD-A02/TD-B05: isolamento multi-tenant obrigatório e consumo
// atômico de cupom.

const master: RequestingUser = { sub: 'm1', role: Role.MASTER_ADMIN, tenantId: null };
const franqueadoA: RequestingUser = { sub: 'a1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franqueadoB: RequestingUser = { sub: 'b1', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const semTenant: RequestingUser = { sub: 'x', role: Role.FRANCHISEE, tenantId: null };

const mockQB: any = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  set: jest.fn().mockReturnThis(),
  execute: jest.fn().mockResolvedValue({ affected: 1 }),
  getCount: jest.fn().mockResolvedValue(1),
  getMany: jest.fn().mockResolvedValue([]),
  getOne: jest.fn().mockResolvedValue(null),
};

const mockRepo = {
  findOne: jest.fn(),
  find: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  increment: jest.fn().mockResolvedValue({ affected: 1 }),
  createQueryBuilder: jest.fn().mockReturnValue(mockQB),
  manager: { transaction: jest.fn() } as any,
};

const mockUsosRepo = {
  count: jest.fn().mockResolvedValue(0),
  findOne: jest.fn().mockResolvedValue(null),
  create: jest.fn((v: any) => v),
  save: jest.fn((v: any) => Promise.resolve({ id: 'uso-1', ...v })),
};

const mockPassageirosRepo = { findOne: jest.fn().mockResolvedValue({ id: 'pass-do-jwt' }) };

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
        { provide: getRepositoryToken(CupomUso), useValue: mockUsosRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageirosRepo },
      ],
    }).compile();

    service = module.get<CuponsService>(CuponsService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(mockQB);
    mockUsosRepo.count.mockResolvedValue(0);
    mockUsosRepo.findOne.mockResolvedValue(null);
    mockUsosRepo.create.mockImplementation((v: any) => v);
    mockUsosRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'uso-1', ...v }));
    // registrarUsoAtomico roda dentro de manager.transaction() — mesmo padrão
    // de WalletsService.spec (o "manager" fake devolve o repo real (Cupom)
    // ou o de usos (CupomUso) conforme a entidade pedida).
    mockRepo.manager.transaction.mockImplementation(async (cb: any) =>
      cb({ getRepository: (entity: any) => (entity === CupomUso ? mockUsosRepo : mockRepo) }),
    );
    Object.assign(mockQB, {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
      getCount: jest.fn().mockResolvedValue(1),
      getMany: jest.fn().mockResolvedValue([makeCupom('tenant-A')]),
      getOne: jest.fn().mockResolvedValue(null),
    });
    mockRepo.update.mockResolvedValue({ affected: 1 });
    mockRepo.delete.mockResolvedValue({ affected: 1 });
    mockRepo.increment.mockResolvedValue({ affected: 1 });
  });

  describe('create', () => {
    it('franquia: cupom nasce vinculado ao tenant do JWT, ignorando dto.tenantId', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x) => x);
      mockRepo.save.mockImplementation((x) => x);
      const dto: any = { codigo: 'desc10', tipoDesconto: TipoDesconto.PERCENTUAL, valorDesconto: 10, tenantId: 'tenant-B' };
      await expect(service.create(dto, franqueadoA)).rejects.toThrow(ForbiddenException);
    });

    it('franquia: sem dto.tenantId cria no próprio tenant', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x) => x);
      mockRepo.save.mockImplementation((x) => x);
      const dto: any = { codigo: 'desc10', tipoDesconto: TipoDesconto.PERCENTUAL, valorDesconto: 10 };
      const result: any = await service.create(dto, franqueadoA);
      expect(result.tenantId).toBe('tenant-A');
      expect(result.codigo).toBe('DESC10');
    });

    it('franquia: NÃO pode criar cupom de rede', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const dto: any = { codigo: 'REDE', tipoDesconto: TipoDesconto.PERCENTUAL, valorDesconto: 10, tenantId: null };
      // franquia com dto.tenantId null cai no ramo user.tenantId => cria no próprio tenant (não de rede)
      mockRepo.create.mockImplementation((x) => x);
      mockRepo.save.mockImplementation((x) => x);
      const result: any = await service.create(dto, franqueadoA);
      expect(result.tenantId).toBe('tenant-A');
    });

    it('Master: pode criar cupom de rede (tenantId null)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((x) => x);
      mockRepo.save.mockImplementation((x) => x);
      const dto: any = { codigo: 'REDE', tipoDesconto: TipoDesconto.PERCENTUAL, valorDesconto: 10 };
      const result: any = await service.create(dto, master);
      expect(result.tenantId).toBeNull();
    });

    it('lança ConflictException quando código já existe', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A'));
      await expect(
        service.create({ codigo: 'DESC10', tipoDesconto: TipoDesconto.PERCENTUAL, valorDesconto: 10 } as any, franqueadoA),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll — isolamento multi-tenant (RN-QA-006 / TD-A02)', () => {
    it('franquia é travada no próprio tenant mesmo passando ?tenantId de outra', async () => {
      await service.findAll({ user: franqueadoA, tenantId: 'tenant-B' });
      expect(mockQB.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        { tenantId: 'tenant-A' },
      );
    });

    it('franquia sem tenant no token é negada (fail-closed)', async () => {
      await expect(service.findAll({ user: semTenant })).rejects.toThrow(ForbiddenException);
    });

    it('Master sem ?tenantId vê a rede inteira', async () => {
      await service.findAll({ user: master });
      expect(mockQB.andWhere).not.toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        expect.anything(),
      );
    });
  });

  describe('findOne / update / ativar / desativar / remover — IDOR cross-tenant', () => {
    it('findOne nega cupom de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-B'));
      await expect(service.findOne('cupom-tenant-B', franqueadoA)).rejects.toThrow(ForbiddenException);
    });

    it('update nega cupom de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-B'));
      await expect(service.update('cupom-tenant-B', { descricao: 'x' } as any, franqueadoA)).rejects.toThrow(ForbiddenException);
    });

    it('desativar nega cupom de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-B'));
      await expect(service.desativar('cupom-tenant-B', franqueadoA)).rejects.toThrow(ForbiddenException);
    });

    it('remover nega cupom de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-B'));
      await expect(service.remover('cupom-tenant-B', franqueadoB.role === Role.TENANT_ADMIN ? franqueadoA : master)).rejects.toThrow(ForbiddenException);
    });

    it('remover NotFound para cupom inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.remover('ghost', master)).rejects.toThrow(NotFoundException);
    });

    it('franquia opera no próprio cupom', async () => {
      const cupom = makeCupom('tenant-A', { status: CupomStatus.INATIVO });
      mockRepo.findOne
        .mockResolvedValueOnce(cupom)
        .mockResolvedValueOnce({ ...cupom, status: CupomStatus.ATIVO });
      const result = await service.ativar(cupom.id!, franqueadoA);
      expect(result.status).toBe(CupomStatus.ATIVO);
    });
  });

  describe('validar', () => {
    it('só encontra cupom da própria operação (ou de rede)', async () => {
      mockQB.getOne.mockResolvedValue(makeCupom('tenant-A', { valorDesconto: 15 }));
      const result = await service.validar({ codigo: 'DESC10', passageiroId: 'p1', valorCorrida: 100 }, { ...franqueadoA, role: Role.PASSENGER });
      expect(mockQB.andWhere).toHaveBeenCalledWith(expect.stringContaining('tenant_id'), { tenantId: 'tenant-A' });
      expect(result.valido).toBe(true);
      expect(result.desconto).toBeCloseTo(15);
    });

    it('usuário sem tenant não valida nada', async () => {
      const result = await service.validar({ codigo: 'X', passageiroId: 'p1' }, { role: Role.PASSENGER, tenantId: null });
      expect(result.valido).toBe(false);
      expect(mockQB.getOne).not.toHaveBeenCalled();
    });

    it('cupom não encontrado no escopo => inválido', async () => {
      mockQB.getOne.mockResolvedValue(null);
      const result = await service.validar({ codigo: 'X', passageiroId: 'p1' }, { role: Role.PASSENGER, tenantId: 'tenant-A' });
      expect(result.valido).toBe(false);
    });

    it('desconto nunca ultrapassa o valor da corrida', async () => {
      mockQB.getOne.mockResolvedValue(makeCupom('tenant-A', { tipoDesconto: TipoDesconto.VALOR_FIXO, valorDesconto: 500 }));
      const result = await service.validar({ codigo: 'DESC10', passageiroId: 'p1', valorCorrida: 30 }, { role: Role.PASSENGER, tenantId: 'tenant-A' });
      expect(result.desconto).toBe(30);
    });

    // F3-15 — a prévia dizia "válido" para cupom de outra categoria e para
    // quem já tinha esgotado o limite por usuário; a corrida recusava depois.
    it('F3-15 — cupom de outra categoria é recusado já na prévia', async () => {
      mockQB.getOne.mockResolvedValue(makeCupom('tenant-A', { categoriaId: 'cat-premium' } as any));
      const result = await service.validar(
        { codigo: 'DESC10', passageiroId: 'p1', valorCorrida: 50, categoriaId: 'cat-economico' },
        { sub: 'u1', role: Role.PASSENGER, tenantId: 'tenant-A' },
      );
      expect(result).toMatchObject({ valido: false, mensagem: 'Cupom não é válido para a categoria desta corrida' });
    });

    it('F3-15 — limite por usuário conferido pelo passageiro do JWT (não pelo passageiroId do corpo)', async () => {
      mockQB.getOne.mockResolvedValue(makeCupom('tenant-A', { limiteUsoPorUsuario: 1 } as any));
      mockUsosRepo.count.mockResolvedValueOnce(1);
      const result = await service.validar(
        { codigo: 'DESC10', passageiroId: 'outra-pessoa', valorCorrida: 50 },
        { sub: 'u1', role: Role.PASSENGER, tenantId: 'tenant-A' },
      );
      expect(mockPassageirosRepo.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1', tenantId: 'tenant-A' } }));
      expect(mockUsosRepo.count).toHaveBeenCalledWith({ where: { cupomId: expect.any(String), passageiroId: 'pass-do-jwt' } });
      expect(result).toMatchObject({ valido: false, mensagem: 'Você já utilizou este cupom o número máximo de vezes permitido' });
    });
  });

  describe('consumirUso — atômico (TD-B05)', () => {
    it('retorna true quando o UPDATE condicional afeta 1 linha', async () => {
      mockQB.execute.mockResolvedValue({ affected: 1 });
      await expect(service.consumirUso('c1')).resolves.toBe(true);
      expect(mockQB.andWhere).toHaveBeenCalledWith('(limite_uso_total IS NULL OR total_usado < limite_uso_total)');
    });

    it('retorna false quando o limite já foi atingido (affected 0)', async () => {
      mockQB.execute.mockResolvedValue({ affected: 0 });
      await expect(service.consumirUso('c1')).resolves.toBe(false);
    });
  });

  describe('validarParaCorrida — ciclo funcional em Corridas', () => {
    it('cupom de categoria diferente da corrida é recusado', async () => {
      mockQB.getOne.mockResolvedValue(makeCupom('tenant-A', { categoriaId: 'cat-X' }));
      const result = await service.validarParaCorrida({
        codigo: 'DESC10', tenantId: 'tenant-A', categoriaId: 'cat-Y', passageiroId: 'pass-1', valorCorrida: 100,
      });
      expect(result.valido).toBe(false);
      expect(result.mensagem).toMatch(/categoria/i);
    });

    it('cupom sem categoria vale pra qualquer categoria da corrida', async () => {
      mockQB.getOne.mockResolvedValue(makeCupom('tenant-A', { categoriaId: null, valorDesconto: 10 }));
      const result = await service.validarParaCorrida({
        codigo: 'DESC10', tenantId: 'tenant-A', categoriaId: 'cat-Y', passageiroId: 'pass-1', valorCorrida: 100,
      });
      expect(result.valido).toBe(true);
      expect(result.desconto).toBeCloseTo(10);
    });

    it('limiteUsoPorUsuario esgotado pelo passageiro recusa o cupom', async () => {
      mockQB.getOne.mockResolvedValue(makeCupom('tenant-A', { limiteUsoPorUsuario: 1 }));
      mockUsosRepo.count.mockResolvedValue(1);
      const result = await service.validarParaCorrida({
        codigo: 'DESC10', tenantId: 'tenant-A', passageiroId: 'pass-1', valorCorrida: 100,
      });
      expect(result.valido).toBe(false);
      expect(result.mensagem).toMatch(/máximo de vezes/i);
      expect(mockUsosRepo.count).toHaveBeenCalledWith({ where: { cupomId: expect.any(String), passageiroId: 'pass-1' } });
    });

    it('passageiroId ausente pula o check por-usuário (pré-visualização)', async () => {
      mockQB.getOne.mockResolvedValue(makeCupom('tenant-A', { limiteUsoPorUsuario: 1 }));
      const result = await service.validarParaCorrida({ codigo: 'DESC10', tenantId: 'tenant-A', valorCorrida: 100 });
      expect(result.valido).toBe(true);
      expect(mockUsosRepo.count).not.toHaveBeenCalled();
    });

    it('cupom de outro tenant (e não de rede) nunca é encontrado', async () => {
      mockQB.getOne.mockResolvedValue(null); // a query já filtra tenant_id=A OR NULL — tenant B nunca casa
      const result = await service.validarParaCorrida({
        codigo: 'DESC10', tenantId: 'tenant-B', passageiroId: 'pass-1', valorCorrida: 100,
      });
      expect(result.valido).toBe(false);
      expect(result.mensagem).toMatch(/não encontrado/i);
    });
  });

  describe('registrarUsoAtomico — consumo definitivo no fechamento (concorrência)', () => {
    it('aplica e registra o uso quando dentro dos limites', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A', { limiteUsoTotal: 10, totalUsado: 3, limiteUsoPorUsuario: 2 }));
      mockUsosRepo.count.mockResolvedValue(0);
      mockUsosRepo.findOne.mockResolvedValue(null);

      const result = await service.registrarUsoAtomico({
        cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 15,
      });

      expect(result.aplicado).toBe(true);
      expect(mockRepo.increment).toHaveBeenCalledWith({ id: 'cupom-tenant-A' }, 'totalUsado', 1);
      expect(mockUsosRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', valorDesconto: 15,
      }));
    });

    it('recusa quando o limite total já foi atingido, mesmo sob lock', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A', { limiteUsoTotal: 5, totalUsado: 5 }));
      const result = await service.registrarUsoAtomico({
        cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 15,
      });
      expect(result.aplicado).toBe(false);
      expect(mockUsosRepo.save).not.toHaveBeenCalled();
      expect(mockRepo.increment).not.toHaveBeenCalled();
    });

    it('recusa quando o passageiro já esgotou o próprio limite (limiteUsoPorUsuario)', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A', { limiteUsoTotal: null, limiteUsoPorUsuario: 1 }));
      mockUsosRepo.count.mockResolvedValue(1);
      const result = await service.registrarUsoAtomico({
        cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 15,
      });
      expect(result.aplicado).toBe(false);
      expect(result.motivo).toMatch(/por usuário/i);
      expect(mockUsosRepo.save).not.toHaveBeenCalled();
    });

    it('idempotente: corrida que já tem uso registrado não duplica (defesa em profundidade)', async () => {
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A'));
      mockUsosRepo.findOne.mockResolvedValue({ id: 'uso-existente', corridaId: 'corrida-1' });
      const result = await service.registrarUsoAtomico({
        cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 15,
      });
      expect(result.aplicado).toBe(false);
      expect(mockRepo.increment).not.toHaveBeenCalled();
    });

    it('duas corridas concorrentes do mesmo passageiro: só uma consome a última vaga do limite por usuário', async () => {
      // Simula a corrida real: a 1ª chamada já commitou (count=1) quando a 2ª
      // adquire o lock — mesmo padrão de teste de concorrência via mock
      // sequencial já usado no restante da suíte (mockResolvedValueOnce em
      // cadeia representa "quem chegou depois vê o efeito de quem chegou antes").
      mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A', { limiteUsoTotal: null, limiteUsoPorUsuario: 1 }));
      mockUsosRepo.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);

      const primeira = await service.registrarUsoAtomico({
        cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 15,
      });
      const segunda = await service.registrarUsoAtomico({
        cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-2', tenantId: 'tenant-A', valorDesconto: 15,
      });

      expect(primeira.aplicado).toBe(true);
      expect(segunda.aplicado).toBe(false);
      expect(mockUsosRepo.save).toHaveBeenCalledTimes(1);
    });

    it('desconto zero (ou negativo) nunca chega a consumir uso', async () => {
      const result = await service.registrarUsoAtomico({
        cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 0,
      });
      expect(result.aplicado).toBe(false);
      expect(mockRepo.findOne).not.toHaveBeenCalled();
    });

    // P0-09 / RN-063 — o consumo roda na transação do fechamento da corrida
    // (sem abrir outra): commita ou desfaz junto com a trava FINALIZADA.
    describe('P0-09 — dentro da transação do fechamento', () => {
      const txFechamento = () => ({
        query: jest.fn().mockResolvedValue(undefined),
        getRepository: (entity: any) => (entity === CupomUso ? mockUsosRepo : mockRepo),
      });

      it('usa o EntityManager recebido (não abre transação própria) e isola por SAVEPOINT', async () => {
        mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A'));
        const tx = txFechamento();
        const r = await service.registrarUsoAtomico({
          cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 15,
        }, tx as any);
        expect(r.aplicado).toBe(true);
        expect(mockRepo.manager.transaction).not.toHaveBeenCalled();
        expect(tx.query.mock.calls.map((c: any[]) => c[0])).toEqual(['SAVEPOINT cupom_uso', 'RELEASE SAVEPOINT cupom_uso']);
      });

      it('23505 (uso da corrida gravado em paralelo) volta ao SAVEPOINT e devolve aplicado:false sem abortar o fechamento', async () => {
        mockRepo.findOne.mockResolvedValue(makeCupom('tenant-A'));
        mockUsosRepo.save.mockRejectedValueOnce(Object.assign(new Error('duplicate key'), { code: '23505' }));
        const tx = txFechamento();
        const r = await service.registrarUsoAtomico({
          cupomId: 'cupom-tenant-A', passageiroId: 'pass-1', corridaId: 'corrida-1', tenantId: 'tenant-A', valorDesconto: 15,
        }, tx as any);
        expect(r).toEqual({ aplicado: false, motivo: 'Cupom já consumido por esta corrida' });
        expect(tx.query).toHaveBeenCalledWith('ROLLBACK TO SAVEPOINT cupom_uso');
      });
    });
  });
});
