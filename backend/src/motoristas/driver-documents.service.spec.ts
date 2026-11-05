import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { DriverDocumentsService, marcoDeVencimento } from './driver-documents.service';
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

// RN-071 — vencimento de documentos: marcos 30/7/1/0, push único por marco,
// suspensão no vencimento de obrigatório e reenvio reabrindo a análise.
describe('RN-071 — vencimento de documentos', () => {
  const hoje = new Date('2026-11-03T12:00:00Z');

  it.each([
    ['2026-12-10', null],
    ['2026-12-03', 30],
    ['2026-11-10', 7],
    ['2026-11-09', 7],
    ['2026-11-04', 1],
    ['2026-11-03', 0],
    ['2026-10-01', 0],
  ])('marcoDeVencimento(%s) = %s', (validade, esperado) => {
    expect(marcoDeVencimento(validade, hoje)).toBe(esperado);
  });

  let service: DriverDocumentsService;
  const repo = { query: jest.fn(), update: jest.fn(), findOne: jest.fn(), create: jest.fn((x) => x), save: jest.fn() };
  const motoristasRepo = { findOne: jest.fn(), update: jest.fn() };
  const motoristas = { suspenderPorDocumentoVencido: jest.fn() };
  const tipos = { findOne: jest.fn() };
  const notifications = { notifyWithPush: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        DriverDocumentsService,
        { provide: getRepositoryToken(DriverDocument), useValue: repo },
        { provide: getRepositoryToken(Motorista), useValue: motoristasRepo },
        { provide: AuditLogsService, useValue: { log: jest.fn() } },
        { provide: MotoristasService, useValue: motoristas },
        { provide: DriverDocumentTypesService, useValue: tipos },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();
    service = module.get(DriverDocumentsService);
    notifications.notifyWithPush.mockResolvedValue(undefined);
    motoristasRepo.findOne.mockResolvedValue({ id: 'm1', userId: 'user-m1', tenantId: 'tenant-1', status: MotoristaSatus.ATIVO });
    tipos.findOne.mockResolvedValue({ id: 't1', nome: 'CNH', obrigatorio: true });
  });

  const linha = (validade: string, aviso: number | null) => ({ id: 'doc-1', motorista_id: 'm1', tipo_documento_id: 't1', validade, aviso_vencimento_dias: aviso });

  it('avisa no marco de 7 dias uma vez (claim condicional) e não suspende', async () => {
    repo.query.mockResolvedValue([linha('2026-11-08', 30)]);
    repo.update.mockResolvedValue({ affected: 1 });
    const r = await service.processarVencimentos(hoje);
    expect(r).toEqual({ avisados: 1, suspensos: 0 });
    expect(repo.update).toHaveBeenCalledWith({ id: 'doc-1', avisoVencimentoDias: 30 }, { avisoVencimentoDias: 7 });
    expect(notifications.notifyWithPush).toHaveBeenCalledWith('user-m1', 'tenant-1', 'CNH vence em 7 dias', expect.stringContaining('08/11/2026'), 'doc-1', 'driver_document');
    expect(motoristas.suspenderPorDocumentoVencido).not.toHaveBeenCalled();
  });

  it('claim perdido (outra réplica avisou) não manda push', async () => {
    repo.query.mockResolvedValue([linha('2026-11-04', null)]);
    repo.update.mockResolvedValue({ affected: 0 });
    const r = await service.processarVencimentos(hoje);
    expect(r.avisados).toBe(0);
    expect(notifications.notifyWithPush).not.toHaveBeenCalled();
  });

  it('marco já avisado não repete o push', async () => {
    repo.query.mockResolvedValue([linha('2026-11-08', 7)]);
    await service.processarVencimentos(hoje);
    expect(repo.update).not.toHaveBeenCalled();
    expect(notifications.notifyWithPush).not.toHaveBeenCalled();
  });

  it('documento obrigatório vencido tira o motorista de operação', async () => {
    repo.query.mockResolvedValue([linha('2026-11-02', 1)]);
    repo.update.mockResolvedValue({ affected: 1 });
    motoristas.suspenderPorDocumentoVencido.mockResolvedValue(true);
    const r = await service.processarVencimentos(hoje);
    expect(r).toEqual({ avisados: 1, suspensos: 1 });
    expect(motoristas.suspenderPorDocumentoVencido).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1' }), 'Documento vencido: CNH');
    expect(notifications.notifyWithPush).toHaveBeenCalledWith('user-m1', 'tenant-1', 'Documento vencido: CNH', expect.stringContaining('voltar a receber corridas'), 'doc-1', 'driver_document');
  });

  it('documento opcional vencido avisa mas não suspende', async () => {
    tipos.findOne.mockResolvedValue({ id: 't1', nome: 'Curso', obrigatorio: false });
    repo.query.mockResolvedValue([linha('2026-11-01', null)]);
    repo.update.mockResolvedValue({ affected: 1 });
    await service.processarVencimentos(hoje);
    expect(motoristas.suspenderPorDocumentoVencido).not.toHaveBeenCalled();
    expect(notifications.notifyWithPush).toHaveBeenCalled();
  });

  it('reenvio pelo motorista reabre a análise (DOCUMENTACAO_PENDENTE/AGUARDANDO_CORRECAO → EM_ANALISE)', async () => {
    motoristasRepo.findOne.mockResolvedValue({ id: 'm1', tenantId: 'tenant-1', name: 'João', status: MotoristaSatus.DOCUMENTACAO_PENDENTE });
    tipos.findOne.mockResolvedValue({ id: 't1', nome: 'CNH', tenantId: 'tenant-1', ativo: true, permitirReenvio: true });
    repo.findOne.mockResolvedValue({ id: 'doc-velho' });
    repo.save.mockResolvedValue({ id: 'doc-novo' });
    await service.enviarMeu('user-m1', { tipoDocumentoId: 't1', arquivoBase64: 'x', arquivoNome: 'cnh.pdf' } as any);
    expect(motoristasRepo.update).toHaveBeenCalledWith(
      { id: 'm1', status: expect.objectContaining({ _value: [MotoristaSatus.DOCUMENTACAO_PENDENTE, MotoristaSatus.AGUARDANDO_CORRECAO] }) },
      { status: MotoristaSatus.EM_ANALISE },
    );
  });
});
