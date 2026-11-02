import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { DriverDocumentsService } from './driver-documents.service';
import { DriverDocument, DriverDocumentStatus } from './entities/driver-document.entity';
import { Motorista, MotoristaSatus } from './entities/motorista.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MotoristasService } from './motoristas.service';
import { DriverDocumentTypesService } from './driver-document-types.service';
import { NotificationsService } from '../notifications/notifications.service';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn() };
const mockMotoristasRepo = { update: jest.fn() };
const mockAuditLogs = { log: jest.fn() };
const mockMotoristas = { findOne: jest.fn() };
const mockTipos = { findOne: jest.fn() };
const mockNotifications = { create: jest.fn(), notifyWithPush: jest.fn() };

describe('DriverDocumentsService', () => {
  let service: DriverDocumentsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DriverDocumentsService,
        { provide: getRepositoryToken(DriverDocument), useValue: mockRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: AuditLogsService, useValue: mockAuditLogs },
        { provide: MotoristasService, useValue: mockMotoristas },
        { provide: DriverDocumentTypesService, useValue: mockTipos },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get(DriverDocumentsService);
    jest.clearAllMocks();
    mockNotifications.notifyWithPush.mockResolvedValue(undefined);
    mockTipos.findOne.mockResolvedValue({ id: 't1', nome: 'CNH' });
    mockMotoristas.findOne.mockResolvedValue({ id: 'm1', name: 'João', tenantId: 'tenant-1', status: MotoristaSatus.EM_ANALISE, userId: null });
  });

  const requester = { sub: 'u1', role: 'TENANT_ADMIN', tenantId: 'tenant-1' } as any;

  it('create() resolve tenantId a partir do motorista e audita', async () => {
    mockMotoristas.findOne.mockResolvedValue({ id: 'm1', tenantId: 'tenant-1', name: 'João' });
    mockTipos.findOne.mockResolvedValue({ id: 't1', nome: 'CNH', tenantId: 'tenant-1' });
    const dto = { motoristaId: 'm1', tipoDocumentoId: 't1' } as any;
    mockRepo.create.mockReturnValue({ ...dto, tenantId: 'tenant-1', status: DriverDocumentStatus.PENDENTE });
    mockRepo.save.mockResolvedValue({ id: 'doc-1', ...dto, tenantId: 'tenant-1', status: DriverDocumentStatus.PENDENTE });

    const result = await service.create(dto, requester);

    expect(mockMotoristas.findOne).toHaveBeenCalledWith('m1', requester); // M-14: valida tenant
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', status: DriverDocumentStatus.PENDENTE }));
    expect(mockAuditLogs.log).toHaveBeenCalled();
    expect(result.id).toBe('doc-1');
  });

  it('create() rejeita tipo de documento de outro tenant', async () => {
    mockMotoristas.findOne.mockResolvedValue({ id: 'm1', tenantId: 'tenant-1', name: 'João' });
    mockTipos.findOne.mockResolvedValue({ id: 't9', nome: 'CNH', tenantId: 'tenant-OUTRO' });
    await expect(service.create({ motoristaId: 'm1', tipoDocumentoId: 't9' } as any, requester)).rejects.toThrow();
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('decidir() aprova documento e audita com o motivo', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'doc-1', tenantId: 'tenant-1', motoristaId: 'm1' });
    mockMotoristas.findOne.mockResolvedValue({ id: 'm1', name: 'João', tenantId: 'tenant-1' });

    await service.decidir('doc-1', 'APROVADO', undefined, requester);

    expect(mockMotoristas.findOne).toHaveBeenCalledWith('m1', requester); // M-14
    expect(mockRepo.update).toHaveBeenCalledWith('doc-1', { status: 'APROVADO', motivoReprovacao: null });
    expect(mockAuditLogs.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'APROVACAO' }));
  });

  it('findOne() lança NotFoundException quando não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('solicitarReenvio() reprova com mensagem padrão', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'doc-1', tenantId: 'tenant-1', motoristaId: 'm1' });
    mockMotoristas.findOne.mockResolvedValue({ id: 'm1', name: 'João', tenantId: 'tenant-1' });

    await service.solicitarReenvio('doc-1', requester);

    expect(mockRepo.update).toHaveBeenCalledWith('doc-1', { status: 'REPROVADO', motivoReprovacao: 'Reenvio solicitado — verifique a legibilidade do arquivo.' });
  });

  // PUSH-06 (RN-070): antes só NotificationsService.create (in-app).
  it.each([
    ['APROVADO', 'Documento aprovado: CNH'],
    ['REPROVADO', 'Documento reprovado: CNH'],
  ] as const)('PUSH-06 — decidir(%s) notifica o motorista por push', async (status, titulo) => {
    mockRepo.findOne.mockResolvedValue({ id: 'doc-1', tenantId: 'tenant-1', motoristaId: 'm1' });
    mockMotoristas.findOne.mockResolvedValue({ id: 'm1', name: 'João', tenantId: 'tenant-1', status: MotoristaSatus.ATIVO, userId: 'user-m1' });

    await service.decidir('doc-1', status, status === 'REPROVADO' ? 'Ilegível' : undefined, requester);

    expect(mockNotifications.notifyWithPush).toHaveBeenCalledWith('user-m1', 'tenant-1', titulo, expect.any(String), 'doc-1', 'driver_document');
    expect(mockNotifications.create).not.toHaveBeenCalled();
  });
});
