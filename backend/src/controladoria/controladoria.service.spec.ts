import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ControladoriaService } from './controladoria.service';
import { ControladoriaCentroCusto } from './entities/controladoria-centro-custo.entity';
import { ControladoriaLancamento, TipoLancamentoControladoria } from './entities/controladoria-lancamento.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// P8 (hardening): antes desta implementação, Centros de Custo e lançamentos
// manuais de Receitas/Despesas do módulo Controladoria viviam só em
// localStorage — dado financeiro real tratado como preferência de tela.

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'user-1' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B', sub: 'user-2' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: 'master-1' };

const mockCentroRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockLancamentoRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };

describe('ControladoriaService (P8 — hardening)', () => {
  let service: ControladoriaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ControladoriaService,
        { provide: getRepositoryToken(ControladoriaCentroCusto), useValue: mockCentroRepo },
        { provide: getRepositoryToken(ControladoriaLancamento), useValue: mockLancamentoRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
      ],
    }).compile();

    service = module.get(ControladoriaService);
    jest.clearAllMocks();
    mockCentroRepo.create.mockImplementation((v: any) => v);
    mockLancamentoRepo.create.mockImplementation((v: any) => v);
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
      mockLancamentoRepo.find.mockResolvedValue([]);
      await service.listLancamentos(tenantAdmin, undefined, TipoLancamentoControladoria.DESPESA);
      expect(mockLancamentoRepo.find).toHaveBeenCalledWith(expect.objectContaining({
        where: { tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.DESPESA },
      }));
    });

    it('nega editar lançamento de outro tenant', async () => {
      mockLancamentoRepo.findOne.mockResolvedValue({ id: 'lanc-1', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.RECEITA });
      await expect(service.updateLancamento('lanc-1', { valor: 500 }, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockLancamentoRepo.update).not.toHaveBeenCalled();
    });

    it('remove um lançamento e audita com a ação certa (despesa)', async () => {
      mockLancamentoRepo.findOne.mockResolvedValue({ id: 'lanc-2', tenantId: 'tenant-A', tipo: TipoLancamentoControladoria.DESPESA });
      await service.removeLancamento('lanc-2', tenantAdmin);
      expect(mockLancamentoRepo.delete).toHaveBeenCalledWith('lanc-2');
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CONTROLADORIA_DESPESA_EXCLUSAO' }));
    });
  });
});
