import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CuponsVinculadosService } from './cupons-vinculados.service';
import { CupomVinculado } from './entities/cupom-vinculado.entity';
import { CuponsService } from '../cupons/cupons.service';
import { PassageirosService } from './passageiros.service';
import { Role } from '../roles/roles.enum';

const fa = { role: Role.TENANT_ADMIN, tenantId: 'tenant-1', sub: 'u1' } as any;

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
    mockCuponsService.findOne.mockResolvedValue({ id: 'c1', tenantId: 'tenant-1', codigo: 'DESC10', tipoDesconto: 'PERCENTUAL', valorDesconto: 10, validoAte: null });
    const dto = { passageiroId: 'p1', cupomId: 'c1' };
    mockRepo.create.mockImplementation((d) => d);
    mockRepo.save.mockResolvedValue({ id: 'vinc-1', ...dto, tenantId: 'tenant-1', status: 'DISPONIVEL' });

    const result = await service.vincular(dto, fa);

    expect(mockPassageirosService.findOne).toHaveBeenCalledWith('p1', fa);
    expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1' }));
    expect(result.codigo).toBe('DESC10');
  });

  // P-08: cupom de outra franquia (não-rede) não pode ser vinculado.
  it('vincular() rejeita cupom de outro tenant', async () => {
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-1' });
    mockCuponsService.findOne.mockResolvedValue({ id: 'c9', tenantId: 'tenant-OUTRO' });
    await expect(service.vincular({ passageiroId: 'p1', cupomId: 'c9' }, fa)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('listPorPassageiro() resolve nome/valor do cupom via lookup', async () => {
    mockPassageirosService.findOne.mockResolvedValue({ id: 'p1', tenantId: 'tenant-1' });
    mockRepo.find.mockResolvedValue([{ id: 'vinc-1', passageiroId: 'p1', cupomId: 'c1', status: 'DISPONIVEL' }]);
    mockCuponsService.findOne.mockResolvedValue({ id: 'c1', codigo: 'DESC10', tipoDesconto: 'VALOR_FIXO', valorDesconto: 15, validoAte: null });

    const result = await service.listPorPassageiro('p1', fa);

    expect(mockPassageirosService.findOne).toHaveBeenCalledWith('p1', fa);
    expect(result[0].codigo).toBe('DESC10');
    expect(result[0].valor).toBe(15);
  });

  it('remover() lança NotFoundException quando o vínculo não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.remover('x', fa)).rejects.toThrow(NotFoundException);
    expect(mockRepo.delete).not.toHaveBeenCalled();
  });

  // P-08: remoção cross-tenant bloqueada.
  it('remover() rejeita vínculo de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v9', tenantId: 'tenant-OUTRO' });
    await expect(service.remover('v9', fa)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.delete).not.toHaveBeenCalled();
  });
});
