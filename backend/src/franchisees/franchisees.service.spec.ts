import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { FranchiseesService } from './franchisees.service';
import { FranchiseeRoyalty, RoyaltyType } from './entities/franchisee-royalty.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockRepo  = { findOne: jest.fn(), update: jest.fn(), save: jest.fn(), create: jest.fn(), find: jest.fn(), manager: { query: jest.fn() } };
const mockAudit = { log: jest.fn() };

const makeRoyalty = (overrides: Partial<FranchiseeRoyalty> = {}): FranchiseeRoyalty => ({
  id:          'royalty-1',
  tenantId:    'tenant-franquia-1',
  royaltyType: RoyaltyType.PERCENTUAL,
  percentual:  10,
  fixedAmount: 0,
  active:      true,
  createdAt:   new Date(),
  updatedAt:   new Date(),
  ...overrides,
} as FranchiseeRoyalty);

describe('FranchiseesService — doc/7 + RN-MON-004', () => {
  let service: FranchiseesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FranchiseesService,
        { provide: getRepositoryToken(FranchiseeRoyalty), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<FranchiseesService>(FranchiseesService);
    jest.clearAllMocks();
  });

  // ─── findByTenant ──────────────────────────────────────────────────────────

  describe('findByTenant', () => {
    it('retorna a configuração de royalty ativa da franquia', async () => {
      mockRepo.findOne.mockResolvedValue(makeRoyalty());
      const result = await service.findByTenant('tenant-franquia-1');
      expect(result.royaltyType).toBe(RoyaltyType.PERCENTUAL);
      expect(result.tenantId).toBe('tenant-franquia-1');
    });

    it('lança NotFoundException quando não existe configuração ativa', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findByTenant('sem-config')).rejects.toThrow(NotFoundException);
    });
  });

  // ─── configure ─────────────────────────────────────────────────────────────

  describe('configure — RN-FRQ-004 (auditado)', () => {
    it('cria nova configuração quando não existe', async () => {
      const nova = makeRoyalty({ royaltyType: RoyaltyType.FIXED, fixedAmount: 500 });
      mockRepo.findOne.mockResolvedValueOnce(null);   // nenhuma config existente
      mockRepo.create.mockReturnValue(nova);
      mockRepo.save.mockResolvedValue(nova);

      const result = await service.configure('tenant-franquia-1', 'user-master', {
        royaltyType: RoyaltyType.FIXED,
        fixedAmount: 500,
      });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-franquia-1', royaltyType: RoyaltyType.FIXED }),
      );
      expect(result.royaltyType).toBe(RoyaltyType.FIXED);
    });

    it('atualiza configuração existente', async () => {
      const existente  = makeRoyalty();
      const atualizada = makeRoyalty({ royaltyType: RoyaltyType.HYBRID, percentual: 5, fixedAmount: 200 });
      mockRepo.findOne
        .mockResolvedValueOnce(existente)   // config existente
        .mockResolvedValueOnce(atualizada); // retorno pós-update

      mockRepo.update.mockResolvedValue({ affected: 1 });

      const result = await service.configure('tenant-franquia-1', 'user-master', {
        royaltyType: RoyaltyType.HYBRID,
        percentual: 5,
        fixedAmount: 200,
      });

      expect(mockRepo.update).toHaveBeenCalledWith(
        existente.id,
        expect.objectContaining({ royaltyType: RoyaltyType.HYBRID }),
      );
      expect(result.royaltyType).toBe(RoyaltyType.HYBRID);
    });

    it('registra ROYALTY_CONFIGURED no AuditLog (RN-FRQ-004)', async () => {
      const royalty = makeRoyalty();
      mockRepo.findOne.mockResolvedValueOnce(null);
      mockRepo.create.mockReturnValue(royalty);
      mockRepo.save.mockResolvedValue(royalty);

      await service.configure('tenant-franquia-1', 'user-master', { royaltyType: RoyaltyType.PERCENTUAL, percentual: 10 });

      await new Promise(setImmediate);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ROYALTY_CONFIGURED',
          tenantId: 'tenant-franquia-1',
          userId: 'user-master',
          resource: 'franchisee_royalties',
        }),
      );
    });
  });

  // ─── calculate — RN-MON-004 ────────────────────────────────────────────────

  describe('calculate — RN-MON-004 (automático)', () => {
    it('PERCENTUAL: calcula royalty como % do faturamento', async () => {
      mockRepo.findOne.mockResolvedValue(makeRoyalty({ royaltyType: RoyaltyType.PERCENTUAL, percentual: 10 }));
      const result = await service.calculate('tenant-franquia-1', 10000);

      expect(result.royaltyType).toBe(RoyaltyType.PERCENTUAL);
      expect(result.royaltyAmount).toBe(1000);
      expect(result.breakdownPercentual).toBe(1000);
      expect(result.breakdownFixed).toBe(0);
      expect(result.faturamento).toBe(10000);
    });

    it('FIXED: retorna o valor fixo independente do faturamento', async () => {
      mockRepo.findOne.mockResolvedValue(makeRoyalty({ royaltyType: RoyaltyType.FIXED, percentual: 0, fixedAmount: 800 }));
      const result = await service.calculate('tenant-franquia-1', 50000);

      expect(result.royaltyType).toBe(RoyaltyType.FIXED);
      expect(result.royaltyAmount).toBe(800);
      expect(result.breakdownPercentual).toBe(0);
      expect(result.breakdownFixed).toBe(800);
    });

    it('HYBRID: soma percentual + fixo', async () => {
      mockRepo.findOne.mockResolvedValue(makeRoyalty({ royaltyType: RoyaltyType.HYBRID, percentual: 5, fixedAmount: 300 }));
      const result = await service.calculate('tenant-franquia-1', 10000);

      // 10000 * 5% = 500 + 300 fixo = 800
      expect(result.royaltyType).toBe(RoyaltyType.HYBRID);
      expect(result.royaltyAmount).toBe(800);
      expect(result.breakdownPercentual).toBe(500);
      expect(result.breakdownFixed).toBe(300);
    });

    it('sem configuração ativa → royaltyAmount = 0 (franquia sem contrato)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const result = await service.calculate('sem-config', 20000);

      expect(result.royaltyType).toBe('DEFAULT');
      expect(result.royaltyAmount).toBe(0);
    });

    it('isolamento — RN-MON-007: cálculo de tenant-A não afeta tenant-B', async () => {
      mockRepo.findOne.mockImplementation(({ where }: any) =>
        Promise.resolve(
          where.tenantId === 'tenant-A'
            ? makeRoyalty({ tenantId: 'tenant-A', percentual: 10 })
            : null,
        ),
      );

      const resultA = await service.calculate('tenant-A', 10000);
      const resultB = await service.calculate('tenant-B', 10000);

      expect(resultA.royaltyAmount).toBe(1000);
      expect(resultB.royaltyAmount).toBe(0);
    });

    it('precisão decimal — valores com centavos arredondados corretamente', async () => {
      mockRepo.findOne.mockResolvedValue(makeRoyalty({ royaltyType: RoyaltyType.PERCENTUAL, percentual: 7.5 }));
      const result = await service.calculate('tenant-franquia-1', 1000);

      // 1000 * 7.5% = 75.00
      expect(result.royaltyAmount).toBe(75);
    });
  });

  // Sprint de Hardening do Dashboard — Etapas 12 e 13.
  describe('getPortalDashboard', () => {
    beforeEach(() => {
      mockRepo.findOne.mockResolvedValue(makeRoyalty({ royaltyType: RoyaltyType.PERCENTUAL, percentual: 10 }));
    });

    it('Etapa 12 — sem avaliações: avaliacaoMedia = null (nunca 5.0 fabricado)', async () => {
      mockRepo.manager.query.mockImplementation((sql: string) => {
        if (/FROM corridas/.test(sql) && /finalizado_at >= \$2/.test(sql) && /SUM\(valor_total\)/.test(sql) && !/count,/.test(sql)) return Promise.resolve([{ faturamento: '0' }]);
        if (/FROM corridas/.test(sql)) return Promise.resolve([{ count: '0', faturamento: '0' }]);
        if (/FROM motoristas/.test(sql)) return Promise.resolve([{ count: '0', rating: null }]);
        return Promise.resolve([{}]);
      });
      const r = await service.getPortalDashboard('t1');
      expect(r.avaliacaoMedia).toBeNull();
    });

    it('Etapa 12 — com avaliações: média formatada com 2 casas', async () => {
      mockRepo.manager.query.mockImplementation((sql: string) => {
        if (/FROM motoristas/.test(sql)) return Promise.resolve([{ count: '4', rating: '4.678' }]);
        if (/FROM corridas/.test(sql) && /finalizado_at >= \$2/.test(sql) && !/count,/.test(sql)) return Promise.resolve([{ faturamento: '0' }]);
        return Promise.resolve([{ count: '0', faturamento: '0' }]);
      });
      const r = await service.getPortalDashboard('t1');
      expect(r.avaliacaoMedia).toBe(4.68);
    });

    it('Etapa 13 — royaltyEstimado usa faturamento do MÊS; royaltyHistorico usa o total', async () => {
      mockRepo.manager.query.mockImplementation((sql: string) => {
        // total histórico
        if (/FROM corridas/.test(sql) && /count,/.test(sql) && !/finalizado_at/.test(sql)) return Promise.resolve([{ count: '100', faturamento: '20000' }]);
        // hoje
        if (/FROM corridas/.test(sql) && /count,/.test(sql) && /finalizado_at/.test(sql)) return Promise.resolve([{ count: '2', faturamento: '300' }]);
        // mês
        if (/FROM corridas/.test(sql) && !/count,/.test(sql) && /finalizado_at >= \$2/.test(sql)) return Promise.resolve([{ faturamento: '5000' }]);
        if (/FROM motoristas/.test(sql)) return Promise.resolve([{ count: '3', rating: '5' }]);
        return Promise.resolve([{}]);
      });
      const r = await service.getPortalDashboard('t1');
      expect(r.royaltyEstimado).toBe(500);      // 10% de 5.000 (mês)
      expect(r.royaltyHistorico).toBe(2000);    // 10% de 20.000 (total)
      expect(r.faturamento).toBe(20000);
    });

    it('faturamento e volume vêm de corridas FINALIZADA (Etapas 1/2), receita hoje por finalizado_at', async () => {
      const seen: string[] = [];
      mockRepo.manager.query.mockImplementation((sql: string) => {
        seen.push(sql);
        if (/FROM motoristas/.test(sql)) return Promise.resolve([{ count: '1', rating: null }]);
        return Promise.resolve([{ count: '0', faturamento: '0' }]);
      });
      await service.getPortalDashboard('t1');
      const corridaSqls = seen.filter((s) => /FROM corridas/.test(s));
      expect(corridaSqls.length).toBeGreaterThanOrEqual(2);
      expect(corridaSqls.every((s) => /status = 'FINALIZADA'/.test(s))).toBe(true);
      expect(corridaSqls.some((s) => /finalizado_at >= \$2/.test(s))).toBe(true);
      expect(corridaSqls.every((s) => !/FROM payments/.test(s))).toBe(true);
    });
  });
});
