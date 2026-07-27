import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { OcorrenciasService } from './ocorrencias.service';
import { Ocorrencia, TipoOcorrencia } from './entities/ocorrencia.entity';
import { CorridasService } from './corridas.service';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';

const mockRepo = { find: jest.fn(), create: jest.fn(), save: jest.fn(), findOne: jest.fn(), update: jest.fn() };
const mockCorridasService = { findOne: jest.fn() };
const mockMotoristasService = { findOne: jest.fn() };
const mockPassageirosService = { findOne: jest.fn() };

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
      ],
    }).compile();

    service = module.get(OcorrenciasService);
    jest.clearAllMocks();
  });

  it('create() resolve o tenantId a partir da corrida', async () => {
    mockCorridasService.findOne.mockResolvedValue({ id: 'corrida-1', tenantId: 'tenant-1' });
    const dto = { corridaId: 'corrida-1', tipo: TipoOcorrencia.RECLAMACAO, descricao: 'x' };
    mockRepo.create.mockReturnValue({ ...dto, tenantId: 'tenant-1', anexos: null });
    mockRepo.save.mockResolvedValue({ id: 'oc-1', ...dto, tenantId: 'tenant-1' });

    const result = await service.create(dto);

    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', anexos: null }));
    expect(result.id).toBe('oc-1');
  });

  it('list() resolve motorista/passageiro/código da corrida via lookup', async () => {
    mockRepo.find.mockResolvedValue([{ id: 'oc-1', corridaId: 'corrida-1', tenantId: 'tenant-1' }]);
    mockCorridasService.findOne.mockResolvedValue({ id: 'corrida-1', motoristaId: 'm1', passageiroId: 'p1' });
    mockMotoristasService.findOne.mockResolvedValue({ id: 'm1', name: 'João' });
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', name: 'Maria' });

    const result = await service.list('tenant-1');

    expect(result[0]).toEqual(expect.objectContaining({ motoristaNome: 'João', passageiroNome: 'Maria', corridaCodigo: expect.stringContaining('#') }));
  });

  it('updateStatus() atualiza e retorna a ocorrência', async () => {
    mockRepo.findOne.mockResolvedValueOnce({ id: 'oc-1' }).mockResolvedValueOnce({ id: 'oc-1', status: 'RESOLVIDA' });
    const result = await service.updateStatus('oc-1', 'RESOLVIDA' as any);
    expect(mockRepo.update).toHaveBeenCalledWith('oc-1', { status: 'RESOLVIDA' });
    expect(result.status).toBe('RESOLVIDA');
  });
});
