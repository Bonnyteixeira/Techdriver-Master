import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, BadRequestException, ConflictException } from '@nestjs/common';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { CorridaAgendada, StatusAgendamento } from './entities/corrida-agendada.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { CorridasService } from './corridas.service';
import { PagamentoMetodo } from './entities/corrida.entity';
import { PassageirosService } from '../passageiros/passageiros.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { TenantsService } from '../tenants/tenants.service';
import { TenantStatus } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

const qbMock: any = { where: jest.fn(), andWhere: jest.fn(), getMany: jest.fn() };
Object.values(qbMock).forEach((fn: any) => { if (typeof fn === 'function') fn.mockReturnValue(qbMock); });

const mockRepo = {
  find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(qbMock),
};
// Missão Enterprise Gold (achado C2 — permitirAgendamento) — por padrão
// nenhum serviceOptionId é enviado nos testes pré-existentes, então este
// mock nunca é consultado por eles; só os novos testes de permitirAgendamento
// o configuram.
const mockCustomServicesRepo = { find: jest.fn().mockResolvedValue([]) };
const mockCorridasService = { create: jest.fn() };
const mockPassageirosService = { findOne: jest.fn() };
const mockMotoristasService = { findOne: jest.fn() };
const mockTenantsService = { findOne: jest.fn() };
const mockAudit = { log: jest.fn() };

const TA_A = { role: Role.TENANT_ADMIN, tenantId: 't1', sub: 'u-a' };
const MASTER = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: 'u-m' };

describe('CorridasAgendadasService', () => {
  let service: CorridasAgendadasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CorridasAgendadasService,
        { provide: getRepositoryToken(CorridaAgendada), useValue: mockRepo },
        { provide: getRepositoryToken(CustomService), useValue: mockCustomServicesRepo },
        { provide: CorridasService, useValue: mockCorridasService },
        { provide: PassageirosService, useValue: mockPassageirosService },
        { provide: MotoristasService, useValue: mockMotoristasService },
        { provide: TenantsService, useValue: mockTenantsService },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get(CorridasAgendadasService);
    jest.clearAllMocks();
    mockCustomServicesRepo.find.mockResolvedValue([]);
    mockRepo.createQueryBuilder.mockReturnValue(qbMock);
    Object.values(qbMock).forEach((fn: any) => { if (typeof fn === 'function') fn.mockReturnValue(qbMock); });
    // defaults "felizes"
    mockTenantsService.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.ATIVO });
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', tenantId: 't1', name: 'Maria' });
    mockMotoristasService.findOne.mockResolvedValue({ id: 'm1', tenantId: 't1', status: MotoristaSatus.ATIVO, name: 'João' });
    mockRepo.create.mockImplementation((v: any) => v);
    mockRepo.save.mockImplementation(async (v: any) => ({ id: 'ag-1', ...v }));
    mockRepo.update.mockResolvedValue({ affected: 1 });
  });

  // ─── C-01 ────────────────────────────────────────────────────────────────
  it('create() — franquia: tenantId do corpo é IGNORADO, usa o do JWT', async () => {
    const dto = { tenantId: 't2', passageiroId: 'p1', data: '2026-01-01', hora: '08:00', origem: 'A', destino: 'B' } as any;
    await service.create(dto, TA_A as any);
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't1' }));
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SCHEDULED_RIDE_CREATED', tenantId: 't1' }));
  });

  it('create() — passageiro de outro tenant é rejeitado (400)', async () => {
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p9', tenantId: 't2' });
    const dto = { tenantId: 't1', passageiroId: 'p9', data: '2026-01-01', hora: '08:00', origem: 'A', destino: 'B' } as any;
    await expect(service.create(dto, TA_A as any)).rejects.toBeInstanceOf(BadRequestException);
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('create() — motorista de outro tenant é rejeitado (400)', async () => {
    mockMotoristasService.findOne.mockResolvedValue({ id: 'm9', tenantId: 't2', status: MotoristaSatus.ATIVO });
    const dto = { tenantId: 't1', passageiroId: 'p1', motoristaId: 'm9', data: '2026-01-01', hora: '08:00', origem: 'A', destino: 'B' } as any;
    await expect(service.create(dto, TA_A as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('create() — tenant não-ATIVO é rejeitado (400)', async () => {
    mockTenantsService.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.SUSPENSO });
    const dto = { tenantId: 't1', passageiroId: 'p1', data: '2026-01-01', hora: '08:00', origem: 'A', destino: 'B' } as any;
    await expect(service.create(dto, TA_A as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('create() — MASTER escolhe o tenant pelo corpo', async () => {
    mockTenantsService.findOne.mockResolvedValue({ id: 't2', status: TenantStatus.ATIVO });
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', tenantId: 't2' });
    const dto = { tenantId: 't2', passageiroId: 'p1', data: '2026-01-01', hora: '08:00', origem: 'A', destino: 'B' } as any;
    await service.create(dto, MASTER as any);
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 't2' }));
  });

  // Missão Enterprise Gold (achado C2 — Regras Operacionais, permitirAgendamento)
  it('create() — rejeita anexar um serviço com permitirAgendamento=false', async () => {
    mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Exclusivo', config: { regras: { permitirAgendamento: false } } }]);
    const dto = { tenantId: 't1', passageiroId: 'p1', data: '2026-01-01', hora: '08:00', origem: 'A', destino: 'B', serviceOptionIds: ['srv-1'] } as any;
    await expect(service.create(dto, TA_A as any)).rejects.toBeInstanceOf(BadRequestException);
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('create() — aceita e persiste serviceOptionIds/observacao/anexos quando permitirAgendamento não está desligado', async () => {
    mockCustomServicesRepo.find.mockResolvedValue([{ id: 'srv-1', nome: 'Pet', config: { regras: {} } }]);
    const dto = {
      tenantId: 't1', passageiroId: 'p1', data: '2026-01-01', hora: '08:00', origem: 'A', destino: 'B',
      serviceOptionIds: ['srv-1'], observacao: 'Vou com o cachorro', anexos: ['foto.jpg'],
    } as any;
    await service.create(dto, TA_A as any);
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({
      serviceOptionIds: ['srv-1'], observacao: 'Vou com o cachorro', anexos: ['foto.jpg'],
    }));
  });

  it('update() — 403 em agendamento de outro tenant, nada é alterado', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'ag-1', tenantId: 't2', status: StatusAgendamento.AGENDADA });
    await expect(service.update('ag-1', { origem: 'HACK' } as any, TA_A as any)).rejects.toBeInstanceOf(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('update() — whitelist: tenantId/passageiroId no corpo são ignorados', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'ag-1', tenantId: 't1', status: StatusAgendamento.AGENDADA });
    await service.update('ag-1', { tenantId: 't2', passageiroId: 'pX', origem: 'Nova' } as any, TA_A as any);
    const patch = mockRepo.update.mock.calls[0][1];
    expect(patch).toEqual({ origem: 'Nova' });
  });

  it('cancel() — 403 cross-tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'ag-1', tenantId: 't2', status: StatusAgendamento.AGENDADA });
    await expect(service.cancel('ag-1', TA_A as any)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('cancel() — claim atômico por status (AGENDADA/CONFIRMADA) e audita', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'ag-1', tenantId: 't1', status: StatusAgendamento.AGENDADA });
    await service.cancel('ag-1', TA_A as any);
    expect(mockRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'ag-1' }),
      { status: StatusAgendamento.CANCELADA },
    );
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'SCHEDULED_RIDE_CANCELLED' }));
  });

  it('cancel() — RT: claim perdido (já EM_EXECUCAO pelo scheduler) → ConflictException, sem auditoria', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'ag-1', tenantId: 't1', status: StatusAgendamento.AGENDADA });
    mockRepo.update.mockResolvedValueOnce({ affected: 0 });
    await expect(service.cancel('ag-1', TA_A as any)).rejects.toBeInstanceOf(ConflictException);
    expect(mockAudit.log).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'SCHEDULED_RIDE_CANCELLED' }));
  });

  // ─── Scheduler ───────────────────────────────────────────────────────────
  it('dispatch() — claim atômico: se update não afeta linha, não cria corrida', async () => {
    mockRepo.update.mockResolvedValueOnce({ affected: 0 });
    await service.dispatch({ id: 'ag-1', tenantId: 't1', passageiroId: 'p1', origem: 'A', destino: 'B' } as CorridaAgendada);
    expect(mockCorridasService.create).not.toHaveBeenCalled();
  });

  it('dispatch() — cria a Corrida real e vincula corridaId', async () => {
    mockRepo.update
      .mockResolvedValueOnce({ affected: 1 })  // claim
      .mockResolvedValue({ affected: 1 });     // vincula corridaId
    mockCorridasService.create.mockResolvedValue({ id: 'corrida-1' });
    await service.dispatch({ id: 'ag-1', tenantId: 't1', passageiroId: 'p1', origem: 'Rua A', destino: 'Rua B' } as CorridaAgendada);
    expect(mockCorridasService.create).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 't1', passageiroId: 'p1', origemEndereco: 'Rua A', destinoEndereco: 'Rua B', pagamentoMetodo: PagamentoMetodo.DINHEIRO,
    }));
    expect(mockRepo.update).toHaveBeenCalledWith('ag-1', { corridaId: 'corrida-1' });
  });

  // Missão Enterprise Gold (achado C2 — permitirAgendamento) — os campos
  // capturados na criação do agendamento (serviceOptionIds/observacao/
  // anexos) chegam de verdade na Corrida real materializada pelo scheduler.
  it('dispatch() — repassa serviceOptionIds/observacao/anexos pra Corrida real', async () => {
    mockRepo.update.mockResolvedValueOnce({ affected: 1 }).mockResolvedValue({ affected: 1 });
    mockCorridasService.create.mockResolvedValue({ id: 'corrida-1' });
    await service.dispatch({
      id: 'ag-1', tenantId: 't1', passageiroId: 'p1', origem: 'Rua A', destino: 'Rua B',
      serviceOptionIds: ['srv-1'], observacao: 'Levando bagagem extra', anexos: ['nf.jpg'],
    } as CorridaAgendada);
    expect(mockCorridasService.create).toHaveBeenCalledWith(expect.objectContaining({
      serviceOptionIds: ['srv-1'], observacaoPassageiro: 'Levando bagagem extra', anexos: ['nf.jpg'],
    }));
  });

  it('dispatch() — tenant inativo na hora do disparo (transiente): devolve pra fila e propaga', async () => {
    mockRepo.update.mockResolvedValueOnce({ affected: 1 });
    mockTenantsService.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.SUSPENSO });
    await expect(service.dispatch({ id: 'ag-1', tenantId: 't1', passageiroId: 'p1', origem: 'A', destino: 'B' } as CorridaAgendada)).rejects.toBeInstanceOf(BadRequestException);
    expect(mockRepo.update).toHaveBeenCalledWith('ag-1', { status: StatusAgendamento.AGENDADA });
    expect(mockCorridasService.create).not.toHaveBeenCalled();
  });

  it('dispatch() — passageiro de outro tenant (permanente): CANCELA o agendamento, não fica em loop', async () => {
    mockRepo.update.mockResolvedValueOnce({ affected: 1 });
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', tenantId: 't2' });
    await service.dispatch({ id: 'ag-1', tenantId: 't1', passageiroId: 'p1', origem: 'A', destino: 'B' } as CorridaAgendada);
    expect(mockRepo.update).toHaveBeenCalledWith('ag-1', { status: StatusAgendamento.CANCELADA });
    expect(mockCorridasService.create).not.toHaveBeenCalled();
  });

  it('update() — status EM_EXECUCAO / FINALIZADA são rejeitados (geridos pelo sistema)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'ag-1', tenantId: 't1', status: StatusAgendamento.AGENDADA });
    await expect(service.update('ag-1', { status: StatusAgendamento.EM_EXECUCAO } as any, TA_A as any)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update('ag-1', { status: StatusAgendamento.FINALIZADA } as any, TA_A as any)).rejects.toBeInstanceOf(BadRequestException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('list() resolve nome do passageiro e do motorista via lookup', async () => {
    mockRepo.find.mockResolvedValue([{ id: 'ag-1', passageiroId: 'p1', motoristaId: 'm1' }]);
    const result = await service.list('tenant-1');
    expect(result[0]).toEqual(expect.objectContaining({ passageiroNome: 'Maria', motoristaNome: 'João' }));
  });

  it('findVencidos() filtra status pendente + horário alcançado + sem corrida vinculada', async () => {
    qbMock.getMany.mockResolvedValue([]);
    await service.findVencidos();
    expect(qbMock.where).toHaveBeenCalledWith('a.status IN (:...status)', { status: [StatusAgendamento.AGENDADA, StatusAgendamento.CONFIRMADA] });
    expect(qbMock.andWhere).toHaveBeenCalledWith('a.corrida_id IS NULL');
  });
});
