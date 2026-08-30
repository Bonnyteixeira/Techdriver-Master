import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { OcorrenciasService } from './ocorrencias.service';
import { Ocorrencia, TipoOcorrencia } from './entities/ocorrencia.entity';
import { CorridasService } from './corridas.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

const mockRepo = { find: jest.fn(), create: jest.fn(), save: jest.fn(), findOne: jest.fn(), update: jest.fn() };
const mockCorridasService = { findOne: jest.fn() };
const mockMotoristasService = { findOne: jest.fn() };
const mockPassageirosService = { findOne: jest.fn() };
const mockAudit = { log: jest.fn() };

const TA_A = { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u-a' };
const SUPPORT = { role: Role.SUPPORT_ADMIN, tenantId: undefined, sub: 'u-s' };

describe('OcorrenciasService', () => {
  let service: OcorrenciasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OcorrenciasService,
        { provide: getRepositoryToken(Ocorrencia), useValue: mockRepo },
        { provide: CorridasService, useValue: mockCorridasService },
        { provide: MotoristasService, useValue: mockMotoristasService },
        { provide: PassageirosService, useValue: mockPassageirosService },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get(OcorrenciasService);
    jest.clearAllMocks();
    mockRepo.create.mockImplementation((v: any) => v);
    mockRepo.save.mockImplementation(async (v: any) => ({ id: 'oc-1', ...v }));
  });

  it('create() resolve o tenantId a partir da corrida e audita', async () => {
    mockCorridasService.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-1' });
    const dto = { corridaId: 'corrida-1', tipo: TipoOcorrencia.RECLAMACAO, descricao: 'x' };
    const result = await service.create(dto as any, TA_A as any, '1.1.1.1');
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', anexos: null }));
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'OCCURRENCE_CREATED', tenantId: 'tenant-1' }));
    expect(result.id).toBe('oc-1');
  });

  // ─── C-02 ────────────────────────────────────────────────────────────────
  it('create() — 403 quando a corrida é de outro tenant, nada é gravado', async () => {
    mockCorridasService.findOne.mockResolvedValue({ id: 'corrida-b', tenantId: 'tenant-2' });
    const dto = { corridaId: 'corrida-b', tipo: TipoOcorrencia.COBRANCA_INDEVIDA, descricao: 'injetado' };
    await expect(service.create(dto as any, TA_A as any)).rejects.toBeInstanceOf(ForbiddenException);
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('create() — SUPPORT_ADMIN (Matriz) pode em qualquer tenant', async () => {
    mockCorridasService.findOne.mockResolvedValue({ id: 'corrida-b', tenantId: 'tenant-2' });
    const dto = { corridaId: 'corrida-b', tipo: TipoOcorrencia.RECLAMACAO, descricao: 'ok' };
    await service.create(dto as any, SUPPORT as any);
    expect(mockRepo.save).toHaveBeenCalled();
  });

  it('updateStatus() — 403 em ocorrência de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'oc-1', tenantId: 'tenant-2', status: 'ABERTA' });
    await expect(service.updateStatus('oc-1', 'ENCERRADA' as any, TA_A as any)).rejects.toBeInstanceOf(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('updateStatus() atualiza, audita old→new e retorna a ocorrência', async () => {
    mockRepo.findOne
      .mockResolvedValueOnce({ id: 'oc-1', tenantId: 'tenant-1', status: 'ABERTA' })
      .mockResolvedValueOnce({ id: 'oc-1', tenantId: 'tenant-1', status: 'RESOLVIDA' });
    const result = await service.updateStatus('oc-1', 'RESOLVIDA' as any, TA_A as any);
    expect(mockRepo.update).toHaveBeenCalledWith('oc-1', { status: 'RESOLVIDA' });
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'OCCURRENCE_STATUS_CHANGED', metadata: expect.objectContaining({ oldValue: 'ABERTA', newValue: 'RESOLVIDA' }),
    }));
    expect(result.status).toBe('RESOLVIDA');
  });

  it('list() resolve motorista/passageiro/código da corrida via lookup', async () => {
    mockRepo.find.mockResolvedValue([{ id: 'oc-1', corridaId: 'corrida-1', tenantId: 'tenant-1' }]);
    mockCorridasService.findOne.mockResolvedValue({ id: 'corrida-1', motoristaId: 'm1', passageiroId: 'p1' });
    mockMotoristasService.findOne.mockResolvedValue({ id: 'm1', name: 'João' });
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', name: 'Maria' });
    const result = await service.list('tenant-1');
    expect(result[0]).toEqual(expect.objectContaining({ motoristaNome: 'João', passageiroNome: 'Maria', corridaCodigo: expect.stringContaining('#') }));
  });
});
