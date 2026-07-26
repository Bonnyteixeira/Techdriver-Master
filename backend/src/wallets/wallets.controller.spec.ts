import { Test, TestingModule } from '@nestjs/testing';
import { WalletsController } from './wallets.controller';
import { WalletsService } from './wallets.service';
import { TransactionType } from './entities/wallet-transaction.entity';

const mockWalletsService = {
  getBalance: jest.fn(),
  listTransactionsByTenant: jest.fn(),
  getStats: jest.fn(),
  getTransactions: jest.fn(),
  withdraw: jest.fn(),
};

describe('WalletsController', () => {
  let controller: WalletsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WalletsController],
      providers: [{ provide: WalletsService, useValue: mockWalletsService }],
    }).compile();

    controller = module.get<WalletsController>(WalletsController);
    jest.clearAllMocks();
  });

  describe('getBalance', () => {
    it('retorna o saldo do dono informado', async () => {
      mockWalletsService.getBalance.mockResolvedValue({ balance: 150.5 });

      const result = await controller.getBalance('owner-1');

      expect(mockWalletsService.getBalance).toHaveBeenCalledWith('owner-1');
      expect(result).toEqual({ success: true, data: { balance: 150.5 } });
    });
  });

  describe('getTransactionsByTenant', () => {
    it('repassa tenantId, tipo e paginação numérica', async () => {
      mockWalletsService.listTransactionsByTenant.mockResolvedValue({ data: [{ id: 'tx1' }], total: 1 });

      const result = await controller.getTransactionsByTenant('t1', TransactionType.CREDITO, 2 as any, 10 as any);

      expect(mockWalletsService.listTransactionsByTenant).toHaveBeenCalledWith('t1', TransactionType.CREDITO, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'tx1' }], total: 1 });
    });
  });

  describe('getStats', () => {
    it('retorna indicadores de fluxo de caixa envelopados', async () => {
      mockWalletsService.getStats.mockResolvedValue({ entradas: 100, saidas: 40 });

      const result = await controller.getStats('t1');

      expect(mockWalletsService.getStats).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { entradas: 100, saidas: 40 } });
    });
  });

  describe('getTransactions', () => {
    it('retorna o extrato de uma carteira específica', async () => {
      mockWalletsService.getTransactions.mockResolvedValue({ data: [{ id: 'tx1' }], total: 1 });

      const result = await controller.getTransactions('wallet-1', 1 as any, 20 as any);

      expect(mockWalletsService.getTransactions).toHaveBeenCalledWith('wallet-1', 1, 20);
      expect(result).toEqual({ success: true, data: [{ id: 'tx1' }], total: 1 });
    });
  });

  describe('withdraw', () => {
    it('solicita o saque repassando o tenantId do usuário atual', async () => {
      const dto = { ownerId: 'owner-1', valor: 200 } as any;
      mockWalletsService.withdraw.mockResolvedValue({ id: 'wd1', status: 'PENDENTE' });

      const result = await controller.withdraw(dto, 't1');

      expect(mockWalletsService.withdraw).toHaveBeenCalledWith(dto, 't1');
      expect(result).toEqual({
        success: true,
        message: 'Saque solicitado com sucesso',
        data: { id: 'wd1', status: 'PENDENTE' },
      });
    });

    it('usa "global" quando o usuário atual não tem tenantId (ex.: MASTER_ADMIN)', async () => {
      const dto = { ownerId: 'owner-1', valor: 200 } as any;
      mockWalletsService.withdraw.mockResolvedValue({ id: 'wd1', status: 'PENDENTE' });

      await controller.withdraw(dto, undefined as any);

      expect(mockWalletsService.withdraw).toHaveBeenCalledWith(dto, 'global');
    });
  });
});
