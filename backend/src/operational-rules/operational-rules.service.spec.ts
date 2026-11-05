import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { OperationalRulesService } from './operational-rules.service';
import { OperationalRule, ModeloOperacao, ModoSaque } from './entities/operational-rule.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockMotoristasRepo = { findOne: jest.fn() };
const mockServiceCategoriesRepo = { findOne: jest.fn() };
const mockAudit = { log: jest.fn().mockResolvedValue(undefined) };

const master = { sub: 'm1', role: Role.MASTER_ADMIN, tenantId: null };
const financeiro = { sub: 'f1', role: Role.FINANCIAL_ADMIN, tenantId: null };
const franqueado = { sub: 't1', role: Role.TENANT_ADMIN, tenantId: 'tenant-1' };

const UUID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const UUID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('OperationalRulesService', () => {
  let service: OperationalRulesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OperationalRulesService,
        { provide: getRepositoryToken(OperationalRule), useValue: mockRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: getRepositoryToken(ServiceCategory), useValue: mockServiceCategoriesRepo },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get(OperationalRulesService);
    jest.clearAllMocks();
    mockRepo.create.mockImplementation((v) => v);
    // por padrão: categoria existe e é do tenant consultado
    mockServiceCategoriesRepo.findOne.mockImplementation(({ where }: any) =>
      Promise.resolve(where.id === UUID_A && where.tenantId === 'tenant-1' ? { id: UUID_A, tenantId: 'tenant-1' } : null),
    );
  });

  describe('resolve (cascata)', () => {
    it('usa a regra padrão de fábrica quando nada foi configurado', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const result = await service.resolve('tenant-1', 'SUV', 'São Paulo');
      expect(result.percentualMotorista).toBe(80);
      expect(result.modoSaque).toBe(ModoSaque.MANUAL);
    });

    it('prioriza a regra mais específica (tenant+categoria+cidade) sobre o default global', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'regra-especifica', percentualMotorista: 70 });
      const result = await service.resolve('tenant-1', 'SUV', 'São Paulo');
      expect(result.id).toBe('regra-especifica');
      expect(mockRepo.findOne).toHaveBeenCalledTimes(1);
    });

    it('cai pra regra do tenant quando não há regra específica de categoria+cidade', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(null) // tenant+categoria+cidade
        .mockResolvedValueOnce(null) // tenant+categoria
        .mockResolvedValueOnce(null) // tenant+cidade
        .mockResolvedValueOnce({ id: 'regra-tenant', percentualMotorista: 75 }); // tenant só
      const result = await service.resolve('tenant-1', 'SUV', 'São Paulo');
      expect(result.id).toBe('regra-tenant');
    });

    it('cai pra regra global da Matriz quando o tenant não tem nada configurado', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'regra-global', percentualMotorista: 82 });
      const result = await service.resolve('tenant-1', 'SUV', 'São Paulo');
      expect(result.id).toBe('regra-global');
    });
  });

  describe('upsert', () => {
    it('cria uma regra nova validando que motorista + franquia somam 100% (Matriz sempre 0 — D1)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.save.mockResolvedValue({ id: 'regra-1' });

      await service.upsert('tenant-1', { percentualMotorista: 80, percentualFranquia: 20, modeloOperacao: ModeloOperacao.PERCENTUAL }, master);

      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ percentualMotorista: 80, percentualFranquia: 20, percentualMatriz: 0 }));
    });

    it('rejeita quando motorista + franquia não somam 100%', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.upsert('tenant-1', { percentualMotorista: 80, percentualFranquia: 15 }, master)).rejects.toThrow(BadRequestException);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    // DEC-01 / D1 — a Matriz não recebe por corrida: o "80/15/5" de antes
    // (que somava 100 com a Matriz) agora é recusado, inclusive na atualização
    // de uma regra legada que ainda tinha percentual da Matriz gravado.
    it('DEC-01 — recusa qualquer percentual da Matriz diferente de 0', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.upsert('tenant-1', { percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 5 }, master))
        .rejects.toThrow(/Matriz não recebe por corrida/);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('DEC-01 — regra legada com Matriz gravada: a atualização zera a Matriz em vez de herdá-la', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'regra-legada', percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 5 })
        .mockResolvedValueOnce({ id: 'regra-legada', percentualMotorista: 80, percentualFranquia: 20, percentualMatriz: 0 });
      await service.upsert('tenant-1', { percentualMotorista: 80, percentualFranquia: 20 }, master);
      expect(mockRepo.update).toHaveBeenCalledWith('regra-legada', expect.objectContaining({ percentualFranquia: 20, percentualMatriz: 0 }));
    });

    it('DEC-01 — regra padrão de fábrica é 80/20 sem Matriz', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const r = await service.resolve('tenant-1');
      expect(r).toEqual(expect.objectContaining({ id: 'padrao', percentualMotorista: 80, percentualFranquia: 20, percentualMatriz: 0 }));
    });

    // ── Ressalva 1 — `operational_rules.categoria` é um service_categories.id ──
    describe('validação da categoria (Ressalva 1)', () => {
      it('Cenário A — regra pra categoria válida do próprio tenant → sucesso', async () => {
        mockRepo.findOne.mockResolvedValue(null);
        mockRepo.save.mockResolvedValue({ id: 'regra-A' });
        await service.upsert('tenant-1', { categoria: UUID_A, percentualMotorista: 80, percentualFranquia: 20 }, master);
        expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ categoria: UUID_A }));
      });

      it('Cenário B — categoria de OUTRO tenant → 400 e nada é salvo', async () => {
        await expect(
          service.upsert('tenant-1', { categoria: UUID_B, percentualMotorista: 80, percentualFranquia: 20 }, master),
        ).rejects.toThrow(BadRequestException);
        expect(mockRepo.save).not.toHaveBeenCalled();
        expect(mockRepo.update).not.toHaveBeenCalled();
      });

      it('Cenário C — categoria inexistente → 400', async () => {
        mockServiceCategoriesRepo.findOne.mockResolvedValue(null);
        await expect(
          service.upsert('tenant-1', { categoria: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', percentualMotorista: 80, percentualFranquia: 20 }, master),
        ).rejects.toThrow(BadRequestException);
      });

      it('Cenário D — categoria arquivada → 400 (o findOne com @DeleteDateColumn devolve null)', async () => {
        mockServiceCategoriesRepo.findOne.mockResolvedValue(null); // soft-deleted é excluído automaticamente
        await expect(
          service.upsert('tenant-1', { categoria: UUID_A, percentualMotorista: 80, percentualFranquia: 20 }, master),
        ).rejects.toThrow(BadRequestException);
      });

      it('categoria que não é UUID (texto livre legado) → 400 controlado, nunca 500', async () => {
        await expect(
          service.upsert('tenant-1', { categoria: 'SUV', percentualMotorista: 80, percentualFranquia: 20 }, master),
        ).rejects.toThrow(BadRequestException);
        expect(mockServiceCategoriesRepo.findOne).not.toHaveBeenCalled();
      });

      it('regra por categoria com escopo de REDE (tenantId null) → 400', async () => {
        await expect(
          service.upsert(null, { categoria: UUID_A, percentualMotorista: 80, percentualFranquia: 20 }, master),
        ).rejects.toThrow(BadRequestException);
      });

      it('Cenário G — resolve() casa a regra pelo id da categoria da corrida (repasse coerente)', async () => {
        // sem cidade: 1ª tentativa da cascata é {tenant, categoria}
        mockRepo.findOne.mockResolvedValueOnce({ id: 'regra-cat', percentualMotorista: 70, percentualFranquia: 20, percentualMatriz: 10 });
        const r = await service.resolve('tenant-1', UUID_A, null);
        expect(r.id).toBe('regra-cat');
        expect(mockRepo.findOne).toHaveBeenCalledWith(
          expect.objectContaining({ where: expect.objectContaining({ categoria: UUID_A }) }),
        );
      });

      it('Cenário E/F — resolve() de uma categoria depois arquivada continua devolvendo a regra que existia', async () => {
        // resolve NÃO valida a categoria — uma corrida antiga daquela categoria
        // (categoria_id imutável) ainda resolve a regra histórica.
        mockRepo.findOne.mockResolvedValueOnce({ id: 'regra-historica', percentualMotorista: 65, percentualFranquia: 25, percentualMatriz: 10 });
        const r = await service.resolve('tenant-1', UUID_A, null);
        expect(r.id).toBe('regra-historica');
        expect(mockServiceCategoriesRepo.findOne).not.toHaveBeenCalled(); // resolve não toca em service_categories
      });
    });

    it('atualiza a regra existente do mesmo escopo em vez de duplicar', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'regra-1', percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 5 })
        .mockResolvedValueOnce({ id: 'regra-1', percentualMotorista: 70, percentualFranquia: 25, percentualMatriz: 5 });

      const result = await service.upsert('tenant-1', { percentualMotorista: 75, percentualFranquia: 25 }, master);

      expect(mockRepo.update).toHaveBeenCalledWith('regra-1', expect.objectContaining({ percentualMotorista: 75 }));
      expect(result.id).toBe('regra-1');
    });
  });

  describe('remove', () => {
    it('lança NotFoundException pra regra inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.remove('x', master)).rejects.toThrow(NotFoundException);
    });

    it('TD-A01 — papel de franquia NÃO pode remover regra operacional', async () => {
      await expect(service.remove('regra-1', franqueado)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });

    it('remove existente audita a exclusão com os percentuais', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'r1', tenantId: 'tenant-1', categoria: null, cidade: null, percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 5 });
      await service.remove('r1', master);
      expect(mockRepo.delete).toHaveBeenCalledWith('r1');
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'OPERATIONAL_RULE_DELETED', resourceId: 'r1' }));
    });
  });

  describe('TD-A01 — restrição de escrita', () => {
    it('papel de franquia NÃO pode fazer upsert de regra operacional', async () => {
      await expect(
        service.upsert('tenant-1', { percentualMotorista: 80, percentualFranquia: 20 }, franqueado),
      ).rejects.toThrow(ForbiddenException);
      expect(mockRepo.save).not.toHaveBeenCalled();
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('FINANCIAL_ADMIN (Matriz) pode fazer upsert e a mudança é auditada', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.save.mockResolvedValue({ id: 'regra-x' });
      await service.upsert('tenant-1', { percentualMotorista: 70, percentualFranquia: 30 }, financeiro);
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'OPERATIONAL_RULE_CREATED',
        metadata: expect.objectContaining({ percentuaisDepois: { motorista: 70, franquia: 30, matriz: 0 } }),
      }));
    });
  });

  describe('resolveComoMotorista', () => {
    it('resolve a regra do tenant do motorista logado (sem categoria/cidade)', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', tenantId: 'tenant-1' });
      mockRepo.findOne.mockResolvedValueOnce({ id: 'regra-tenant', percentualMotorista: 78 });

      const result = await service.resolveComoMotorista('user-1');

      expect(result.id).toBe('regra-tenant');
      expect(mockRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-1' }) }),
      );
    });

    it('lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.resolveComoMotorista('user-1')).rejects.toThrow(ForbiddenException);
    });
  });
});
