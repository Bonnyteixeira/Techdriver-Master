import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { CuponsVinculadosService } from './cupons-vinculados.service';
import { CupomVinculado } from './entities/cupom-vinculado.entity';
import { CuponsService } from '../cupons/cupons.service';
import { PassageirosService } from './passageiros.service';

const mockRepo = { find: jest.fn(), create: jest.fn(), save: jest.fn(), findOne: jest.fn(), delete: jest.fn() };
const mockCuponsService = { findOne: jest.fn() };
const mockPassageirosService = { findOne: jest.fn() };

describe('CuponsVinculadosService', () => {
  let service: CuponsVinculadosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CuponsVinculadosService,
        { provide: getRepositoryToken(CupomVinculado), useValue: mockRepo },
        { provide: CuponsService, useValue: mockCuponsService },
        { provide: PassageirosService, useValue: mockPassageirosService },
      ],
    }).compile();

    service = module.get(CuponsVinculadosService);
    jest.clearAllMocks();
  });

  it('vincular() resolve o tenantId a partir do passageiro e valida que o cupom existe', async () => {
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-1' });
    mockCuponsService.findOne.mockResolvedValue({ id: 'c1', codigo: 'DESC10', tipoDesconto: 'PERCENTUAL', valorDesconto: 10, validoAte: null });
    const dto = { passageiroId: 'p1', cupomId: 'c1' };
    mockRepo.create.mockReturnValue({ ...dto, tenantId: 'tenant-1' });
    mockRepo.save.mockResolvedValue({ id: 'vinc-1', ...dto, tenantId: 'tenant-1', status: 'DISPONIVEL' });

    const result = await service.vincular(dto);

    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1' }));
    expect(result.codigo).toBe('DESC10');
  });

  it('listPorPassageiro() resolve nome/valor do cupom via lookup', async () => {
    mockRepo.find.mockResolvedValue([{ id: 'vinc-1', passageiroId: 'p1', cupomId: 'c1', status: 'DISPONIVEL' }]);
    mockCuponsService.findOne.mockResolvedValue({ id: 'c1', codigo: 'DESC10', tipoDesconto: 'VALOR_FIXO', valorDesconto: 15, validoAte: null });

    const result = await service.listPorPassageiro('p1');

    expect(result[0].codigo).toBe('DESC10');
    expect(result[0].valor).toBe(15);
  });

  it('remover() lança NotFoundException quando o vínculo não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.remover('x')).rejects.toThrow(NotFoundException);
    expect(mockRepo.delete).not.toHaveBeenCalled();
  });
});
