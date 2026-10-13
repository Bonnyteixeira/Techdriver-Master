import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { decodificarArquivoDocumento, DriverDocumentsService } from './driver-documents.service';
import { DriverDocument, DriverDocumentStatus } from './entities/driver-document.entity';
import { Motorista } from './entities/motorista.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MotoristasService } from './motoristas.service';
import { DriverDocumentTypesService } from './driver-document-types.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role } from '../roles/roles.enum';

// Documentos do motorista no painel: situação por tipo exigido + arquivo sob demanda.

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PDF = Buffer.from('%PDF-1.4\n%fake').toString('base64');
const tenantA = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'ua' };

const qb = { select: jest.fn().mockReturnThis(), addSelect: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), orderBy: jest.fn().mockReturnThis(), getRawAndEntities: jest.fn() };
const repo = { findOne: jest.fn(), createQueryBuilder: jest.fn(() => qb) };
const motoristas = { findOne: jest.fn() };
const tipos = { list: jest.fn(), findOne: jest.fn() };
const audit = { log: jest.fn() };

const tipo = (id: string, nome: string, extra: Record<string, unknown> = {}) => ({
  id, nome, descricao: null, obrigatorio: true, exigirFrenteVerso: false, controlarVencimento: false, ativo: true, ...extra,
});

describe('DriverDocumentsService — documentos no painel', () => {
  let service: DriverDocumentsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DriverDocumentsService,
        { provide: getRepositoryToken(DriverDocument), useValue: repo },
        { provide: getRepositoryToken(Motorista), useValue: {} },
        { provide: AuditLogsService, useValue: audit },
        { provide: MotoristasService, useValue: motoristas },
        { provide: DriverDocumentTypesService, useValue: tipos },
        { provide: NotificationsService, useValue: {} },
      ],
    }).compile();
    service = module.get(DriverDocumentsService);
    motoristas.findOne.mockResolvedValue({ id: 'm1', name: 'João', tenantId: 'tenant-A' });
  });

  it('situação: todo tipo ativo aparece, mesmo nunca enviado; desativado só se houver envio', async () => {
    tipos.list.mockResolvedValue([
      tipo('t-cnh', 'CNH'), tipo('t-antecedentes', 'Antecedentes'), tipo('t-velho', 'Documento antigo', { ativo: false }), tipo('t-inativo-vazio', 'Nunca usado', { ativo: false }),
    ]);
    const d = (id: string, tipoId: string, status: DriverDocumentStatus, em: string) => ({ id, tipoDocumentoId: tipoId, status, arquivoNome: `${id}.pdf`, motivoReprovacao: null, validade: null, createdAt: new Date(em), updatedAt: new Date(em) });
    qb.getRawAndEntities.mockResolvedValue({
      entities: [d('novo', 't-cnh', DriverDocumentStatus.PENDENTE, '2026-10-02'), d('velho', 't-cnh', DriverDocumentStatus.REPROVADO, '2026-09-01'), d('x', 't-velho', DriverDocumentStatus.APROVADO, '2026-01-01')],
      raw: [{ d_id: 'novo', tem_arquivo: true }, { d_id: 'velho', tem_arquivo: false }, { d_id: 'x', tem_arquivo: true }],
    });

    const r = await service.situacaoDoMotorista('m1', tenantA);
    expect(motoristas.findOne).toHaveBeenCalledWith('m1', tenantA);
    expect(tipos.list).toHaveBeenCalledWith('tenant-A');
    expect(r.map((i) => i.tipoDocumentoId)).toEqual(['t-cnh', 't-antecedentes', 't-velho']);
    expect(r[0].atual).toEqual(expect.objectContaining({ documentoId: 'novo', status: 'PENDENTE', temArquivo: true, decididoEm: null }));
    expect(r[0].anteriores).toEqual([expect.objectContaining({ documentoId: 'velho', temArquivo: false })]);
    expect(r[1].atual).toBeNull();
    expect(r[2].ativo).toBe(false);
    // o conteúdo dos arquivos nunca é selecionado na listagem
    expect(qb.select.mock.calls[0][0]).not.toContain('d.arquivoBase64');
  });

  it('situação de motorista de outra franquia → 403 (nada é consultado)', async () => {
    motoristas.findOne.mockRejectedValue(new ForbiddenException());
    await expect(service.situacaoDoMotorista('m-outro', tenantA)).rejects.toThrow(ForbiddenException);
    expect(tipos.list).not.toHaveBeenCalled();
  });

  it('arquivo: confere o acesso ao motorista dono ANTES de entregar e audita a visualização', async () => {
    repo.findOne.mockResolvedValue({ id: 'doc1', motoristaId: 'm1', tenantId: 'tenant-A', arquivoBase64: `data:image/png;base64,${PNG}`, arquivoNome: 'cnh.png' });
    const arq = await service.arquivoParaPainel('doc1', tenantA);
    expect(motoristas.findOne).toHaveBeenCalledWith('m1', tenantA);
    expect(arq.mime).toBe('image/png');
    expect(arq.nome).toBe('cnh.png');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'VISUALIZACAO_DOCUMENTO', resourceId: 'm1' }));

    motoristas.findOne.mockRejectedValue(new ForbiddenException());
    await expect(service.arquivoParaPainel('doc1', tenantA)).rejects.toThrow(ForbiddenException);
  });

  it('arquivo ausente → 404 com mensagem clara (sem quebrar)', async () => {
    repo.findOne.mockResolvedValue({ id: 'doc1', motoristaId: 'm1', tenantId: 'tenant-A', arquivoBase64: null, arquivoNome: null });
    await expect(service.arquivoParaPainel('doc1', tenantA)).rejects.toThrow(NotFoundException);
  });

  it('tipo servido vem dos bytes, não do prefixo declarado', () => {
    expect(decodificarArquivoDocumento(PDF, 'contrato.pdf').mime).toBe('application/pdf');
    expect(decodificarArquivoDocumento(`data:image/png;base64,${PDF}`, null)).toEqual(expect.objectContaining({ mime: 'application/pdf', nome: 'documento.pdf' }));
    const html = Buffer.from('<html><script>alert(1)</script>').toString('base64');
    expect(decodificarArquivoDocumento(`data:image/png;base64,${html}`, 'x.png').mime).toBe('application/octet-stream');
    // nome do arquivo no Content-Disposition: sem barra (caminho) nem quebra de linha (injeção de cabeçalho)
    expect(decodificarArquivoDocumento(PNG, '../../etc/pass\nwd.png').nome).not.toMatch(/[\\/\r\n]/);
  });
});
