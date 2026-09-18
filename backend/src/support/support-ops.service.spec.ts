import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import { SupportOpsService } from './support-ops.service';
import { SupportSlaConfig } from './entities/support-sla-config.entity';
import { SupportTeamMember, SupportArea } from './entities/support-team-member.entity';
import { SupportKnowledgeArticle, KnowledgeCategoria } from './entities/support-knowledge-article.entity';
import { SupportFaqItem } from './entities/support-faq-item.entity';
import { HrEmployee, HrStatusFuncionario } from '../hr/entities/hr-employee.entity';
import { TicketCategory } from './entities/support-ticket.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';
import { ScopedRequester } from '../common/utils/tenant-scope.util';

const ADMIN: ScopedRequester = { sub: 'admin-1', role: Role.SUPPORT_ADMIN, tenantId: null };
const FRANCHISE_A: ScopedRequester = { sub: 'user-a', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };

const mockSlaRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn((x) => x), save: jest.fn() };
const mockTeamRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn((x) => x), save: jest.fn(), delete: jest.fn() };
const mockArticleRepo = { createQueryBuilder: jest.fn(), findOne: jest.fn(), create: jest.fn((x) => x), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockFaqRepo = { createQueryBuilder: jest.fn(), findOne: jest.fn(), create: jest.fn((x) => x), save: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0) };
const mockHrEmployeeRepo = { findOne: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };

const mockTxFaqRepo = { findOne: jest.fn(), update: jest.fn() };
const mockDataSource = {
  transaction: jest.fn(async (cb: any) => cb({ getRepository: () => mockTxFaqRepo })),
};

describe('SupportOpsService — SLA/Equipes/Base de Conhecimento/FAQ (Gate Final Enterprise)', () => {
  let service: SupportOpsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupportOpsService,
        { provide: getRepositoryToken(SupportSlaConfig), useValue: mockSlaRepo },
        { provide: getRepositoryToken(SupportTeamMember), useValue: mockTeamRepo },
        { provide: getRepositoryToken(SupportKnowledgeArticle), useValue: mockArticleRepo },
        { provide: getRepositoryToken(SupportFaqItem), useValue: mockFaqRepo },
        { provide: getRepositoryToken(HrEmployee), useValue: mockHrEmployeeRepo },
        { provide: DataSource, useValue: mockDataSource },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
      ],
    }).compile();

    service = module.get<SupportOpsService>(SupportOpsService);
    jest.clearAllMocks();
  });

  describe('SLA', () => {
    it('escopo null (Matriz sem filtro) devolve só as globais + fábrica pras que faltam', async () => {
      mockSlaRepo.find.mockResolvedValueOnce([{ tenantId: null, categoria: TicketCategory.TECNICO, tempoRespostaHoras: 1, tempoResolucaoHoras: 2, ativo: true }]);
      const result = await service.listSlaConfigs(null);
      expect(mockSlaRepo.find).toHaveBeenCalledWith({ where: { tenantId: IsNull() } });
      expect(result.find((c) => c.categoria === TicketCategory.TECNICO)?.tempoRespostaHoras).toBe(1);
      expect(result.find((c) => c.categoria === TicketCategory.OUTRO)?.tempoRespostaHoras).toBe(8); // fábrica
    });

    // Gate Final Enterprise Gold — achado real sob execução HTTP (não capturado
    // por mock de unit test): TypeORM's find()/findOne() nunca traduz um
    // literal `null` num `where` pra "IS NULL" — lança TypeORMError em runtime
    // contra o Postgres real. Precisa de IsNull() explícito. Este teste trava
    // a forma exata da chamada pra nunca regredir pro literal null de novo.
    it('nunca usa tenantId literal `null` num where — sempre IsNull() (regressão de bug real em produção)', async () => {
      mockSlaRepo.find.mockResolvedValue([]);
      await service.listSlaConfigs(null);
      const chamadas = mockSlaRepo.find.mock.calls;
      for (const [args] of chamadas) {
        expect(args.where.tenantId).not.toBeNull();
        expect(args.where.tenantId).toEqual(IsNull());
      }
    });

    it('escopo de franquia prioriza config própria sobre global e fábrica', async () => {
      mockSlaRepo.find
        .mockResolvedValueOnce([{ tenantId: 'tenant-A', categoria: TicketCategory.TECNICO, tempoRespostaHoras: 99, tempoResolucaoHoras: 99, ativo: true }])
        .mockResolvedValueOnce([{ tenantId: null, categoria: TicketCategory.TECNICO, tempoRespostaHoras: 50, tempoResolucaoHoras: 50, ativo: true }]);
      const result = await service.listSlaConfigs('tenant-A');
      expect(result.find((c) => c.categoria === TicketCategory.TECNICO)?.tempoRespostaHoras).toBe(99);
    });

    it('escopo de franquia sem config própria cai pra global', async () => {
      mockSlaRepo.find
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ tenantId: null, categoria: TicketCategory.FINANCEIRO, tempoRespostaHoras: 50, tempoResolucaoHoras: 50, ativo: true }]);
      const result = await service.listSlaConfigs('tenant-A');
      expect(result.find((c) => c.categoria === TicketCategory.FINANCEIRO)?.tempoRespostaHoras).toBe(50);
    });

    it('upsertSlaConfig salva com o escopo resolvido, nunca outro tenant', async () => {
      mockSlaRepo.findOne.mockResolvedValue(undefined);
      mockSlaRepo.save.mockImplementation(async (x) => ({ id: 'sla-1', ...x }));
      const result = await service.upsertSlaConfig('tenant-A', { categoria: TicketCategory.TECNICO, tempoRespostaHoras: 4, tempoResolucaoHoras: 24 }, FRANCHISE_A);
      expect(result.tenantId).toBe('tenant-A');
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SUPPORT_SLA_ATUALIZACAO_TECNICO' }));
    });

    it('upsertSlaConfig com escopo null (Matriz definindo padrão global) usa IsNull(), nunca literal null', async () => {
      mockSlaRepo.findOne.mockResolvedValue(undefined);
      mockSlaRepo.save.mockImplementation(async (x) => ({ id: 'sla-1', ...x }));
      await service.upsertSlaConfig(null, { categoria: TicketCategory.TECNICO, tempoRespostaHoras: 4, tempoResolucaoHoras: 24 }, ADMIN);
      expect(mockSlaRepo.findOne).toHaveBeenCalledWith({ where: { tenantId: IsNull(), categoria: TicketCategory.TECNICO } });
    });
  });

  describe('Equipes', () => {
    it('rejeita funcionário desligado (INATIVO)', async () => {
      mockHrEmployeeRepo.findOne.mockResolvedValue({ id: 'f1', tenantId: 'tenant-A', status: HrStatusFuncionario.INATIVO });
      await expect(service.upsertTeamMember('tenant-A', { funcionarioId: 'f1', area: SupportArea.TECNOLOGIA, disponivel: true }, FRANCHISE_A)).rejects.toThrow();
      expect(mockTeamRepo.save).not.toHaveBeenCalled();
    });

    it('bloqueia franquia escalando funcionário de outro tenant (tenant escape)', async () => {
      mockHrEmployeeRepo.findOne.mockResolvedValue({ id: 'f1', tenantId: 'tenant-B', status: HrStatusFuncionario.ATIVO });
      await expect(service.upsertTeamMember('tenant-A', { funcionarioId: 'f1', area: SupportArea.TECNOLOGIA, disponivel: true }, FRANCHISE_A)).rejects.toThrow();
      expect(mockTeamRepo.save).not.toHaveBeenCalled();
    });

    it('permite escalar funcionário ativo do próprio tenant', async () => {
      mockHrEmployeeRepo.findOne.mockResolvedValue({ id: 'f1', tenantId: 'tenant-A', status: HrStatusFuncionario.ATIVO });
      mockTeamRepo.findOne.mockResolvedValue(undefined);
      mockTeamRepo.save.mockImplementation(async (x) => ({ id: 'tm-1', ...x }));
      const result = await service.upsertTeamMember('tenant-A', { funcionarioId: 'f1', area: SupportArea.TECNOLOGIA, disponivel: true }, FRANCHISE_A);
      expect(result.tenantId).toBe('tenant-A');
    });

    it('Matriz pode escalar funcionário de qualquer tenant', async () => {
      mockHrEmployeeRepo.findOne.mockResolvedValue({ id: 'f1', tenantId: 'tenant-B', status: HrStatusFuncionario.ATIVO });
      mockTeamRepo.findOne.mockResolvedValue(undefined);
      mockTeamRepo.save.mockImplementation(async (x) => ({ id: 'tm-1', ...x }));
      const result = await service.upsertTeamMember(null, { funcionarioId: 'f1', area: SupportArea.TECNOLOGIA, disponivel: true }, ADMIN);
      expect(result.tenantId).toBe('tenant-B');
    });

    it('removeTeamMember bloqueia franquia removendo overlay de outro tenant', async () => {
      mockTeamRepo.findOne.mockResolvedValue({ id: 'tm-1', tenantId: 'tenant-B' });
      await expect(service.removeTeamMember('f1', FRANCHISE_A)).rejects.toThrow();
      expect(mockTeamRepo.delete).not.toHaveBeenCalled();
    });
  });

  describe('Base de Conhecimento', () => {
    it('updateKnowledgeArticle bloqueia franquia editando artigo de outro tenant', async () => {
      mockArticleRepo.findOne.mockResolvedValue({ id: 'a1', tenantId: 'tenant-B' });
      await expect(service.updateKnowledgeArticle('a1', { titulo: 'x' }, FRANCHISE_A)).rejects.toThrow();
      expect(mockArticleRepo.update).not.toHaveBeenCalled();
    });

    it('updateKnowledgeArticle bloqueia franquia editando artigo GLOBAL', async () => {
      mockArticleRepo.findOne.mockResolvedValue({ id: 'a1', tenantId: null });
      await expect(service.updateKnowledgeArticle('a1', { titulo: 'x' }, FRANCHISE_A)).rejects.toThrow();
    });

    it('createKnowledgeArticle grava auditoria real', async () => {
      mockArticleRepo.save.mockImplementation(async (x) => ({ id: 'a1', ...x }));
      await service.createKnowledgeArticle('tenant-A', { titulo: 'Como resetar senha', categoria: KnowledgeCategoria.APLICATIVO, conteudo: 'x' }, 'autor@x.com', FRANCHISE_A);
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SUPPORT_BASE_CONHECIMENTO_CRIACAO', tenantId: 'tenant-A' }));
    });

    it('removeKnowledgeArticle permite Matriz remover artigo de qualquer tenant', async () => {
      mockArticleRepo.findOne.mockResolvedValue({ id: 'a1', tenantId: 'tenant-B' });
      await service.removeKnowledgeArticle('a1', ADMIN);
      expect(mockArticleRepo.delete).toHaveBeenCalledWith('a1');
    });
  });

  describe('FAQ', () => {
    it('updateFaqItem bloqueia franquia editando pergunta de outro tenant', async () => {
      mockFaqRepo.findOne.mockResolvedValue({ id: 'f1', tenantId: 'tenant-B' });
      await expect(service.updateFaqItem('f1', { pergunta: 'x' }, FRANCHISE_A)).rejects.toThrow();
    });

    it('swapFaqOrder troca a ordem atomicamente dentro de uma transação', async () => {
      mockTxFaqRepo.findOne
        .mockResolvedValueOnce({ id: 'f1', tenantId: 'tenant-A', ordem: 0 })
        .mockResolvedValueOnce({ id: 'f2', tenantId: 'tenant-A', ordem: 1 });
      await service.swapFaqOrder('f1', 'f2', FRANCHISE_A);
      expect(mockDataSource.transaction).toHaveBeenCalledTimes(1);
      expect(mockTxFaqRepo.update).toHaveBeenCalledWith('f1', { ordem: 1 });
      expect(mockTxFaqRepo.update).toHaveBeenCalledWith('f2', { ordem: 0 });
    });

    it('swapFaqOrder bloqueia franquia trocando ordem de pergunta de outro tenant (tenant escape)', async () => {
      mockTxFaqRepo.findOne
        .mockResolvedValueOnce({ id: 'f1', tenantId: 'tenant-B', ordem: 0 })
        .mockResolvedValueOnce({ id: 'f2', tenantId: 'tenant-B', ordem: 1 });
      await expect(service.swapFaqOrder('f1', 'f2', FRANCHISE_A)).rejects.toThrow();
      expect(mockTxFaqRepo.update).not.toHaveBeenCalled();
    });
  });
});
