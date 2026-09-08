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

  const master = { role: 'MASTER_ADMIN' as any, sub: 'admin1' };
  const franquiaA = { role: 'TENANT_ADMIN' as any, sub: 'u-a', tenantId: 'tenant-a' };

  const T1 = '11111111-1111-4111-8111-111111111111';
  const T_OUTRO = '22222222-2222-4222-8222-222222222222';

  it('findAll empacota os filtros em um único objeto (Matriz escolhe o tenant)', async () => {
    mockSvc.findAll.mockResolvedValue([{ id: 'ct1' }]);
    const result = await controller.findAll(master, T1, 'FRANQUIA', ContractStatus.ATIVO);
    expect(mockSvc.findAll).toHaveBeenCalledWith({ tenantId: T1, contractType: 'FRANQUIA', status: ContractStatus.ATIVO });
    expect(result).toEqual({ success: true, data: [{ id: 'ct1' }] });
  });

  it('findAll trava a franquia no próprio tenant mesmo se ela pedir outro', async () => {
    mockSvc.findAll.mockResolvedValue([]);
    await controller.findAll(franquiaA, T_OUTRO, undefined, undefined);
    expect(mockSvc.findAll).toHaveBeenCalledWith({ tenantId: 'tenant-a', contractType: undefined, status: undefined });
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
    mockSvc.findOne.mockResolvedValue({ id: 'ct1', tenantId: 'tenant-a' });
    await expect(controller.findOne('ct1', master)).resolves.toEqual({ success: true, data: { id: 'ct1', tenantId: 'tenant-a' } });
  });

  it('findOne bloqueia franquia acessando contrato de outro tenant (IDOR)', async () => {
    mockSvc.findOne.mockResolvedValue({ id: 'ct1', tenantId: 'tenant-outro' });
    await expect(controller.findOne('ct1', franquiaA)).rejects.toThrow('Acesso negado a recurso de outra operação (tenant)');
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
