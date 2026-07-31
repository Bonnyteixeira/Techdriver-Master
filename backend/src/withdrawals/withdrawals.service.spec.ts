import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { WithdrawalsService } from './withdrawals.service';
import { WithdrawalRequest, WithdrawalStatus } from './entities/withdrawal-request.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { WalletTransaction } from '../wallets/entities/wallet-transaction.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';
import { MfaService } from '../auth/mfa.service';

const tenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'user-1' };
const otherTenantAdmin = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B', sub: 'user-2' };
const masterAdmin = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'user-3' };

function mockQb() {
  const qb: any = {};
  ['innerJoin', 'select', 'addSelect', 'orderBy', 'andWhere', 'where', 'skip', 'take'].forEach((m) => { qb[m] = jest.fn().mockReturnValue(qb); });
  qb.clone = jest.fn().mockReturnValue(qb);
  qb.getCount = jest.fn().mockResolvedValue(0);
  qb.getRawMany = jest.fn().mockResolvedValue([]);
  qb.getRawOne = jest.fn().mockResolvedValue({ total: '0', count: '0' });
  return qb;
}

const mockRepo = {
  findOne: jest.fn(), save: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn(),
  manager: { transaction: jest.fn() },
};
const mockWalletRepo = { findOne: jest.fn(), update: jest.fn() };
const mockTxRepo = { save: jest.fn(), create: jest.fn() };
const mockMotoristaRepo = { findOne: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockMfaService = { validateCode: jest.fn() };

describe('WithdrawalsService', () => {
  let service: WithdrawalsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WithdrawalsService,
        { provide: getRepositoryToken(WithdrawalRequest), useValue: mockRepo },
        { provide: getRepositoryToken(Wallet), useValue: mockWalletRepo },
        { provide: getRepositoryToken(WalletTransaction), useValue: mockTxRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristaRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: MfaService, useValue: mockMfaService },
      ],
    }).compile();

    service = module.get(WithdrawalsService);
    jest.clearAllMocks();
    mockRepo.create.mockImplementation((v) => v);
    mockRepo.save.mockImplementation((v) => Promise.resolve({ id: 'saque-1', ...v }));
    mockMfaService.validateCode.mockResolvedValue(true); // MFA válido por padrão nos testes que não são sobre MFA
    // solicitar/rejeitar/marcarPago rodam dentro de manager.transaction() (SELECT FOR
    // UPDATE) — o "manager" fake devolve os mesmos mocks de sempre por entidade.
    mockRepo.manager.transaction.mockImplementation(async (cb: any) =>
      cb({
        getRepository: (entity: any) => {
          if (entity === Wallet) return mockWalletRepo;
          if (entity === WalletTransaction) return mockTxRepo;
          return mockRepo;
        },
      }),
    );
  });

  describe('solicitar', () => {
    it('bloqueia o valor na carteira e cria a solicitação', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: 'chave@x.com' });

      const result = await service.solicitar({ driverId: 'mot-1', amount: 200 }, tenantAdmin);

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 300, balanceBlocked: 200 });
      expect(result.status).toBe(WithdrawalStatus.SOLICITADO);
      expect(result.pixKey).toBe('chave@x.com');
    });

    it('rejeita quando o saldo disponível é insuficiente', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 50, balanceBlocked: 0, pixKey: 'chave@x.com' });
      await expect(service.solicitar({ driverId: 'mot-1', amount: 200 }, tenantAdmin)).rejects.toThrow(BadRequestException);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });

    it('nega solicitação pra motorista de outro tenant', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A' });
      await expect(service.solicitar({ driverId: 'mot-1', amount: 200 }, otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    it('exige chave Pix quando a carteira não tem uma cadastrada e o pedido não informa', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: null });
      await expect(service.solicitar({ driverId: 'mot-1', amount: 200 }, tenantAdmin)).rejects.toThrow(BadRequestException);
    });
  });

  describe('aprovar / rejeitar / processar / marcarPago', () => {
    const saqueBase = { id: 'saque-1', tenantId: 'tenant-A', walletId: 'wallet-1', amount: 200, pixKey: 'x', status: WithdrawalStatus.SOLICITADO };

    it('aprovar move SOLICITADO → APROVADO', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase });
      const result = await service.aprovar('saque-1', tenantAdmin);
      expect(result.status).toBe(WithdrawalStatus.APROVADO);
      expect(result.aprovadoPor).toBe('user-1');
    });

    it('aprovar rejeita transição inválida (já pago)', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase, status: WithdrawalStatus.PAGO });
      await expect(service.aprovar('saque-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('rejeitar devolve o valor bloqueado pro saldo disponível', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 300, balanceBlocked: 200 });

      const result = await service.rejeitar('saque-1', 'documento inválido', tenantAdmin);

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 500, balanceBlocked: 0 });
      expect(result.status).toBe(WithdrawalStatus.REJEITADO);
      expect(result.motivoRejeicao).toBe('documento inválido');
    });

    it('processar exige status APROVADO', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase, status: WithdrawalStatus.SOLICITADO });
      await expect(service.processar('saque-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('marcarPago debita o saldo bloqueado e cria a transação de saque', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase, status: WithdrawalStatus.PROCESSANDO });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 300, balanceBlocked: 200 });
      mockTxRepo.create.mockImplementation((v: any) => v);

      const result = await service.marcarPago('saque-1', tenantAdmin, '123456');

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balanceBlocked: 0 });
      expect(mockTxRepo.save).toHaveBeenCalled();
      expect(result.status).toBe(WithdrawalStatus.PAGO);
    });

    describe('marcarPago — step-up MFA (P7 — hardening, doc/SECURITY.md §19)', () => {
      it('rejeita saque administrativo sem mfaCode, sem nem consultar a solicitação', async () => {
        await expect(service.marcarPago('saque-1', tenantAdmin, undefined)).rejects.toThrow(UnauthorizedException);
        expect(mockRepo.findOne).not.toHaveBeenCalled();
      });

      it('rejeita saque administrativo quando o código MFA é inválido', async () => {
        mockMfaService.validateCode.mockResolvedValue(false);
        await expect(service.marcarPago('saque-1', tenantAdmin, '000000')).rejects.toThrow(UnauthorizedException);
        expect(mockWalletRepo.update).not.toHaveBeenCalled();
      });
    });

    it('nega ação em saque de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase });
      await expect(service.aprovar('saque-1', otherTenantAdmin)).rejects.toThrow(ForbiddenException);
    });

    it('lança NotFoundException pra saque inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.aprovar('saque-x', tenantAdmin)).rejects.toThrow(NotFoundException);
    });

    it('MASTER_ADMIN opera em qualquer tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase });
      await expect(service.aprovar('saque-1', masterAdmin)).resolves.toBeDefined();
    });
  });

  describe('list / stats', () => {
    it('list escopa por tenant e devolve paginação', async () => {
      const qb = mockQb();
      mockRepo.createQueryBuilder.mockReturnValue(qb);
      const result = await service.list(tenantAdmin);
      expect(qb.andWhere).toHaveBeenCalledWith('w.tenant_id = :tenantId', { tenantId: 'tenant-A' });
      expect(result.meta.total).toBe(0);
    });

    it('stats agrega pendentes e pagos', async () => {
      const qb = mockQb();
      mockRepo.createQueryBuilder.mockReturnValue(qb);
      const result = await service.stats(tenantAdmin);
      expect(result).toEqual({ pendentesValor: 0, pendentesCount: 0, pagosValor: 0, pagosCount: 0 });
    });
  });
});
