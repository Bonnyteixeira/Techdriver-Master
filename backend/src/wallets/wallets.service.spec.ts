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
      cb({ getRepository: (entity: any) => (entity === Wallet ? mockWalletRepo : mockTxRepo), query: mockWalletRepo.manager.query }),
    );
    mockMfaService.validateCode.mockResolvedValue(true); // MFA válido por padrão nos testes que não são sobre MFA
    mockPixKeyRepo.findOne.mockResolvedValue(null); // sem chave principal cadastrada por padrão — cai nos fallbacks legados
  });

  // F6-04 — antes: liberarSaldoInterno + debitSettlement soltos, sem retry
  // (erro entre os dois liberava a reserva sem cobrar; saldo insuficiente
  // perdia a cobrança).
  describe('capturarReservaCorrida — F6-04', () => {
    const args = { passageiroId: 'pass-1', tenantId: 'tenant-A', corridaId: 'corrida-1', reserva: 30, valorFinal: 25 };
    beforeEach(() => {
      mockWalletRepo.manager.query.mockResolvedValue(undefined);
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation(async (v: any) => ({ id: 'tx-cap', ...v }));
    });

    it('libera a reserva e debita o valor final na MESMA transação (um UPDATE, um DEBITO)', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(70, WalletOwnerType.PASSENGER, 30), ownerId: 'pass-1' });
      mockTxRepo.findOne.mockResolvedValue(null);
      const tx = await service.capturarReservaCorrida(args);
      expect(mockWalletRepo.update).toHaveBeenCalledTimes(1);
      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 75, balanceBlocked: 0 });
      expect(tx).toMatchObject({ type: TransactionType.DEBITO, amount: 25, balanceAfter: 75, referenceId: 'corrida-1' });
    });

    it('idempotente: retry (worker do outbox) com o DEBITO já gravado não mexe no saldo', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(75, WalletOwnerType.PASSENGER, 0), ownerId: 'pass-1' });
      mockTxRepo.findOne.mockResolvedValue({ id: 'tx-cap', type: TransactionType.DEBITO });
      const tx = await service.capturarReservaCorrida(args);
      expect(tx).toEqual({ id: 'tx-cap', type: TransactionType.DEBITO });
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });

    it('final maior que o saldo: cobra mesmo assim e a carteira fica negativa (dívida auditada), nunca perde a cobrança', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(0, WalletOwnerType.PASSENGER, 30), ownerId: 'pass-1' });
      mockTxRepo.findOne.mockResolvedValue(null);
      await service.capturarReservaCorrida({ ...args, valorFinal: 40 });
      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: -10, balanceBlocked: 0 });
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'WALLET_SALDO_NEGATIVO_CORRIDA', metadata: expect.objectContaining({ divida: 10 }) }));
    });

    it('carteira de outro tenant é recusada', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(70, WalletOwnerType.PASSENGER, 30), tenantId: 'tenant-B' });
      await expect(service.capturarReservaCorrida(args)).rejects.toThrow(ForbiddenException);
    });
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

  // TD-M02: describe('withdraw') removido — a rota POST /wallets/withdraw e
  // WalletsService.withdraw() foram eliminados (caminho de saque paralelo sem
  // aprovação/MFA). Todo saque passa pelo módulo withdrawals.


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

  // Missão Enterprise Gold (Serviços Personalizados, achado C2 — Regras
  // Operacionais, aplicarMulta) — débito real de multa de cancelamento.
  describe('debitarSaldoInterno (Missão Enterprise Gold — multa de cancelamento)', () => {
    it('debita o valor pedido quando há saldo suficiente e registra a transação DEBITO', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100, WalletOwnerType.PASSENGER));
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation(async (v: any) => ({ id: 'tx-multa', ...v }));

      const cobrado = await service.debitarSaldoInterno('driver-1', 30, 'Multa de cancelamento — corrida x', 'tenant-A');

      expect(cobrado).toBe(30);
      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 70 });
      // Bug real achado ao vivo (Missão Enterprise Gold, verificação HTTP contra
      // Postgres real): a 1ª versão desta função não gravava `balanceAfter`,
      // uma coluna NOT NULL — passava no mock (que não valida constraints de
      // banco) e só quebrava em runtime real, com "null value in column
      // balance_after violates not-null constraint". Corrigido e travado aqui.
      expect(mockTxRepo.save).toHaveBeenCalledWith(expect.objectContaining({ type: TransactionType.DEBITO, amount: 30, balanceAfter: 70 }));
    });

    it('nunca deixa a carteira negativa — cobra só o que existe quando o saldo é insuficiente', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(10, WalletOwnerType.PASSENGER));
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation(async (v: any) => ({ id: 'tx-multa', ...v }));

      const cobrado = await service.debitarSaldoInterno('driver-1', 30, 'Multa de cancelamento — corrida x', 'tenant-A');

      expect(cobrado).toBe(10);
      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 0 });
      expect(mockTxRepo.save).toHaveBeenCalledWith(expect.objectContaining({ balanceAfter: 0 }));
    });

    it('nunca lança exceção quando não há carteira ou saldo é zero — retorna 0 (best-effort)', async () => {
      mockWalletRepo.findOne.mockResolvedValue(null);
      await expect(service.debitarSaldoInterno('driver-1', 30, 'x', 'tenant-A')).resolves.toBe(0);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });

    it('recusa carteira de outro tenant — nunca debita cross-tenant', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(100, WalletOwnerType.PASSENGER));
      const cobrado = await service.debitarSaldoInterno('driver-1', 30, 'x', 'tenant-OUTRO');
      expect(cobrado).toBe(0);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });

    it('valor <= 0 é no-op', async () => {
      await expect(service.debitarSaldoInterno('driver-1', 0, 'x', 'tenant-A')).resolves.toBe(0);
      expect(mockWalletRepo.findOne).not.toHaveBeenCalled();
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

    // Gate 6.0 — remediação F3: os indicadores não podem sobrepor a mesma
    // receita. receitaPlataforma vem de ROYALTY/ROYALTY_RIDE_SPLIT (nunca mais
    // de SUM(payments.platform_fee), que embutia também a fatia da franquia e
    // era recontada em `royalties`).
    it('resumoMatriz: receitaPlataforma vem de ROYALTY_RIDE_SPLIT e royalties de ROYALTY_MONTHLY — sem dupla contagem', async () => {
      mockWalletRepo.manager.query
        .mockResolvedValueOnce([{ total: '900' }])   // RIDE_SPLIT
        .mockResolvedValueOnce([{ total: '0' }])      // MONTHLY (resíduo)
        .mockResolvedValueOnce([{ total: '1500' }]);  // mensalidades

      await service.resumoMatriz(masterAdmin);

      const q1 = mockWalletRepo.manager.query.mock.calls[0];
      const q2 = mockWalletRepo.manager.query.mock.calls[1];
      expect(q1[0]).not.toMatch(/platform_fee/i);
      expect(q1[0]).toMatch(/reference_type/i);
      expect(q1[1]).toEqual(['ROYALTY_RIDE_SPLIT']);
      expect(q2[1]).toEqual(['ROYALTY_MONTHLY']);
    });

    it('resumoMatriz é restrito a papéis de Matriz', async () => {
      await expect(service.resumoMatriz(tenantAdmin)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('P1-09 — lancarContestacao', () => {
    const base = { ownerId: 'driver-1', ownerType: WalletOwnerType.DRIVER, tenantId: 'tenant-A', amount: 9, contestacaoId: 'disp-1', description: 'Contestação' };

    it('débito pode deixar o saldo negativo (dívida real do motorista) e grava ESTORNO com a contestação', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(5));
      mockTxRepo.findOne.mockResolvedValue(null);
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve(v));
      const tx = await service.lancarContestacao({ ...base, sinal: -1 });
      expect(mockWalletRepo.decrement).toHaveBeenCalledWith({ id: 'wallet-1' }, 'balance', 9);
      expect(tx).toEqual(expect.objectContaining({ type: TransactionType.ESTORNO, amount: 9, balanceAfter: -4, referenceId: 'disp-1', referenceType: 'CONTESTACAO_CORRIDA' }));
    });

    it('crédito ao passageiro incrementa; reaplicar é idempotente', async () => {
      mockWalletRepo.findOne.mockResolvedValue(makeWallet(0));
      mockTxRepo.findOne.mockResolvedValueOnce(null);
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve(v));
      await service.lancarContestacao({ ...base, ownerType: WalletOwnerType.PASSENGER, sinal: 1 });
      expect(mockWalletRepo.increment).toHaveBeenCalledWith({ id: 'wallet-1' }, 'balance', 9);

      const existente = { id: 'tx-1' };
      mockTxRepo.findOne.mockResolvedValueOnce(existente);
      mockWalletRepo.increment.mockClear();
      await expect(service.lancarContestacao({ ...base, ownerType: WalletOwnerType.PASSENGER, sinal: 1 })).resolves.toBe(existente);
      expect(mockWalletRepo.increment).not.toHaveBeenCalled();
    });

    it('carteira de outro tenant é recusada', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(10), tenantId: 'tenant-B' });
      await expect(service.lancarContestacao({ ...base, sinal: -1 })).rejects.toThrow('Carteira não pertence a esta operação');
    });
  });

  describe('RN-067 — transferirGorjeta', () => {
    const params = { tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: 'mot-1', valor: 10, gorjetaId: 'gorj-1', descricao: 'Gorjeta' };
    const carteiraPass = { id: 'w-pass', ownerId: 'pass-1', ownerType: WalletOwnerType.PASSENGER, tenantId: 'tenant-A', balance: 25, balanceBlocked: 5 };
    const carteiraMot = { id: 'w-mot', ownerId: 'mot-1', ownerType: WalletOwnerType.DRIVER, tenantId: 'tenant-A', balance: 100, balanceBlocked: 0 };

    beforeEach(() => {
      mockWalletRepo.findOne.mockImplementation(({ where }: any) => Promise.resolve(where.ownerId === 'pass-1' ? { ...carteiraPass } : { ...carteiraMot }));
      mockTxRepo.findOne.mockResolvedValue(null);
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve(v));
    });

    it('debita o passageiro e credita 100% ao motorista na mesma transação, com a gorjeta como referência', async () => {
      await service.transferirGorjeta(params);
      expect(mockWalletRepo.manager.transaction).toHaveBeenCalledTimes(1);
      expect(mockWalletRepo.decrement).toHaveBeenCalledWith({ id: 'w-pass' }, 'balance', 10);
      expect(mockWalletRepo.increment).toHaveBeenCalledWith({ id: 'w-mot' }, 'balance', 10);
      expect(mockTxRepo.save).toHaveBeenCalledWith(expect.objectContaining({ walletId: 'w-pass', type: TransactionType.DEBITO, amount: 10, balanceAfter: 15, referenceId: 'gorj-1', referenceType: 'GORJETA_CORRIDA' }));
      expect(mockTxRepo.save).toHaveBeenCalledWith(expect.objectContaining({ walletId: 'w-mot', type: TransactionType.CREDITO, amount: 10, balanceAfter: 110, referenceId: 'gorj-1', referenceType: 'GORJETA_CORRIDA' }));
      // Nada de comissão/royalty: só os dois lançamentos.
      expect(mockTxRepo.save).toHaveBeenCalledTimes(2);
    });

    it('saldo disponível (saldo − bloqueado) insuficiente → 400 e nada é movimentado', async () => {
      await expect(service.transferirGorjeta({ ...params, valor: 21 })).rejects.toThrow('Saldo insuficiente');
      expect(mockWalletRepo.decrement).not.toHaveBeenCalled();
      expect(mockWalletRepo.increment).not.toHaveBeenCalled();
    });

    it('reaplicar é idempotente (lançamentos já existentes não se repetem)', async () => {
      mockTxRepo.findOne.mockResolvedValue({ id: 'tx-existente' });
      await service.transferirGorjeta(params);
      expect(mockWalletRepo.decrement).not.toHaveBeenCalled();
      expect(mockWalletRepo.increment).not.toHaveBeenCalled();
    });

    it('carteira de outro tenant é recusada', async () => {
      mockWalletRepo.findOne.mockImplementation(({ where }: any) => Promise.resolve(where.ownerId === 'pass-1' ? { ...carteiraPass } : { ...carteiraMot, tenantId: 'tenant-B' }));
      await expect(service.transferirGorjeta(params)).rejects.toThrow('Carteira não pertence a esta operação');
      expect(mockWalletRepo.decrement).not.toHaveBeenCalled();
    });

    it('usa o manager do chamador quando informado (gorjeta PAGA na mesma transação)', async () => {
      const manager: any = { getRepository: (e: any) => (e === Wallet ? mockWalletRepo : mockTxRepo), query: jest.fn() };
      await service.transferirGorjeta(params, manager);
      expect(mockWalletRepo.manager.transaction).not.toHaveBeenCalled();
      expect(mockWalletRepo.increment).toHaveBeenCalledWith({ id: 'w-mot' }, 'balance', 10);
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
      // Certificação de produção (Financeiro, 3ª passada): sem o SAVEPOINT/
      // ROLLBACK TO SAVEPOINT em volta do INSERT que falhou, a query de
      // recuperação acima (2º mockTxRepo.findOne) falharia contra um Postgres
      // real com "current transaction is aborted" — comprovado ao vivo com
      // duas sessões psql concorrentes (ver comentário de
      // withSettlementSavepoint). Este assert trava que o código realmente
      // emite o SAVEPOINT antes de tentar o INSERT e o ROLLBACK TO SAVEPOINT
      // antes de tentar a recuperação — não só "parece funcionar" com um mock
      // que ignora a query.
      expect(mockWalletRepo.manager.query).toHaveBeenNthCalledWith(1, 'SAVEPOINT wallet_settlement');
      expect(mockWalletRepo.manager.query).toHaveBeenNthCalledWith(2, 'ROLLBACK TO SAVEPOINT wallet_settlement');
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

    // Gate 6.0 — remediação F2: piso em zero + dívida registrada em audit_logs.
    it('registrarRoyalty nunca deixa a carteira negativa — debita só o disponível e audita o resíduo', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(120, WalletOwnerType.TENANT), ownerId: 'tenant-A' });
      mockTxRepo.findOne.mockResolvedValue(null);
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'tx-royalty', ...v }));

      const result = await service.registrarRoyalty('tenant-A', 500, 'ref-royalty-1', 'Royalty 03/2026', 'ROYALTY_MONTHLY');

      expect(mockWalletRepo.decrement).toHaveBeenCalledWith({ id: 'wallet-1' }, 'balance', 120); // só o saldo
      expect(result?.amount).toBe(120); // amount reflete o que foi de fato debitado
      expect(result?.balanceAfter).toBe(0);
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'ROYALTY_SHORTFALL',
        metadata: expect.objectContaining({ devido: 500, debitado: 120, dividaEmAberto: 380 }),
      }));
    });

    it('registrarRoyalty grava reference_type para distinguir retenção por corrida de royalty mensal', async () => {
      mockWalletRepo.findOne.mockResolvedValue({ ...makeWallet(1000, WalletOwnerType.TENANT), ownerId: 'tenant-A' });
      mockTxRepo.findOne.mockResolvedValue(null);
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockTxRepo.save.mockImplementation((v: any) => Promise.resolve({ id: 'tx-r', ...v }));

      const r = await service.registrarRoyalty('tenant-A', 5, 'ref-ride-1', 'Repasse Matriz', 'ROYALTY_RIDE_SPLIT');
      expect(r?.referenceType).toBe('ROYALTY_RIDE_SPLIT');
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

  // Certificação de produção (Financeiro, 3ª passada — Seção 7 do prompt de
  // fechamento: "teste explícito de concorrência 10/50/100"). Os mocks
  // acima (jest.fn() sem estado) não conseguem provar concorrência real —
  // eles não têm índice único nem lock de linha pra violar. Este bloco troca
  // os repositórios mockados por um "Postgres de bolso" com estado real
  // (Map de carteiras/transações, fila de lock por carteira que só libera
  // quando a transação inteira termina — mesma semântica de SELECT ... FOR
  // UPDATE — e checagem do índice único parcial (walletId, referenceId,
  // type) no INSERT). Dispara N chamadas de creditSettlement() verdadeiramente
  // concorrentes (Promise.all, sem await sequencial) com a MESMA referência
  // contra a MESMA carteira e prova que, mesmo assim, só UMA WalletTransaction
  // é criada e o saldo final reflete exatamente um crédito — nunca N. A prova
  // complementar (o INSERT realmente colidindo contra um Postgres de
  // verdade) está documentada no comentário de withSettlementSavepoint acima,
  // feita com duas sessões `psql` concorrentes reais.
  describe('creditSettlement — concorrência real 10/50/100 requisições simultâneas (Financeiro 3ª passada, Seção 7)', () => {
    function buildPocketPostgres() {
      const walletsByOwner = new Map<string, any>();
      const walletsById = new Map<string, any>();
      const transactions: any[] = [];
      let walletSeq = 0;
      let txSeq = 0;

      // Mutex por carteira (equivalente a SELECT ... FOR UPDATE): `acquire`
      // é SÍNCRONA até a linha que reserva a posição na fila — sem nenhum
      // `await` antes dela — porque é exatamente essa reserva síncrona que
      // garante ordem determinística mesmo com N chamadas concorrentes
      // (uma versão anterior desta função tinha um `await` antes de
      // registrar a posição na fila, o que reabria a mesma janela de corrida
      // que este teste existe pra fechar). Só depois de reservar a vez é que
      // se espera («await wait») a vez anterior liberar.
      const mutexTail = new Map<string, Promise<void>>();
      function acquire(ownerId: string): { wait: Promise<void>; release: () => void } {
        const wait = mutexTail.get(ownerId) ?? Promise.resolve();
        let release!: () => void;
        const myTurn = new Promise<void>((resolve) => { release = resolve; });
        mutexTail.set(ownerId, myTurn);
        return { wait, release };
      }

      const fakeTxRepo: any = {
        findOne: async ({ where }: any) => {
          const found = transactions.find(
            (t) => t.walletId === where.walletId && t.referenceId === where.referenceId && t.type === where.type,
          );
          return found ? { ...found } : null;
        },
        create: (v: any) => v,
        save: async (v: any) => {
          const dup = transactions.find(
            (t) => t.walletId === v.walletId && t.referenceId === v.referenceId && t.type === v.type,
          );
          if (dup) throw Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });
          const saved = { ...v, id: `tx-${++txSeq}` };
          transactions.push(saved);
          return { ...saved };
        },
      };

      return {
        transaction: async (cb: any) => {
          let release: (() => void) | null = null;
          const txWalletRepo: any = {
            findOne: async ({ where, lock }: any) => {
              if (lock && where?.ownerId) {
                const held = acquire(where.ownerId);
                release = held.release;
                await held.wait; // bloqueia até a transação concorrente anterior liberar
              }
              const wallet = where.ownerId ? walletsByOwner.get(where.ownerId) : walletsById.get(where.id);
              return wallet ? { ...wallet } : null;
            },
            create: (v: any) => v,
            save: async (v: any) => {
              if (v.id && walletsById.has(v.id)) return walletsById.get(v.id);
              const id = v.id ?? `wallet-${++walletSeq}`;
              const saved = { ...v, id, balance: Number(v.balance ?? 0), balanceBlocked: Number(v.balanceBlocked ?? 0) };
              walletsByOwner.set(saved.ownerId, saved);
              walletsById.set(saved.id, saved);
              return { ...saved };
            },
            increment: async ({ id }: any, field: string, amount: number) => {
              const w = walletsById.get(id);
              w[field] = Number(w[field]) + amount;
            },
            decrement: async ({ id }: any, field: string, amount: number) => {
              const w = walletsById.get(id);
              w[field] = Number(w[field]) - amount;
            },
          };
          const txManager = {
            getRepository: (entity: any) => (entity === Wallet ? txWalletRepo : fakeTxRepo),
            // SAVEPOINT/ROLLBACK TO SAVEPOINT são no-op no "bolso" — o mutex
            // por carteira acima já serializa qualquer corrida pra MESMA
            // carteira, então o caminho 23505 (referências diferentes
            // colidindo, ou defesa de última linha) nunca precisa desfazer
            // nada aqui. A prova de que o SAVEPOINT real é indispensável
            // contra um Postgres de verdade está no teste anterior
            // ("corrida concorrente... devolve a transação vencedora") e no
            // comentário de withSettlementSavepoint.
            query: async () => undefined,
          };
          try {
            return await cb(txManager);
          } finally {
            release?.();
          }
        },
        walletsByOwner,
        transactions,
      };
    }

    it.each([10, 50, 100])('%i chamadas concorrentes de creditSettlement com a MESMA referência creditam só UMA vez', async (n) => {
      const pocket = buildPocketPostgres();
      mockWalletRepo.manager.transaction.mockImplementation(pocket.transaction);

      const calls = Array.from({ length: n }, () =>
        service.creditSettlement({
          ownerId: 'driver-concorrente', ownerType: WalletOwnerType.DRIVER, tenantId: 'tenant-A',
          amount: 80, referenceId: 'pay-concorrente-1', description: 'Repasse corrida (teste de concorrência)',
        }),
      );
      const results = await Promise.all(calls);

      // todas as N chamadas devolvem sucesso (nenhuma quebra com "current
      // transaction is aborted" nem qualquer outro erro não tratado)
      expect(results).toHaveLength(n);
      expect(results.every((r) => r !== null)).toBe(true);

      // só existe UMA WalletTransaction real pra esta referência — as outras
      // N-1 chamadas tiveram que enxergar a idempotência (either pela
      // checagem "already" após esperar o lock, either pela recuperação
      // 23505) e devolver a mesma linha, nunca criar uma segunda
      const wallet = pocket.walletsByOwner.get('driver-concorrente');
      expect(pocket.transactions).toHaveLength(1);
      expect(Number(wallet.balance)).toBe(80); // creditado exatamente 1x, nunca N x 80
      const winnerId = pocket.transactions[0].id;
      expect(results.every((r) => r?.id === winnerId)).toBe(true);
    });

    it.each([10, 50])('%i chamadas concorrentes com referências DIFERENTES pra mesma carteira: todas creditam, saldo final é a soma exata', async (n) => {
      const pocket = buildPocketPostgres();
      mockWalletRepo.manager.transaction.mockImplementation(pocket.transaction);

      const calls = Array.from({ length: n }, (_, i) =>
        service.creditSettlement({
          ownerId: 'driver-concorrente-2', ownerType: WalletOwnerType.DRIVER, tenantId: 'tenant-A',
          amount: 10, referenceId: `pay-concorrente-${i}`, description: 'Repasse corrida (teste de concorrência)',
        }),
      );
      const results = await Promise.all(calls);

      // todas as N chamadas resolveram com sucesso e cada uma devolveu sua
      // própria transação (nenhuma colidiu com outra referência)
      expect(results.every((r) => r !== null)).toBe(true);
      expect(new Set(results.map((r) => r?.id)).size).toBe(n);
      expect(pocket.transactions).toHaveLength(n); // cada referência distinta gera sua própria linha
      const wallet = pocket.walletsByOwner.get('driver-concorrente-2');
      expect(Number(wallet.balance)).toBe(n * 10); // nenhum incremento perdido (lost update) sob concorrência
      // balanceAfter de cada transação bate com o saldo real no momento em
      // que ela foi a única dona do lock — nunca um valor "adivinhado" a
      // partir de uma leitura obsoleta de outra transação concorrente
      const balancesAfter = pocket.transactions.map((t) => Number(t.balanceAfter)).sort((a, b) => a - b);
      const expected = Array.from({ length: n }, (_, i) => (i + 1) * 10);
      expect(balancesAfter).toEqual(expected);
    });
  });
});
