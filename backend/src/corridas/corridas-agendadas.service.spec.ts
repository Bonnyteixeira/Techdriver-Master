import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { CorridaAgendada, StatusAgendamento } from './entities/corrida-agendada.entity';
import { CorridasService } from './corridas.service';
import { PagamentoMetodo } from './entities/corrida.entity';
import { PassageirosService } from '../passageiros/passageiros.service';
import { MotoristasService } from '../motoristas/motoristas.service';

const qbMock: any = { where: jest.fn(), andWhere: jest.fn(), getMany: jest.fn() };
Object.values(qbMock).forEach((fn: any) => { if (typeof fn === 'function') fn.mockReturnValue(qbMock); });

const mockRepo = {
  find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue(qbMock),
};
const mockCorridasService = { create: jest.fn() };
const mockPassageirosService = { findOne: jest.fn() };
const mockMotoristasService = { findOne: jest.fn() };

describe('CorridasAgendadasService', () => {
  let service: CorridasAgendadasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CorridasAgendadasService,
        { provide: getRepositoryToken(CorridaAgendada), useValue: mockRepo },
        { provide: CorridasService, useValue: mockCorridasService },
        { provide: PassageirosService, useValue: mockPassageirosService },
        { provide: MotoristasService, useValue: mockMotoristasService },
      ],
    }).compile();

    service = module.get(CorridasAgendadasService);
    jest.clearAllMocks();
    mockRepo.createQueryBuilder.mockReturnValue(qbMock);
    Object.values(qbMock).forEach((fn: any) => { if (typeof fn === 'function') fn.mockReturnValue(qbMock); });
  });

  it('create() persiste com categoria/motoristaId nulos quando omitidos', async () => {
    const dto = { tenantId: 't1', passageiroId: 'p1', data: '2026-01-01', hora: '08:00', origem: 'A', destino: 'B' } as any;
    mockRepo.create.mockReturnValue({ ...dto, categoria: null, motoristaId: null });
    mockRepo.save.mockResolvedValue({ id: 'ag-1', ...dto, categoria: null, motoristaId: null });

    const result = await service.create(dto);

    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ categoria: null, motoristaId: null }));
    expect(result.id).toBe('ag-1');
  });

  it('cancel() marca status CANCELADA', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'ag-1', status: StatusAgendamento.AGENDADA });
    await service.cancel('ag-1');
    expect(mockRepo.update).toHaveBeenCalledWith('ag-1', { status: StatusAgendamento.CANCELADA });
  });

  it('dispatch() cria a Corrida real e vincula corridaId/EM_EXECUCAO', async () => {
    const agendada = { id: 'ag-1', tenantId: 't1', passageiroId: 'p1', origem: 'Rua A', destino: 'Rua B' } as CorridaAgendada;
    mockCorridasService.create.mockResolvedValue({ id: 'corrida-1' });

    await service.dispatch(agendada);

    expect(mockCorridasService.create).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 't1', passageiroId: 'p1', origemEndereco: 'Rua A', destinoEndereco: 'Rua B', pagamentoMetodo: PagamentoMetodo.DINHEIRO,
    }));
    expect(mockRepo.update).toHaveBeenCalledWith('ag-1', { status: StatusAgendamento.EM_EXECUCAO, corridaId: 'corrida-1' });
  });

  it('list() resolve nome do passageiro e do motorista via lookup', async () => {
    mockRepo.find.mockResolvedValue([{ id: 'ag-1', passageiroId: 'p1', motoristaId: 'm1' }]);
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', name: 'Maria' });
    mockMotoristasService.findOne.mockResolvedValue({ id: 'm1', name: 'João' });

    const result = await service.list('tenant-1');

    expect(result[0]).toEqual(expect.objectContaining({ passageiroNome: 'Maria', motoristaNome: 'João' }));
  });

  it('findVencidos() filtra por status pendente e horário já alcançado', async () => {
    qbMock.getMany.mockResolvedValue([]);
    await service.findVencidos();
    expect(qbMock.where).toHaveBeenCalledWith('a.status IN (:...status)', { status: [StatusAgendamento.AGENDADA, StatusAgendamento.CONFIRMADA] });
    expect(qbMock.andWhere).toHaveBeenCalled();
  });
});
