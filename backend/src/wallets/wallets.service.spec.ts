import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { WalletsService } from './wallets.service';
import { Wallet, WalletOwnerType } from './entities/wallet.entity';
import { WalletTransaction, TransactionType, TransactionStatus } from './entities/wallet-transaction.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// RN-QA-004: testes financeiros obrigatórios para carteiras

const mockQBTx: any = {
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  getCount: jest.fn().mockResolvedValue(0),
  getMany: jest.fn().mockResolvedValue([]),
};

const mockWalletRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn() };
const mockTxRepo     = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn().mockReturnValue(mockQBTx) };
const mockMotRepo    = { findOne: jest.fn() };
const mockEmail      = { saqueSolicitado: jest.fn() };
const mockAudit      = { log: jest.fn() };

const makeWallet = (balance: number, ownerType = WalletOwnerType.DRIVER): Partial<Wallet> => ({
  id: 'wallet-1',
  ownerId: 'driver-1',
  ownerType,
  tenantId: 'tenant-A',
  balance,
});

const makeTx = (type: TransactionType): Partial<WalletTransaction> => ({
  id: 'tx-1',
  walletId: 'wallet-1',
  tenantId: 'tenant-A',
  type,
  amount: 50,
  status: TransactionStatus.CONCLUIDO,
});

describe('WalletsService — RN-QA-004 (financeiro)', () => {
  let service: WalletsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WalletsService,
        { provide: getRepositoryToken(Wallet), useValue: mockWalletRepo },
        { provide: getRepositoryToken(WalletTransaction), useValue: mockTxRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotRepo },
        { provide: EmailService, useValue: mockEmail },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<WalletsService>(WalletsService);
    jest.clearAllMocks();
    mockWalletRepo.update.mockResolvedValue({ affected: 1 });
    mockTxRepo.createQueryBuilder.mockReturnValue(mockQBTx);
    Object.values(mockQBTx).forEach((fn: any) => { if (fn?.mockReturnThis) fn.mockReturnThis(); });
    mockQBTx.getCount.mockResolvedValue(0);
    mockQBTx.getMany.mockResolvedValue([]);
  });

  describe('credit', () => {
    it('adiciona crédito e registra transação', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100));
      const tx = makeTx(TransactionType.CREDITO);
      mockTxRepo.create.mockReturnValue(tx);
      mockTxRepo.save.mockResolvedValue(tx);

      const result = await service.credit('wallet-1', 'tenant-A', 50, 'ref-1', 'Corrida finalizada');

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 150 });
      expect(result.type).toBe(TransactionType.CREDITO);
    });

    it('lança NotFoundException quando carteira não existe', async () => {
      mockWalletRepo.findOne.mockResolvedValue(null);
      await expect(service.credit('ghost', 'tenant-A', 50, 'ref-1', 'desc')).rejects.toThrow(NotFoundException);
    });
  });

  describe('withdraw', () => {
    const dto: any = { walletId: 'wallet-1', amount: 80, pixKey: 'pix@test.com' };

    it('subtrai valor quando saldo é suficiente', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(200));
      const tx = makeTx(TransactionType.SAQUE);
      mockTxRepo.create.mockReturnValue(tx);
      mockTxRepo.save.mockResolvedValue(tx);
      mockMotRepo.findOne.mockResolvedValue(null);

      const result = await service.withdraw(dto, 'tenant-A');

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 120 });
      expect(result.type).toBe(TransactionType.SAQUE);
    });

    it('lança BadRequestException quando saldo é insuficiente', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(30));
      await expect(service.withdraw({ ...dto, amount: 100 }, 'tenant-A')).rejects.toThrow(BadRequestException);
    });

    it('lança NotFoundException quando carteira não existe', async () => {
      mockWalletRepo.findOne.mockResolvedValue(null);
      await expect(service.withdraw(dto, 'tenant-A')).rejects.toThrow(NotFoundException);
    });

    it('registra auditLog WALLET_WITHDRAW após saque (RN-BD-003)', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(200));
      const tx = { ...makeTx(TransactionType.SAQUE), id: 'tx-new' };
      mockTxRepo.create.mockReturnValue(tx);
      mockTxRepo.save.mockResolvedValue(tx);
      mockMotRepo.findOne.mockResolvedValue(null);

      await service.withdraw(dto, 'tenant-A');

      await new Promise(setImmediate);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'WALLET_WITHDRAW', tenantId: 'tenant-A' }),
      );
    });

    it('saldo exato (zero após saque) — não lança exceção', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(80));
      mockTxRepo.create.mockReturnValue(makeTx(TransactionType.SAQUE));
      mockTxRepo.save.mockResolvedValue(makeTx(TransactionType.SAQUE));
      mockMotRepo.findOne.mockResolvedValue(null);

      await expect(service.withdraw(dto, 'tenant-A')).resolves.not.toThrow();
      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 0 });
    });
  });

  describe('getBalance', () => {
    it('lança NotFoundException quando carteira não existe', async () => {
      mockWalletRepo.findOne.mockResolvedValue(null);
      await expect(service.getBalance('ghost')).rejects.toThrow(NotFoundException);
    });

    it('retorna carteira existente', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(500));
      const result = await service.getBalance('driver-1');
      expect(result.balance).toBe(500);
    });
  });
});
