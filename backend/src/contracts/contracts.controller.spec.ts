import { Test, TestingModule } from '@nestjs/testing';
import { ContractsController } from './contracts.controller';
import { ContractsService } from './contracts.service';
import { ContractStatus } from './entities/contract.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  findAll: jest.fn(),
  checkExpiring: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  sign: jest.fn(),
  renew: jest.fn(),
  updateStatus: jest.fn(),
  remove: jest.fn(),
};

describe('ContractsController', () => {
  let controller: ContractsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ContractsController],
      providers: [{ provide: ContractsService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<ContractsController>(ContractsController);
    jest.clearAllMocks();
  });

  it('findAll empacota os filtros em um único objeto', async () => {
    mockSvc.findAll.mockResolvedValue([{ id: 'ct1' }]);
    const result = await controller.findAll('t1', 'FRANQUIA', ContractStatus.ATIVO);
    expect(mockSvc.findAll).toHaveBeenCalledWith({ tenantId: 't1', contractType: 'FRANQUIA', status: ContractStatus.ATIVO });
    expect(result).toEqual({ success: true, data: [{ id: 'ct1' }] });
  });

  describe('expiring', () => {
    it('usa "days" quando informado', async () => {
      mockSvc.checkExpiring.mockResolvedValue([]);
      await controller.expiring('15', undefined);
      expect(mockSvc.checkExpiring).toHaveBeenCalledWith(15);
    });

    it('cai para "daysAhead" quando "days" não é informado', async () => {
      mockSvc.checkExpiring.mockResolvedValue([]);
      await controller.expiring(undefined, '45');
      expect(mockSvc.checkExpiring).toHaveBeenCalledWith(45);
    });

    it('usa 30 como padrão quando nenhum dos dois é informado', async () => {
      mockSvc.checkExpiring.mockResolvedValue([]);
      await controller.expiring(undefined, undefined);
      expect(mockSvc.checkExpiring).toHaveBeenCalledWith(30);
    });
  });

  it('findOne retorna o contrato encontrado', async () => {
    mockSvc.findOne.mockResolvedValue({ id: 'ct1' });
    await expect(controller.findOne('ct1')).resolves.toEqual({ success: true, data: { id: 'ct1' } });
  });

  it('create cria o contrato repassando o userId', async () => {
    const dto = { titulo: 'Contrato Franquia SP' } as any;
    mockSvc.create.mockResolvedValue({ id: 'ct1', ...dto });
    const result = await controller.create(dto, 'u1');
    expect(mockSvc.create).toHaveBeenCalledWith(dto, 'u1');
    expect(result).toEqual({ success: true, message: 'Contrato criado com sucesso', data: { id: 'ct1', ...dto } });
  });

  it('update atualiza o contrato', async () => {
    const dto = { contratadoNome: 'Renomeado' };
    mockSvc.update.mockResolvedValue({ id: 'ct1', ...dto });
    const result = await controller.update('ct1', dto, 'u1');
    expect(mockSvc.update).toHaveBeenCalledWith('ct1', dto, 'u1');
    expect(result).toEqual({ success: true, message: 'Contrato atualizado', data: { id: 'ct1', ...dto } });
  });

  it('sign registra a assinatura', async () => {
    mockSvc.sign.mockResolvedValue({ id: 'ct1', status: ContractStatus.ATIVO });
    const result = await controller.sign('ct1', 'u1');
    expect(mockSvc.sign).toHaveBeenCalledWith('ct1', 'u1');
    expect(result).toEqual({ success: true, message: 'Contrato assinado', data: { id: 'ct1', status: ContractStatus.ATIVO } });
  });

  it('renew converte expiresAt para Date antes de repassar', async () => {
    mockSvc.renew.mockResolvedValue({ id: 'ct2' });
    const result = await controller.renew('ct1', '2027-01-01', 'u1');
    expect(mockSvc.renew).toHaveBeenCalledWith('ct1', new Date('2027-01-01'), 'u1');
    expect(result).toEqual({ success: true, message: 'Contrato renovado', data: { id: 'ct2' } });
  });

  it('updateStatus atualiza o status do contrato', async () => {
    mockSvc.updateStatus.mockResolvedValue({ id: 'ct1', status: ContractStatus.CANCELADO });
    const result = await controller.updateStatus('ct1', ContractStatus.CANCELADO, 'u1');
    expect(mockSvc.updateStatus).toHaveBeenCalledWith('ct1', ContractStatus.CANCELADO, 'u1');
    expect(result).toEqual({ success: true, data: { id: 'ct1', status: ContractStatus.CANCELADO } });
  });

  it('remove exclui o contrato', async () => {
    mockSvc.remove.mockResolvedValue(undefined);
    const result = await controller.remove('ct1', 'u1');
    expect(mockSvc.remove).toHaveBeenCalledWith('ct1', 'u1');
    expect(result).toEqual({ success: true, message: 'Contrato removido' });
  });
});
