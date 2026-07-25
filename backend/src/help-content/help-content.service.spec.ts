import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException } from '@nestjs/common';
import { HelpContentService } from './help-content.service';
import { HelpContent } from './entities/help-content.entity';
import { HelpContentVersion } from './entities/help-content-version.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// TGHS — regra de negócio: só Matriz administra (checado nos Roles do
// controller); exclusão é sempre lógica (status), nunca DELETE físico —
// não existe método remove()/delete() neste service de propósito.

const mockQueryBuilder: any = {
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  addOrderBy: jest.fn().mockReturnThis(),
  getMany: jest.fn().mockResolvedValue([]),
};

const mockRepo = {
  createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

const mockVersionsRepo = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const mockAuditLogsService = { log: jest.fn() };

describe('HelpContentService — TGHS', () => {
  let service: HelpContentService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HelpContentService,
        { provide: getRepositoryToken(HelpContent), useValue: mockRepo },
        { provide: getRepositoryToken(HelpContentVersion), useValue: mockVersionsRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
      ],
    }).compile();

    service = module.get<HelpContentService>(HelpContentService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);
    mockQueryBuilder.andWhere.mockReturnThis();
    mockQueryBuilder.orderBy.mockReturnThis();
    mockQueryBuilder.addOrderBy.mockReturnThis();
    mockQueryBuilder.getMany.mockResolvedValue([]);
  });

  describe('create', () => {
    it('cria conteúdo novo e grava auditoria HELP_CONTENT_CRIACAO', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const dto = { codigo: 'preco_por_km', modulo: 'categorias', titulo: 'Preço por KM', descricao: 'x' } as any;
      const criado = { id: 'h-1', ...dto };
      mockRepo.create.mockReturnValue(criado);
      mockRepo.save.mockResolvedValue(criado);

      const result = await service.create(dto, 'user-1');

      expect(result).toEqual(criado);
      expect(mockAuditLogsService.log).toHaveBeenCalledWith({
        userId: 'user-1', action: 'HELP_CONTENT_CRIACAO', resource: 'help_content', resourceId: 'h-1',
      });
    });

    it('rejeita código duplicado (unicidade de helpKey)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'existing', codigo: 'preco_por_km' });
      await expect(service.create({ codigo: 'preco_por_km' } as any, 'user-1')).rejects.toThrow(ConflictException);
      expect(mockAuditLogsService.log).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('versiona a alteração com conteúdo anterior e novo, e grava auditoria HELP_CONTENT_EDICAO', async () => {
      const atual: HelpContent = {
        id: 'h-1', codigo: 'preco_por_km', modulo: 'categorias', subpagina: null as any, campo: 'preco_km',
        titulo: 'Título Antigo', descricao: 'Desc antiga', exemplo: null as any, impacto: null as any,
        boasPraticas: null as any, observacoes: null as any, status: 'ATIVO',
        createdAt: new Date(), updatedAt: new Date(),
      };
      mockRepo.findOne.mockResolvedValue(atual);
      mockRepo.save.mockImplementation((e: any) => Promise.resolve(e));
      mockVersionsRepo.create.mockImplementation((v: any) => v);
      mockVersionsRepo.save.mockResolvedValue({});

      await service.update('h-1', { titulo: 'Título Novo' } as any, 'user-1');

      expect(mockVersionsRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          helpContentId: 'h-1',
          userId: 'user-1',
          conteudoAnterior: expect.objectContaining({ titulo: 'Título Antigo' }),
          conteudoNovo: expect.objectContaining({ titulo: 'Título Novo' }),
        }),
      );
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'HELP_CONTENT_EDICAO', resourceId: 'h-1' }),
      );
    });
  });

  describe('setStatus — exclusão sempre lógica', () => {
    it('desativa (status=INATIVO) e grava auditoria HELP_CONTENT_DESATIVACAO, sem apagar a linha', async () => {
      const atual: HelpContent = {
        id: 'h-1', codigo: 'x', modulo: 'x', subpagina: null as any, campo: null as any,
        titulo: 't', descricao: 'd', exemplo: null as any, impacto: null as any,
        boasPraticas: null as any, observacoes: null as any, status: 'ATIVO',
        createdAt: new Date(), updatedAt: new Date(),
      };
      mockRepo.findOne.mockResolvedValue(atual);
      mockRepo.save.mockImplementation((e: any) => Promise.resolve(e));
      mockVersionsRepo.create.mockImplementation((v: any) => v);
      mockVersionsRepo.save.mockResolvedValue({});

      const resultado = await service.setStatus('h-1', 'INATIVO', 'user-1');

      expect(resultado.status).toBe('INATIVO');
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'HELP_CONTENT_DESATIVACAO' }),
      );
    });

    it('reativa (status=ATIVO) e grava auditoria HELP_CONTENT_ATIVACAO', async () => {
      const atual: HelpContent = {
        id: 'h-1', codigo: 'x', modulo: 'x', subpagina: null as any, campo: null as any,
        titulo: 't', descricao: 'd', exemplo: null as any, impacto: null as any,
        boasPraticas: null as any, observacoes: null as any, status: 'INATIVO',
        createdAt: new Date(), updatedAt: new Date(),
      };
      mockRepo.findOne.mockResolvedValue(atual);
      mockRepo.save.mockImplementation((e: any) => Promise.resolve(e));
      mockVersionsRepo.create.mockImplementation((v: any) => v);
      mockVersionsRepo.save.mockResolvedValue({});

      const resultado = await service.setStatus('h-1', 'ATIVO', 'user-1');

      expect(resultado.status).toBe('ATIVO');
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'HELP_CONTENT_ATIVACAO' }),
      );
    });

    it('não expõe nenhum método de exclusão física', () => {
      expect((service as any).remove).toBeUndefined();
      expect((service as any).delete).toBeUndefined();
    });
  });

  describe('findAll — pesquisa/filtros', () => {
    it('filtra por módulo, subpágina, campo, status e período', async () => {
      await service.findAll({ modulo: 'categorias', subpagina: 'nova', campo: 'preco', status: 'ATIVO', from: new Date(), to: new Date() });
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledTimes(6);
    });
  });

  describe('findVersions', () => {
    it('retorna o histórico ordenado do mais recente para o mais antigo', async () => {
      mockVersionsRepo.find.mockResolvedValue([{ id: 'v-2' }, { id: 'v-1' }]);
      const result = await service.findVersions('h-1');
      expect(mockVersionsRepo.find).toHaveBeenCalledWith({ where: { helpContentId: 'h-1' }, order: { createdAt: 'DESC' } });
      expect(result).toHaveLength(2);
    });
  });
});
