import { Test, TestingModule } from '@nestjs/testing';
import { WalletsController } from './wallets.controller';
import { WalletsService } from './wallets.service';
import { TransactionType } from './entities/wallet-transaction.entity';
import { Role } from '../roles/roles.enum';

const requester = { tenantId: 't1', role: Role.TENANT_ADMIN };

const driver = { tenantId: 't1', role: Role.DRIVER, sub: 'driver-user-1' };

const mockWalletsService = {
  getBalance: jest.fn(),
  listTransactionsByTenant: jest.fn(),
  getStats: jest.fn(),
  getTransactions: jest.fn(),
  withdraw: jest.fn(),
  getMinhaCarteira: jest.fn(),
  getMinhasTransacoes: jest.fn(),
  atualizarPixKeyComoMotorista: jest.fn(),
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
    it('retorna o saldo do dono informado, escopado ao requester autenticado', async () => {
      mockWalletsService.getBalance.mockResolvedValue({ balance: 150.5 });

      const result = await controller.getBalance('owner-1', requester);

      expect(mockWalletsService.getBalance).toHaveBeenCalledWith('owner-1', requester);
      expect(result).toEqual({ success: true, data: { balance: 150.5 } });
    });
  });

  describe('getMinhaCarteira', () => {
    it('resolve o resumo da carteira do motorista logado', async () => {
      mockWalletsService.getMinhaCarteira.mockResolvedValue({ wallet: { balance: 200 } });

      const result = await controller.getMinhaCarteira(driver);

      expect(mockWalletsService.getMinhaCarteira).toHaveBeenCalledWith('driver-user-1');
      expect(result).toEqual({ success: true, data: { wallet: { balance: 200 } } });
    });
  });

  describe('getMinhasTransacoes', () => {
    it('resolve o extrato da carteira do motorista logado, paginado', async () => {
      mockWalletsService.getMinhasTransacoes.mockResolvedValue({ data: [{ id: 'tx1' }], meta: { total: 1 } });

      const result = await controller.getMinhasTransacoes(driver, 1 as any, 20 as any, undefined, undefined, undefined, undefined);

      expect(mockWalletsService.getMinhasTransacoes).toHaveBeenCalledWith(
        'driver-user-1', 1, 20, { periodo: undefined, dataInicial: undefined, dataFinal: undefined, type: undefined },
      );
      expect(result).toEqual({ success: true, data: [{ id: 'tx1' }], meta: { total: 1 } });
    });

    it('repassa período e tipo ao service', async () => {
      mockWalletsService.getMinhasTransacoes.mockResolvedValue({ data: [], meta: { total: 0 } });

      await controller.getMinhasTransacoes(driver, 1 as any, 20 as any, 'semana', undefined, undefined, TransactionType.SAQUE);

      expect(mockWalletsService.getMinhasTransacoes).toHaveBeenCalledWith(
        'driver-user-1', 1, 20, { periodo: 'semana', dataInicial: undefined, dataFinal: undefined, type: TransactionType.SAQUE },
      );
    });
  });

  describe('atualizarMinhaPixKey', () => {
    it('persiste a chave Pix da carteira do motorista logado', async () => {
      mockWalletsService.atualizarPixKeyComoMotorista.mockResolvedValue({ id: 'wallet-1', pixKey: 'chave@pix.com' });

      const result = await controller.atualizarMinhaPixKey(driver, { pixKey: 'chave@pix.com' });

      expect(mockWalletsService.atualizarPixKeyComoMotorista).toHaveBeenCalledWith('driver-user-1', 'chave@pix.com');
      expect(result).toEqual({ success: true, data: { id: 'wallet-1', pixKey: 'chave@pix.com' } });
    });
  });

  describe('getTransactionsByTenant', () => {
    it('repassa requester, tenantId, tipo e paginação numérica', async () => {
      mockWalletsService.listTransactionsByTenant.mockResolvedValue({ data: [{ id: 'tx1' }], total: 1 });

      const result = await controller.getTransactionsByTenant(requester, 't1', TransactionType.CREDITO, 2 as any, 10 as any);

      expect(mockWalletsService.listTransactionsByTenant).toHaveBeenCalledWith(requester, 't1', TransactionType.CREDITO, 2, 10);
      expect(result).toEqual({ success: true, data: [{ id: 'tx1' }], total: 1 });
    });
  });

  describe('getStats', () => {
    it('retorna indicadores de fluxo de caixa envelopados', async () => {
      mockWalletsService.getStats.mockResolvedValue({ entradas: 100, saidas: 40 });

      const result = await controller.getStats(requester, 't1');

      expect(mockWalletsService.getStats).toHaveBeenCalledWith(requester, 't1');
      expect(result).toEqual({ success: true, data: { entradas: 100, saidas: 40 } });
    });
  });

  describe('getTransactions', () => {
    it('retorna o extrato de uma carteira específica, escopado ao requester', async () => {
      mockWalletsService.getTransactions.mockResolvedValue({ data: [{ id: 'tx1' }], total: 1 });

      const result = await controller.getTransactions('wallet-1', requester, 1 as any, 20 as any);

      expect(mockWalletsService.getTransactions).toHaveBeenCalledWith('wallet-1', requester, 1, 20);
      expect(result).toEqual({ success: true, data: [{ id: 'tx1' }], total: 1 });
    });
  });

  describe('withdraw', () => {
    it('solicita o saque repassando o requester autenticado', async () => {
      const dto = { ownerId: 'owner-1', valor: 200 } as any;
      mockWalletsService.withdraw.mockResolvedValue({ id: 'wd1', status: 'PENDENTE' });

      const result = await controller.withdraw(dto, requester);

      expect(mockWalletsService.withdraw).toHaveBeenCalledWith(dto, requester);
      expect(result).toEqual({
        success: true,
        message: 'Saque solicitado com sucesso',
        data: { id: 'wd1', status: 'PENDENTE' },
      });
    });
  });
});
