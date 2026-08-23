import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { WalletsService } from './wallets.service';
import { Wallet, WalletOwnerType } from './entities/wallet.entity';
import { WalletTransaction, TransactionType, TransactionStatus } from './entities/wallet-transaction.entity';
import { WalletTopup } from './entities/wallet-topup.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';
import { MfaService } from '../auth/mfa.service';
import { PaymentRouterService } from '../payment-providers/payment-router.service';
import { AsaasAdapter } from '../payment-providers/adapters/asaas.adapter';
import { NotificationsService } from '../notifications/notifications.service';

const tenantAdmin = { tenantId: 'tenant-A', role: Role.TENANT_ADMIN, sub: 'admin-1' };
const otherTenantAdmin = { tenantId: 'tenant-B', role: Role.TENANT_ADMIN, sub: 'admin-2' };
const masterAdmin = { tenantId: undefined, role: Role.MASTER_ADMIN, sub: 'master-1' };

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

const mockWalletRepo: any = {
  findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn(),
  increment: jest.fn(), decrement: jest.fn(),
  manager: { query: jest.fn(), transaction: jest.fn() },
};
const mockTxRepo: any = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn().mockReturnValue(mockQBTx) };
const mockMotRepo    = { findOne: jest.fn() };
const mockPixKeyRepo = { findOne: jest.fn() };
const mockTopupRepo  = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn() };
const mockPassageiroRepo = { findOne: jest.fn() };
const mockEmail      = { saqueSolicitado: jest.fn() };
const mockAudit      = { log: jest.fn() };
const mockMfaService = { validateCode: jest.fn() };
const mockPaymentRouterService = { resolveChain: jest.fn().mockResolvedValue([]) };
const mockAsaasAdapter = { createPix: jest.fn() };
const mockNotificationsService = { notifyPaymentApproved: jest.fn() };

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
        { provide: getRepositoryToken(WalletTopup), useValue: mockTopupRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotRepo },
        { provide: getRepositoryToken(DriverPixKey), useValue: mockPixKeyRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageiroRepo },
        { provide: EmailService, useValue: mockEmail },
        { provide: AuditLogsService, useValue: mockAudit },
        { provide: MfaService, useValue: mockMfaService },
        { provide: PaymentRouterService, useValue: mockPaymentRouterService },
        { provide: AsaasAdapter, useValue: mockAsaasAdapter },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get<WalletsService>(WalletsService);
    jest.clearAllMocks();
    mockWalletRepo.update.mockResolvedValue({ affected: 1 });
    mockWalletRepo.increment.mockResolvedValue({ affected: 1 });
    mockWalletRepo.decrement.mockResolvedValue({ affected: 1 });
    mockTxRepo.createQueryBuilder.mockReturnValue(mockQBTx);
    Object.values(mockQBTx).forEach((fn: any) => { if (fn?.mockReturnThis) fn.mockReturnThis(); });
    mockQBTx.getCount.mockResolvedValue(0);
    mockQBTx.getMany.mockResolvedValue([]);
    // Financial Settlement Engine — creditSettlement/reverseSettlement rodam dentro
    // de manager.transaction(); o "manager" fake devolve os mesmos mocks de
    // repositório de sempre (getRepository(Wallet) → mockWalletRepo, senão mockTxRepo).
    mockWalletRepo.manager.transaction.mockImplementation(async (cb: any) =>
      cb({ getRepository: (entity: any) => (entity === Wallet ? mockWalletRepo : mockTxRepo) }),
    );
    mockMfaService.validateCode.mockResolvedValue(true); // MFA válido por padrão nos testes que não são sobre MFA
    mockPixKeyRepo.findOne.mockResolvedValue(null); // sem chave principal cadastrada por padrão — cai nos fallbacks legados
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

      const result = await service.ajustarSaldo({ walletId: 'wallet-1', amount: 50, motivo: 'correção', mfaCode: '123456' }, tenantAdmin);

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 150 });
      expect(result.type).toBe(TransactionType.CREDITO);
    });

    it('debita quando amount é negativo', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100));
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'tx-1', ...v }));

      const result = await service.ajustarSaldo({ walletId: 'wallet-1', amount: -30, motivo: 'estorno indevido', mfaCode: '123456' }, tenantAdmin);

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 70 });
      expect(result.type).toBe(TransactionType.DEBITO);
      expect(result.amount).toBe(30);
    });

    it('rejeita ajuste que deixaria o saldo negativo', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(20));
      await expect(service.ajustarSaldo({ walletId: 'wallet-1', amount: -50, motivo: 'x', mfaCode: '123456' }, tenantAdmin)).rejects.toThrow(BadRequestException);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });

    describe('step-up MFA (P7 — hardening, doc/SECURITY.md §19)', () => {
      it('rejeita ajuste de saldo sem mfaCode, sem nem consultar a carteira', async () => {
        await expect(service.ajustarSaldo({ walletId: 'wallet-1', amount: 50, motivo: 'correção' }, tenantAdmin)).rejects.toThrow(UnauthorizedException);
        expect(mockWalletRepo.findOne).not.toHaveBeenCalled();
      });

      it('rejeita ajuste de saldo quando o código MFA é inválido', async () => {
        mockMfaService.validateCode.mockResolvedValue(false);
        await expect(service.ajustarSaldo({ walletId: 'wallet-1', amount: 50, motivo: 'correção', mfaCode: '000000' }, tenantAdmin)).rejects.toThrow(UnauthorizedException);
        expect(mockWalletRepo.update).not.toHaveBeenCalled();
      });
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

  describe('Menu do Motorista — Carteira (getMinhaCarteira/getMinhasTransacoes)', () => {
    it('getMinhaCarteira resolve o motorista pelo JWT e devolve o resumo da PRÓPRIA carteira', async () => {
      mockMotRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(300));
      mockQBTx.getRawOne
        .mockResolvedValueOnce({ total: '500' })
        .mockResolvedValueOnce({ total: '200' })
        .mockResolvedValueOnce({ createdAt: null });

      const result = await service.getMinhaCarteira('user-1');

      expect(mockMotRepo.findOne).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(result.totalRecebido).toBe(500);
    });

    it('getMinhaCarteira prioriza a chave Pix Principal de Formas de Recebimento sobre wallet.pixKey e Motorista.pixKey', async () => {
      mockMotRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A', pixKey: 'chave-do-cadastro@x.com' });
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(300), pixKey: 'chave-da-carteira@x.com' });
      mockPixKeyRepo.findOne.mockResolvedValue({ id: 'pix-1', driverId: 'driver-1', keyValue: 'chave-principal@x.com', isPrincipal: true });
      mockQBTx.getRawOne
        .mockResolvedValueOnce({ total: '500' })
        .mockResolvedValueOnce({ total: '200' })
        .mockResolvedValueOnce({ createdAt: null });

      const result = await service.getMinhaCarteira('user-1');

      expect(result.wallet.pixKey).toBe('chave-principal@x.com');
    });

    it('getMinhaCarteira lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotRepo.findOne.mockResolvedValue(null);
      await expect(service.getMinhaCarteira('user-1')).rejects.toThrow(ForbiddenException);
    });

    it('getMinhasTransacoes resolve a PRÓPRIA carteira pelo JWT, nunca por walletId vindo do cliente', async () => {
      mockMotRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(300));
      mockQBTx.getCount.mockResolvedValue(1);
      mockQBTx.getMany.mockResolvedValue([makeTx(TransactionType.COMISSAO)]);

      const result = await service.getMinhasTransacoes('user-1', 1, 20);

      expect(mockQBTx.where).toHaveBeenCalledWith('tx.wallet_id = :walletId', { walletId: 'wallet-1' });
      expect(result.data).toHaveLength(1);
    });

    it('getMinhasTransacoes lança NotFoundException quando o motorista ainda não tem carteira', async () => {
      mockMotRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue(null);
      await expect(service.getMinhasTransacoes('user-1')).rejects.toThrow(NotFoundException);
    });

    it('getMinhasTransacoes aplica type e intervalo de data quando informados (BR-WALLET-011)', async () => {
      mockMotRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(300));
      mockQBTx.getCount.mockResolvedValue(0);
      mockQBTx.getMany.mockResolvedValue([]);

      await service.getMinhasTransacoes('user-1', 1, 20, {
        type: TransactionType.SAQUE,
        dataInicial: '2026-01-01T00:00:00.000Z',
        dataFinal: '2026-01-31T00:00:00.000Z',
      });

      expect(mockQBTx.andWhere).toHaveBeenCalledWith('tx.type = :type', { type: TransactionType.SAQUE });
      expect(mockQBTx.andWhere).toHaveBeenCalledWith('tx.created_at >= :desde', { desde: new Date('2026-01-01T00:00:00.000Z') });
      expect(mockQBTx.andWhere).toHaveBeenCalledWith('tx.created_at <= :ate', { ate: new Date('2026-01-31T00:00:00.000Z') });
    });

    it('getMinhasTransacoes resolve "periodo" só quando não veio dataInicial/dataFinal explícita', async () => {
      mockMotRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(300));
      mockQBTx.getCount.mockResolvedValue(0);
      mockQBTx.getMany.mockResolvedValue([]);

      await service.getMinhasTransacoes('user-1', 1, 20, { periodo: 'hoje' });

      expect(mockQBTx.andWhere).toHaveBeenCalledWith('tx.created_at >= :desde', { desde: expect.any(Date) });
    });
  });

  describe('atualizarPixKeyComoMotorista', () => {
    it('persiste a chave Pix na carteira do motorista logado', async () => {
      mockMotRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(300));

      const result = await service.atualizarPixKeyComoMotorista('user-1', 'chave@pix.com');

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { pixKey: 'chave@pix.com' });
      expect(result.pixKey).toBe('chave@pix.com');
    });

    it('lança NotFoundException quando o motorista ainda não tem carteira', async () => {
      mockMotRepo.findOne.mockResolvedValue({ id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue(null);
      await expect(service.atualizarPixKeyComoMotorista('user-1', 'chave@pix.com')).rejects.toThrow(NotFoundException);
    });

    it('lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotRepo.findOne.mockResolvedValue(null);
      await expect(service.atualizarPixKeyComoMotorista('user-1', 'chave@pix.com')).rejects.toThrow(ForbiddenException);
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

  describe('creditSettlement / reverseSettlement (P1 — Financial Settlement Engine)', () => {
    const params = {
      ownerId: 'driver-1', ownerType: WalletOwnerType.DRIVER, tenantId: 'tenant-A',
      amount: 80, referenceId: 'pay-1', description: 'Repasse corrida corrida-1',
    };

    it('cria a carteira se ela ainda não existir e credita o valor', async () => {
      mockWalletRepo.findOne.mockResolvedValueOnce(null); // sem carteira ainda
      mockWalletRepo.create.mockImplementation((v: any) => v);
      mockWalletRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'wallet-new', ...v }));
      mockTxRepo.findOne.mockResolvedValue(null); // nenhuma liquidação prévia
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'tx-new', ...v }));

      const result = await service.creditSettlement(params);

      expect(mockWalletRepo.save).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'driver-1', balance: 0 }));
      expect(mockWalletRepo.increment).toHaveBeenCalledWith({ id: 'wallet-new' }, 'balance', 80);
      expect(result?.type).toBe(TransactionType.COMISSAO);
      expect(result?.amount).toBe(80);
    });

    it('é idempotente: chamar de novo para o mesmo referenceId não credita duas vezes', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100));
      const jaLiquidado = { id: 'tx-existing', walletId: 'wallet-1', type: TransactionType.COMISSAO, amount: 80 };
      mockTxRepo.findOne.mockResolvedValue(jaLiquidado); // já existe liquidação para este pagamento

      const result = await service.creditSettlement(params);

      expect(mockWalletRepo.increment).not.toHaveBeenCalled();
      expect(mockTxRepo.save).not.toHaveBeenCalled();
      expect(result).toBe(jaLiquidado);
    });

    it('corrida concorrente (violação de índice único 23505) devolve a transação vencedora sem duplicar crédito', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100));
      const vencedora = { id: 'tx-vencedora', type: TransactionType.COMISSAO, amount: 80 };
      mockTxRepo.findOne
        .mockResolvedValueOnce(null) // checagem inicial: parecia livre
        .mockResolvedValueOnce(vencedora); // depois do 23505, quem ganhou a corrida
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockRejectedValueOnce(Object.assign(new Error('duplicate key'), { code: '23505' }));

      const result = await service.creditSettlement(params);

      expect(result).toBe(vencedora);
    });

    it('amount zero ou negativo não credita nada (ex.: comissão de plataforma zerada em plano DAILY_FEE)', async () => {
      const result = await service.creditSettlement({ ...params, amount: 0 });
      expect(result).toBeNull();
      expect(mockWalletRepo.findOne).not.toHaveBeenCalled();
    });

    it('reverseSettlement debita exatamente o valor creditado originalmente', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(180));
      mockTxRepo.findOne
        .mockResolvedValueOnce(null) // sem estorno prévio
        .mockResolvedValueOnce({ id: 'tx-original', type: TransactionType.COMISSAO, amount: 80 }); // crédito original existe
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'tx-estorno', ...v }));

      const result = await service.reverseSettlement({ ownerId: 'driver-1', tenantId: 'tenant-A', amount: 80, referenceId: 'pay-1', description: 'Estorno' });

      expect(mockWalletRepo.decrement).toHaveBeenCalledWith({ id: 'wallet-1' }, 'balance', 80);
      expect(result?.type).toBe(TransactionType.ESTORNO);
    });

    it('reverseSettlement é no-op se o pagamento nunca chegou a ser liquidado', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100));
      mockTxRepo.findOne
        .mockResolvedValueOnce(null) // sem estorno prévio
        .mockResolvedValueOnce(null); // e sem crédito original — nunca liquidou

      const result = await service.reverseSettlement({ ownerId: 'driver-1', tenantId: 'tenant-A', amount: 80, referenceId: 'pay-1', description: 'Estorno' });

      expect(result).toBeNull();
      expect(mockWalletRepo.decrement).not.toHaveBeenCalled();
    });

    it('registrarRoyalty debita a carteira da franquia e grava WalletTransaction tipo ROYALTY (P2)', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(1000, WalletOwnerType.TENANT), ownerId: 'tenant-A' });
      mockTxRepo.findOne.mockResolvedValue(null);
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'tx-royalty', ...v }));

      const result = await service.registrarRoyalty('tenant-A', 500, 'royalty-tenant-A-2026-03', 'Royalty 03/2026');

      expect(mockWalletRepo.decrement).toHaveBeenCalledWith({ id: 'wallet-1' }, 'balance', 500);
      expect(result?.type).toBe(TransactionType.ROYALTY);
    });

    it('registrarRoyalty é idempotente por período (mesmo referenceId não lança duas vezes)', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(1000, WalletOwnerType.TENANT), ownerId: 'tenant-A' });
      const jaLancado = { id: 'tx-existing', type: TransactionType.ROYALTY, amount: 500 };
      mockTxRepo.findOne.mockResolvedValue(jaLancado);

      const result = await service.registrarRoyalty('tenant-A', 500, 'royalty-tenant-A-2026-03', 'Royalty 03/2026');

      expect(mockWalletRepo.decrement).not.toHaveBeenCalled();
      expect(result).toBe(jaLancado);
    });

    it('registrarRoyalty com valor 0 não lança nada', async () => {
      const result = await service.registrarRoyalty('tenant-A', 0, 'royalty-tenant-A-2026-03', 'Royalty 03/2026');
      expect(result).toBeNull();
      expect(mockWalletRepo.findOne).not.toHaveBeenCalled();
    });

    it('reverseSettlement é idempotente: chamar de novo não debita duas vezes', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100));
      const jaEstornado = { id: 'tx-estorno-existing', type: TransactionType.ESTORNO, amount: 80 };
      mockTxRepo.findOne.mockResolvedValueOnce(jaEstornado);

      const result = await service.reverseSettlement({ ownerId: 'driver-1', tenantId: 'tenant-A', amount: 80, referenceId: 'pay-1', description: 'Estorno' });

      expect(mockWalletRepo.decrement).not.toHaveBeenCalled();
      expect(result).toBe(jaEstornado);
    });
  });
});
