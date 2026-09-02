import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ControladoriaService } from './controladoria.service';
import { ControladoriaAggregationService } from './controladoria-aggregation.service';
import { ControladoriaCentroCusto } from './entities/controladoria-centro-custo.entity';
import { ControladoriaLancamento, TipoLancamentoControladoria } from './entities/controladoria-lancamento.entity';
import { ControladoriaPeriodo, StatusPeriodoControladoria } from './entities/controladoria-periodo.entity';
import { Setting } from '../settings/entities/setting.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// P8 (hardening): antes desta implementação, Centros de Custo e lançamentos
// manuais de Receitas/Despesas do módulo Controladoria viviam só em
// localStorage — dado financeiro real tratado como preferência de tela.

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'user-1' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B', sub: 'user-2' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: 'master-1' };

const mockCentroRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockQB: any = {
  where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null),
};
const mockPeriodoQB: any = {
  where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), orderBy: jest.fn().mockReturnThis(),
  addOrderBy: jest.fn().mockReturnThis(), setLock: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(null), getMany: jest.fn().mockResolvedValue([]),
};
// manager de transação compartilhado — resolve o repo certo por entidade
const mockTxManager: any = {
  query: jest.fn().mockResolvedValue(undefined),
  getRepository: jest.fn(),
};
const mockManager: any = {
  query: jest.fn().mockResolvedValue(undefined),
  transaction: jest.fn(async (cb: any) => cb(mockTxManager)),
};
const mockLancamentoRepo: any = {
  find: jest.fn(), findAndCount: jest.fn().mockResolvedValue([[], 0]), findOne: jest.fn(), count: jest.fn().mockResolvedValue(0),
  create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn(),
  createQueryBuilder: jest.fn(() => mockQB),
  manager: mockManager,
};
const mockPeriodoRepo: any = {
  findOne: jest.fn(), save: jest.fn(), create: jest.fn((v: any) => v),
  createQueryBuilder: jest.fn(() => mockPeriodoQB),
  manager: mockManager,
};
const mockAggregation = { dreTenant: jest.fn(), dreMatriz: jest.fn() };
const mockSettingRepo: any = { find: jest.fn().mockResolvedValue([]), findOne: jest.fn().mockResolvedValue(null), save: jest.fn((v: any) => v), create: jest.fn((v: any) => v), update: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };

describe('ControladoriaService (P8 — hardening)', () => {
  let service: ControladoriaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ControladoriaService,
        { provide: getRepositoryToken(ControladoriaCentroCusto), useValue: mockCentroRepo },
        { provide: getRepositoryToken(ControladoriaLancamento), useValue: mockLancamentoRepo },
        { provide: getRepositoryToken(ControladoriaPeriodo), useValue: mockPeriodoRepo },
        { provide: getRepositoryToken(Setting), useValue: mockSettingRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: ControladoriaAggregationService, useValue: mockAggregation },
      ],
    }).compile();

    service = module.get(ControladoriaService);
    jest.clearAllMocks();
    mockCentroRepo.create.mockImplementation((v: any) => v);
    mockLancamentoRepo.create.mockImplementation((v: any) => v);
    mockLancamentoRepo.findAndCount.mockResolvedValue([[], 0]);
    mockLancamentoRepo.count.mockResolvedValue(0);
    mockManager.query.mockResolvedValue(undefined);
    mockManager.transaction.mockImplementation(async (cb: any) => cb(mockTxManager));
    mockTxManager.query.mockResolvedValue(undefined);
    mockTxManager.getRepository.mockImplementation((ent: any) =>
      ent === ControladoriaPeriodo ? mockPeriodoRepo : mockLancamentoRepo);
    mockLancamentoRepo.createQueryBuilder.mockReturnValue(mockQB);
    mockQB.where.mockReturnThis(); mockQB.andWhere.mockReturnThis();
    mockQB.getOne.mockResolvedValue(null);
    mockPeriodoRepo.createQueryBuilder.mockReturnValue(mockPeriodoQB);
    Object.values(mockPeriodoQB).forEach((fn: any) => fn?.mockReturnThis?.());
    mockPeriodoQB.getOne.mockResolvedValue(null);
    mockPeriodoQB.getMany.mockResolvedValue([]);
    mockSettingRepo.find.mockResolvedValue([]);
    mockSettingRepo.findOne.mockResolvedValue(null);
    mockSettingRepo.save.mockImplementation((v: any) => v);
    mockSettingRepo.create.mockImplementation((v: any) => v);
  });

  describe('Centros de Custo', () => {
    it('cria um centro de custo real (persistido, não localStorage) e audita', async () => {
      mockCentroRepo.save.mockResolvedValue({ id: 'cc-1', tenantId: 'tenant-A', nome: 'Operações' });

      const result = await service.createCentroCusto('tenant-A', { nome: 'Operações' }, tenantAdmin);

      expect(mockCentroRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', nome: 'Operações' }));
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONTROLADORIA_CENTRO_CUSTO_CRIACAO' }));
      expect(result.id).toBe('cc-1');
    });

    it('nega criar centro de custo em nome de outro tenant', async () => {
      await expect(service.createCentroCusto('tenant-B', { nome: 'X' }, tenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockCentroRepo.save).not.toHaveBeenCalled();
    });

    it('lista só os centros de custo do próprio tenant (isolamento multi-tenant)', async () => {
      mockCentroRepo.find.mockResolvedValue([]);
      await service.listCentrosCusto(tenantAdmin);
      expect(mockCentroRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-A' } }));
    });

    it('MASTER_ADMIN pode listar a rede inteira sem tenantId', async () => {
      mockCentroRepo.find.mockResolvedValue([]);
      await service.listCentrosCusto(masterAdmin);
      expect(mockCentroRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    });

    it('nega atualizar centro de custo de outro tenant', async () => {
      mockCentroRepo.findOne.mockResolvedValue({ id: 'cc-1', tenantId: 'tenant-A' });
      await expect(service.updateCentroCusto('cc-1', { nome: 'Novo' }, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockCentroRepo.update).not.toHaveBeenCalled();
    });

    it('lança NotFoundException ao remover centro de custo inexistente', async () => {
      mockCentroRepo.findOne.mockResolvedValue(null);
      await expect(service.removeCentroCusto('inexistente', tenantAdmin)).rejects.toThrow(NotFoundException);
    });
  });

  describe('Lançamentos (Receitas Manuais / Despesas)', () => {
    it('cria uma receita manual real e audita com a ação certa', async () => {
      mockLancamentoRepo.save.mockResolvedValue({ id: 'lanc-1', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.RECEITA });

      await service.createLancamento('tenant-A', { tipo: TipoLancamentoControladoria.RECEITA, descricao: 'Patrocínio', categoria: 'Patrocínio', valor: 1000, data: '2026-07-01' } as any, tenantAdmin);

      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONTROLADORIA_RECEITA_CRIACAO' }));
    });

    it('cria uma despesa real e audita com a ação certa', async () => {
      mockLancamentoRepo.save.mockResolvedValue({ id: 'lanc-2', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.DESPESA });

      await service.createLancamento('tenant-A', { tipo: TipoLancamentoControladoria.DESPESA, descricao: 'Aluguel', categoria: 'Infraestrutura', valor: 2000, data: '2026-07-05' } as any, tenantAdmin);

      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONTROLADORIA_DESPESA_CRIACAO' }));
    });

    it('filtra lançamentos por tipo quando informado', async () => {
      mockLancamentoRepo.findAndCount.mockResolvedValue([[], 0]);
      const r = await service.listLancamentos(tenantAdmin, undefined, TipoLancamentoControladoria.DESPESA);
      expect(mockLancamentoRepo.findAndCount).toHaveBeenCalledWith(expect.objectContaining({
        where: { tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.DESPESA },
      }));
      expect(r).toEqual({ data: [], meta: { total: 0, page: 1, limit: 1000 } });
    });

    it('AUDIT GATE: normaliza competência AAAA-MM para o 1º dia do mês (era HTTP 500 no Postgres)', async () => {
      mockLancamentoRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'lanc-x', ...v }));
      await service.createLancamento('tenant-A', {
        tipo: TipoLancamentoControladoria.DESPESA, descricao: 'Aluguel', categoria: 'Infraestrutura',
        valor: 2000, data: '2026-09-05', competencia: '2026-09', vencimento: '2026-09-10',
      } as any, tenantAdmin);
      expect(mockLancamentoRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        competencia: '2026-09-01', data: '2026-09-05', vencimento: '2026-09-10',
      }));
    });

    it('AUDIT GATE: duplo envio idêntico em <15s é devolvido, não duplicado', async () => {
      const existente = { id: 'lanc-dup', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.DESPESA };
      mockQB.getOne.mockResolvedValueOnce(existente);
      const r = await service.createLancamento('tenant-A', {
        tipo: TipoLancamentoControladoria.DESPESA, descricao: 'Aluguel', categoria: 'Infraestrutura', valor: 2000, data: '2026-09-05',
      } as any, tenantAdmin);
      expect(r).toBe(existente);
      expect(mockLancamentoRepo.save).not.toHaveBeenCalled();
    });

    it('nega editar lançamento de outro tenant', async () => {
      mockLancamentoRepo.findOne.mockResolvedValue({ id: 'lanc-1', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.RECEITA });
      await expect(service.updateLancamento('lanc-1', { valor: 500 }, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockLancamentoRepo.update).not.toHaveBeenCalled();
    });

    it('remove um lançamento e audita com a ação certa (despesa)', async () => {
      mockLancamentoRepo.findOne.mockResolvedValue({ id: 'lanc-2', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.DESPESA, data: '2026-09-05' });
      await service.removeLancamento('lanc-2', tenantAdmin);
      expect(mockLancamentoRepo.delete).toHaveBeenCalledWith('lanc-2');
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONTROLADORIA_DESPESA_EXCLUSAO' }));
    });

    it('FASE 2 (C10): bloqueia criar lançamento em mês FECHADO', async () => {
      mockPeriodoQB.getOne.mockResolvedValueOnce({ status: StatusPeriodoControladoria.FECHADO, ano: 2026, mes: 9 });
      await expect(service.createLancamento('tenant-A', {
        tipo: TipoLancamentoControladoria.DESPESA, descricao: 'x', categoria: 'y', valor: 10, data: '2026-09-15',
      } as any, tenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockLancamentoRepo.save).not.toHaveBeenCalled();
    });

    it('GATE 4: criar lançamento adquire o advisory lock do (tenant, mês) antes de checar o período', async () => {
      mockLancamentoRepo.save.mockResolvedValue({ id: 'l1', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.DESPESA });
      await service.createLancamento('tenant-A', {
        tipo: TipoLancamentoControladoria.DESPESA, descricao: 'Aluguel', categoria: 'Infra', valor: 100, data: '2026-09-15', competencia: '2026-09',
      } as any, tenantAdmin);
      expect(mockManager.transaction).toHaveBeenCalled();
      expect(mockTxManager.query).toHaveBeenCalledWith(
        expect.stringContaining('pg_advisory_xact_lock'),
        [expect.stringContaining('controladoria:tenant-A:2026:09')],
      );
    });

    it('GATE 4: editar lançamento que troca de mês trava os DOIS meses em ordem canônica', async () => {
      mockLancamentoRepo.findOne.mockResolvedValue({ id: 'l1', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.DESPESA, competencia: '2026-08-01', data: '2026-08-05' });
      await service.updateLancamento('l1', { competencia: '2026-09' } as any, tenantAdmin);
      const chaves = mockTxManager.query.mock.calls.filter((c: any[]) => /pg_advisory_xact_lock/.test(c[0])).map((c: any[]) => c[1][0]);
      expect(chaves).toEqual([
        expect.stringContaining('controladoria:tenant-A:2026:08'),
        expect.stringContaining('controladoria:tenant-A:2026:09'),
      ]);
    });
  });

  describe('FASE 2 — períodos contábeis / fechamento (C10)', () => {
    it('fechar período: idempotente — período já FECHADO é devolvido sem regravar', async () => {
      const fechado = { id: 'per-1', status: StatusPeriodoControladoria.FECHADO, ano: 2026, mes: 8, tenantId: 'tenant-A' };
      mockPeriodoQB.getOne.mockResolvedValueOnce(fechado);
      const r = await service.fecharPeriodo(tenantAdmin, 'tenant-A', 2026, 8);
      expect(r).toBe(fechado);
      expect(mockAggregation.dreTenant).not.toHaveBeenCalled();
    });

    it('fechar período: snapshot calculado DENTRO da transação (GATE 4) + audita', async () => {
      // a linha existe como ABERTO (após o INSERT ON CONFLICT); o FOR UPDATE a devolve
      mockPeriodoQB.getOne.mockResolvedValueOnce({ id: 'per-2', status: StatusPeriodoControladoria.ABERTO, ano: 2026, mes: 8, tenantId: 'tenant-A' });
      mockAggregation.dreTenant.mockResolvedValueOnce({ receitaBruta: 1000, resultadoOperacional: 300 });
      mockPeriodoRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'per-2', ...v }));
      await service.fecharPeriodo(tenantAdmin, 'tenant-A', 2026, 8);
      // INSERT ON CONFLICT fora da transação
      expect(mockManager.query).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT'), ['tenant-A', 2026, 8]);
      // advisory lock DENTRO da transação
      expect(mockTxManager.query).toHaveBeenCalledWith(expect.stringContaining('pg_advisory_xact_lock'), expect.arrayContaining([expect.stringContaining('controladoria:tenant-A:2026:08')]));
      // snapshot calculado com o manager da transação (6º arg presente)
      expect(mockAggregation.dreTenant).toHaveBeenCalledWith('tenant-A', 2026, 8, 'competencia', mockTxManager);
      expect(mockPeriodoRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        status: StatusPeriodoControladoria.FECHADO, snapshotDre: expect.objectContaining({ resultadoOperacional: 300 }),
      }));
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONTROLADORIA_PERIODO_FECHADO' }));
    });

    it('franquia não fecha o período consolidado da rede (tenantId null)', async () => {
      await expect(service.fecharPeriodo(tenantAdmin, null, 2026, 8)).rejects.toThrow(ForbiddenException);
    });

    it('FASE 3 (C3): config sem alíquota gravada → 0 (NÃO inventa 8%)', async () => {
      mockSettingRepo.find.mockResolvedValue([]);
      const cfg = await service.getConfiguracoes(tenantAdmin, 'tenant-A');
      expect(cfg.aliquotaPadrao).toBe(0);
    });

    it('FASE 3 (C3): grava alíquota em settings (CONTROLADORIA_*), auditado, sem localStorage', async () => {
      mockSettingRepo.find.mockResolvedValue([]);
      mockSettingRepo.findOne.mockResolvedValue(null);
      await service.updateConfiguracoes(tenantAdmin, 'tenant-A', { aliquotaPadrao: 12 });
      expect(mockSettingRepo.save).toHaveBeenCalledWith(expect.objectContaining({
        tenantId: 'tenant-A', key: 'CONTROLADORIA_ALIQUOTA_IMPOSTOS', value: '12',
      }));
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONTROLADORIA_CONFIG_ATUALIZADA' }));
    });

    it('FASE 3 (C3): alíquota fora de 0-100 é rejeitada', async () => {
      await expect(service.updateConfiguracoes(tenantAdmin, 'tenant-A', { aliquotaPadrao: 150 })).rejects.toThrow();
      await expect(service.updateConfiguracoes(tenantAdmin, 'tenant-A', { aliquotaPadrao: -1 })).rejects.toThrow();
    });

    it('FASE 3 (C3): franquia é sempre travada no próprio tenant (nunca grava na rede)', async () => {
      mockSettingRepo.findOne.mockResolvedValue(null);
      // TENANT_ADMIN passando tenantId de OUTRA franquia → resolveTenantScope força o próprio
      await service.updateConfiguracoes(tenantAdmin, 'tenant-B', { aliquotaPadrao: 7 });
      expect(mockSettingRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
      expect(mockSettingRepo.save).not.toHaveBeenCalledWith(expect.objectContaining({ tenantId: null }));
    });

    it('FASE 3 (C3): AUDITOR_ADMIN (escopo nulo, sem privilégio) não grava config de rede', async () => {
      await expect(service.updateConfiguracoes(
        { role: Role.AUDITOR_ADMIN, tenantId: undefined, sub: 'aud' } as any, undefined, { aliquotaPadrao: 5 },
      )).rejects.toThrow(ForbiddenException);
    });

    it('reabrir período: exige motivo e só papel de Matriz/Financeiro', async () => {
      mockPeriodoRepo.findOne.mockResolvedValue({ id: 'per-1', status: StatusPeriodoControladoria.FECHADO, ano: 2026, mes: 8, tenantId: 'tenant-A' });
      await expect(service.reabrirPeriodo(tenantAdmin, 'per-1', 'correção')).rejects.toThrow(ForbiddenException);
      await expect(service.reabrirPeriodo(masterAdmin, 'per-1', '')).rejects.toThrow();
      mockPeriodoRepo.save.mockImplementation((v: any) => Promise.resolve(v));
      const r = await service.reabrirPeriodo(masterAdmin, 'per-1', 'ajuste de nota fiscal');
      expect(r.status).toBe(StatusPeriodoControladoria.ABERTO);
      expect(r.motivoReabertura).toBe('ajuste de nota fiscal');
    });
  });
});
