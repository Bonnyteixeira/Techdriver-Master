import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JuridicoDocumentosService } from './juridico-documentos.service';
import { JuridicoDocumento, TipoJuridicoDocumento } from './entities/juridico-documento.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockAuditLogs = { log: jest.fn() };

describe('JuridicoDocumentosService', () => {
  let service: JuridicoDocumentosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JuridicoDocumentosService,
        { provide: getRepositoryToken(JuridicoDocumento), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogs },
      ],
    }).compile();

    service = module.get<JuridicoDocumentosService>(JuridicoDocumentosService);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('filtra por tenantId e tipo quando informados', async () => {
      mockRepo.find.mockResolvedValue([]);
      await service.findAll('t1', TipoJuridicoDocumento.LICENCA);
      expect(mockRepo.find).toHaveBeenCalledWith({ where: { tenantId: 't1', tipo: TipoJuridicoDocumento.LICENCA }, order: { createdAt: 'DESC' }, take: 1000 });
    });

    // Achado real (Auditoria Enterprise Platinum, Fase 4): findAll() sem teto
    // estourou o statement_timeout do Postgres a 1M de linhas — regressão
    // permanente pro teto de segurança.
    it('limita o resultado a 1000 linhas (teto de segurança contra resultado ilimitado)', async () => {
      mockRepo.find.mockResolvedValue([]);
      await service.findAll();
      expect(mockRepo.find).toHaveBeenCalledWith(expect.objectContaining({ take: 1000 }));
    });
  });

  describe('findOne', () => {
    it('lança NotFoundException se não existir', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('cria registro comum e audita', async () => {
      const dto = { tenantId: 't1', tipo: TipoJuridicoDocumento.LICENCA, titulo: 'Alvará' } as any;
      const saved = { id: 'd1', ...dto };
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto, 'user-1');

      expect(result).toEqual(saved);
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'JURIDICO_LICENCA_CRIACAO', resourceId: 'd1' }));
    });

    it('ao criar TERMO ativo, desativa versões anteriores do mesmo tipoTermo', async () => {
      const anteriores = [
        { id: 'old-1', tenantId: 't1', tipo: TipoJuridicoDocumento.TERMO, ativo: true, metadata: { tipoTermo: 'LGPD' } },
        { id: 'old-2', tenantId: 't1', tipo: TipoJuridicoDocumento.TERMO, ativo: true, metadata: { tipoTermo: 'Termos de Uso' } },
      ];
      mockRepo.find.mockResolvedValue(anteriores);
      const dto = { tenantId: 't1', tipo: TipoJuridicoDocumento.TERMO, titulo: 'LGPD v2', ativo: true, metadata: { tipoTermo: 'LGPD' } } as any;
      const saved = { id: 'new-1', ...dto };
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);

      await service.create(dto, 'user-1');

      expect(mockRepo.update).toHaveBeenCalledWith('old-1', { ativo: false });
      expect(mockRepo.update).not.toHaveBeenCalledWith('old-2', { ativo: false });
    });

    it('não desativa versões anteriores se a nova já vier inativa', async () => {
      const dto = { tenantId: 't1', tipo: TipoJuridicoDocumento.TERMO, titulo: 'Rascunho', ativo: false, metadata: { tipoTermo: 'LGPD' } } as any;
      mockRepo.create.mockReturnValue({ id: 'new-1', ...dto });
      mockRepo.save.mockResolvedValue({ id: 'new-1', ...dto });

      await service.create(dto, 'user-1');

      expect(mockRepo.find).not.toHaveBeenCalled();
      expect(mockRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('atualiza e audita com o tipo do registro existente', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'd1', tenantId: 't1', tipo: TipoJuridicoDocumento.PROCURACAO })
        .mockResolvedValueOnce({ id: 'd1', tenantId: 't1', tipo: TipoJuridicoDocumento.PROCURACAO, titulo: 'Nova' });

      const result = await service.update('d1', { titulo: 'Nova' } as any, 'user-1');

      expect(mockRepo.update).toHaveBeenCalledWith('d1', { titulo: 'Nova' });
      expect(result.titulo).toBe('Nova');
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'JURIDICO_PROCURACAO_EDICAO' }));
    });
  });

  describe('remove', () => {
    it('exclui e audita', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'd1', tenantId: 't1', tipo: TipoJuridicoDocumento.DOCUMENTO });
      await service.remove('d1', 'user-1');
      expect(mockRepo.delete).toHaveBeenCalledWith('d1');
      expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'JURIDICO_DOCUMENTO_EXCLUSAO' }));
    });
  });
});
