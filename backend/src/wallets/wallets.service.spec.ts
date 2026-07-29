import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { WalletsService } from './wallets.service';
import { Wallet, WalletOwnerType } from './entities/wallet.entity';
import { WalletTransaction, TransactionType, TransactionStatus } from './entities/wallet-transaction.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

const tenantAdmin = { tenantId: 'tenant-A', role: Role.TENANT_ADMIN };
const otherTenantAdmin = { tenantId: 'tenant-B', role: Role.TENANT_ADMIN };
const masterAdmin = { tenantId: undefined, role: Role.MASTER_ADMIN };

// RN-QA-004: testes financeiros obrigatórios para carteiras

const mockQBTx: any = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  getCount: jest.fn().mockResolvedValue(0),
  getMany: jest.fn().mockResolvedValue([]),
  getRawOne: jest.fn().mockResolvedValue({ total: '0' }),
};

const mockWalletRepo: any = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn(), manager: { query: jest.fn() } };
const mockTxRepo     = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn().mockReturnValue(mockQBTx) };
const mockMotRepo    = { findOne: jest.fn() };
const mockEmail      = { saqueSolicitado: jest.fn() };
const mockAudit      = { log: jest.fn() };

const makeWallet = (balance: number, ownerType = WalletOwnerType.DRIVER, balanceBlocked = 0): Partial<Wallet> => ({
  id: 'wallet-1',
  ownerId: 'driver-1',
  ownerType,
  tenantId: 'tenant-A',
  balance,
  balanceBlocked,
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

      const result = await service.withdraw(dto, tenantAdmin);

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 120 });
      expect(result.type).toBe(TransactionType.SAQUE);
    });

    it('lança BadRequestException quando saldo é insuficiente', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(30));
      await expect(service.withdraw({ ...dto, amount: 100 }, tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('lança NotFoundException quando carteira não existe', async () => {
      mockWalletRepo.findOne.mockResolvedValue(null);
      await expect(service.withdraw(dto, tenantAdmin)).rejects.toThrow(NotFoundException);
    });

    it('lança ForbiddenException quando a carteira pertence a outro tenant', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(200));
      await expect(service.withdraw(dto, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN sem tenantId consegue sacar de qualquer carteira', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(200));
      mockTxRepo.create.mockReturnValue(makeTx(TransactionType.SAQUE));
      mockTxRepo.save.mockResolvedValue(makeTx(TransactionType.SAQUE));
      mockMotRepo.findOne.mockResolvedValue(null);

      await expect(service.withdraw(dto, masterAdmin)).resolves.not.toThrow();
    });

    it('registra auditLog WALLET_WITHDRAW após saque (RN-BD-003), com o tenantId da carteira', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(200));
      const tx = { ...makeTx(TransactionType.SAQUE), id: 'tx-new' };
      mockTxRepo.create.mockReturnValue(tx);
      mockTxRepo.save.mockResolvedValue(tx);
      mockMotRepo.findOne.mockResolvedValue(null);

      await service.withdraw(dto, tenantAdmin);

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

      await expect(service.withdraw(dto, tenantAdmin)).resolves.not.toThrow();
      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 0 });
    });
  });

  describe('getBalance', () => {
    it('lança NotFoundException quando carteira não existe', async () => {
      mockWalletRepo.findOne.mockResolvedValue(null);
      await expect(service.getBalance('ghost', tenantAdmin)).rejects.toThrow(NotFoundException);
    });

    it('retorna carteira existente', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(500));
      const result = await service.getBalance('driver-1', tenantAdmin);
      expect(result.balance).toBe(500);
    });

    it('lança ForbiddenException quando a carteira pertence a outro tenant', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(500));
      await expect(service.getBalance('driver-1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    it('MASTER_ADMIN sem tenantId consegue ler carteira de qualquer tenant', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(500));
      const result = await service.getBalance('driver-1', masterAdmin);
      expect(result.balance).toBe(500);
    });
  });

  describe('ajustarSaldo (Gestão Operacional)', () => {
    it('credita quando amount é positivo', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100));
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'tx-1', ...v }));

      const result = await service.ajustarSaldo({ walletId: 'wallet-1', amount: 50, motivo: 'correção' }, tenantAdmin);

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 150 });
      expect(result.type).toBe(TransactionType.CREDITO);
    });

    it('debita quando amount é negativo', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100));
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'tx-1', ...v }));

      const result = await service.ajustarSaldo({ walletId: 'wallet-1', amount: -30, motivo: 'estorno indevido' }, tenantAdmin);

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 70 });
      expect(result.type).toBe(TransactionType.DEBITO);
      expect(result.amount).toBe(30);
    });

    it('rejeita ajuste que deixaria o saldo negativo', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(20));
      await expect(service.ajustarSaldo({ walletId: 'wallet-1', amount: -50, motivo: 'x' }, tenantAdmin)).rejects.toThrow(BadRequestException);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('bloquearSaldo / liberarSaldo (Gestão Operacional)', () => {
    it('move do saldo disponível pro bloqueado', async () => {
      mockWalletRepo.findOne.mockResolvedValueOnce(makeWallet(200, WalletOwnerType.DRIVER, 0)).mockResolvedValueOnce(makeWallet(100, WalletOwnerType.DRIVER, 100));
      await service.bloquearSaldo({ walletId: 'wallet-1', amount: 100, motivo: 'pendência documental' }, tenantAdmin);
      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 100, balanceBlocked: 100 });
    });

    it('rejeita bloqueio maior que o saldo disponível', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(50));
      await expect(service.bloquearSaldo({ walletId: 'wallet-1', amount: 100, motivo: 'x' }, tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('move do saldo bloqueado de volta pro disponível', async () => {
      mockWalletRepo.findOne.mockResolvedValueOnce(makeWallet(100, WalletOwnerType.DRIVER, 100)).mockResolvedValueOnce(makeWallet(200, WalletOwnerType.DRIVER, 0));
      await service.liberarSaldo({ walletId: 'wallet-1', amount: 100 }, tenantAdmin);
      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 200, balanceBlocked: 0 });
    });

    it('rejeita liberação maior que o saldo bloqueado', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100, WalletOwnerType.DRIVER, 20));
      await expect(service.liberarSaldo({ walletId: 'wallet-1', amount: 100 }, tenantAdmin)).rejects.toThrow(BadRequestException);
    });
  });

  describe('resumoCarteiraMotorista (Gestão Operacional)', () => {
    it('agrega total recebido, total sacado e data do último saque', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(300));
      mockQBTx.getRawOne
        .mockResolvedValueOnce({ total: '500' })
        .mockResolvedValueOnce({ total: '200' })
        .mockResolvedValueOnce({ createdAt: '2026-01-01T00:00:00.000Z' });

      const result = await service.resumoCarteiraMotorista('driver-1', tenantAdmin);

      expect(result.totalRecebido).toBe(500);
      expect(result.totalSacado).toBe(200);
      expect(result.ultimoSaque).toBe('2026-01-01T00:00:00.000Z');
    });
  });

  describe('resumoFranquia / resumoMatriz (Gestão Operacional)', () => {
    it('resumoFranquia agrega saldo + receita + repasses + royalties do tenant', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(1000, WalletOwnerType.TENANT), ownerId: 'tenant-A' });
      mockWalletRepo.manager.query
        .mockResolvedValueOnce([{ total: '10000' }])
        .mockResolvedValueOnce([{ total: '7000' }])
        .mockResolvedValueOnce([{ total: '500' }]);

      const result = await service.resumoFranquia('tenant-A', tenantAdmin);

      expect(result).toEqual({ saldo: 1000, receitaTotal: 10000, repasses: 7000, royalties: 500 });
    });

    it('resumoFranquia nega acesso a franqueado de outro tenant', async () => {
      await expect(service.resumoFranquia('tenant-A', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    it('resumoMatriz agrega receita da plataforma + royalties + mensalidades da rede', async () => {
      mockWalletRepo.manager.query
        .mockResolvedValueOnce([{ total: '50000' }])
        .mockResolvedValueOnce([{ total: '3000' }])
        .mockResolvedValueOnce([{ total: '12000' }]);

      const result = await service.resumoMatriz(masterAdmin);

      expect(result).toEqual({ receitaPlataforma: 50000, royalties: 3000, mensalidades: 12000 });
    });

    it('resumoMatriz é restrito a papéis de Matriz', async () => {
      await expect(service.resumoMatriz(tenantAdmin)).rejects.toThrow(ForbiddenException);
    });
  });
});
