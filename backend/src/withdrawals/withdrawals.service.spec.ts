import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { WithdrawalsService } from './withdrawals.service';
import { WithdrawalRequest, WithdrawalStatus } from './entities/withdrawal-request.entity';
import { Wallet } from '../wallets/entities/wallet.entity';
import { WalletTransaction } from '../wallets/entities/wallet-transaction.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverPixKey } from '../motoristas/entities/driver-pix-key.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';
import { MfaService } from '../auth/mfa.service';
import { NotificationsService } from '../notifications/notifications.service';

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
  qb.getMany = jest.fn().mockResolvedValue([]);
  return qb;
}

const mockRepo = {
  findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn(), createQueryBuilder: jest.fn(),
  manager: { transaction: jest.fn() },
};
const mockWalletRepo = { findOne: jest.fn(), update: jest.fn() };
const mockTxRepo = { save: jest.fn(), create: jest.fn() };
const mockMotoristaRepo = { findOne: jest.fn() };
const mockPixKeyRepo = { findOne: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockMfaService = { validateCode: jest.fn() };
const mockNotifications = { notifyWithPush: jest.fn() };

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
        { provide: getRepositoryToken(DriverPixKey), useValue: mockPixKeyRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: MfaService, useValue: mockMfaService },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get(WithdrawalsService);
    jest.clearAllMocks();
    mockRepo.create.mockImplementation((v) => v);
    mockRepo.save.mockImplementation((v) => Promise.resolve({ id: 'saque-1', ...v }));
    mockRepo.update.mockResolvedValue({ affected: 1 }); // TD-A08: claim atômico vence por padrão
    mockMfaService.validateCode.mockResolvedValue(true); // MFA válido por padrão nos testes que não são sobre MFA
    mockNotifications.notifyWithPush.mockResolvedValue(undefined);
    mockPixKeyRepo.findOne.mockResolvedValue(null); // sem chave principal cadastrada por padrão — cai nos fallbacks legados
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

    it('exige chave Pix quando nem a carteira nem o motorista têm uma cadastrada e o pedido não informa', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A', pixKey: null });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: null });
      await expect(service.solicitar({ driverId: 'mot-1', amount: 200 }, tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('usa a chave Pix cadastrada no autocadastro (Motorista.pixKey) quando a carteira não tem uma própria', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A', pixKey: 'chave-do-cadastro@x.com' });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: null });

      const result = await service.solicitar({ driverId: 'mot-1', amount: 200 }, tenantAdmin);

      expect(result.pixKey).toBe('chave-do-cadastro@x.com');
    });

    it('prioriza a chave Pix Principal de Formas de Recebimento sobre wallet.pixKey e Motorista.pixKey (BR-REC-006)', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A', pixKey: 'chave-do-cadastro@x.com' });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: 'chave-da-carteira@x.com' });
      mockPixKeyRepo.findOne.mockResolvedValue({ id: 'pix-1', driverId: 'mot-1', keyValue: 'chave-principal@x.com', isPrincipal: true });

      const result = await service.solicitar({ driverId: 'mot-1', amount: 200 }, tenantAdmin);

      expect(result.pixKey).toBe('chave-principal@x.com');
    });

    // Certificação de produção (Financeiro — fechamento Go-Live, achado real):
    // dto.pixKey (informado no pedido) tem prioridade sobre a chave Principal
    // cadastrada — legítimo, mas precisa ficar visível pra quem aprova, não
    // silencioso (uma sessão comprometida podia redirecionar o saque pra uma
    // chave nunca cadastrada na plataforma).
    describe('pixKeyDivergente (achado real — desvio de destino do saque)', () => {
      it('marca pixKeyDivergente quando o pixKey do pedido é diferente da chave Principal cadastrada', async () => {
        mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A', pixKey: 'chave-do-cadastro@x.com' });
        mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: 'chave-da-carteira@x.com' });
        mockPixKeyRepo.findOne.mockResolvedValue({ id: 'pix-1', driverId: 'mot-1', keyValue: 'chave-principal@x.com', isPrincipal: true });

        const result = await service.solicitar({ driverId: 'mot-1', amount: 200, pixKey: 'chave-de-terceiro@x.com' }, tenantAdmin);

        expect(result.pixKey).toBe('chave-de-terceiro@x.com');
        expect(result.pixKeyDivergente).toBe(true);
      });

      it('não marca pixKeyDivergente quando o pixKey do pedido é IGUAL à chave já cadastrada', async () => {
        mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A' });
        mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: 'chave@x.com' });

        const result = await service.solicitar({ driverId: 'mot-1', amount: 200, pixKey: 'chave@x.com' }, tenantAdmin);

        expect(result.pixKeyDivergente).toBe(false);
      });

      it('não marca pixKeyDivergente quando nenhuma chave estava cadastrada antes (primeiro cadastro via saque)', async () => {
        mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A', pixKey: null });
        mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: null });

        const result = await service.solicitar({ driverId: 'mot-1', amount: 200, pixKey: 'primeira-chave@x.com' }, tenantAdmin);

        expect(result.pixKeyDivergente).toBe(false);
      });

      it('não marca pixKeyDivergente quando o pedido não informa pixKey nenhum (usa a chave cadastrada)', async () => {
        mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', tenantId: 'tenant-A' });
        mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: 'chave@x.com' });

        const result = await service.solicitar({ driverId: 'mot-1', amount: 200 }, tenantAdmin);

        expect(result.pixKeyDivergente).toBe(false);
      });
    });
  });

  describe('solicitarComoMotorista', () => {
    it('resolve o motorista pelo JWT e solicita saque em nome dele mesmo', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', userId: 'user-1', tenantId: 'tenant-A' });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 500, balanceBlocked: 0, pixKey: 'chave@x.com' });

      const result = await service.solicitarComoMotorista('user-1', 200);

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 300, balanceBlocked: 200 });
      expect(result.driverId).toBe('mot-1');
    });

    it('lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(null);
      await expect(service.solicitarComoMotorista('user-1', 200)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('listMinhas', () => {
    it('filtra sempre pelo motorista resolvido do JWT, nunca por driverId de fora', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'mot-1', userId: 'user-1', tenantId: 'tenant-A' });
      const qb = mockQb();
      mockRepo.createQueryBuilder.mockReturnValue(qb);

      await service.listMinhas('user-1');

      expect(qb.where).toHaveBeenCalledWith('w.driver_id = :driverId', { driverId: 'mot-1' });
    });

    it('lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristaRepo.findOne.mockResolvedValue(null);
      await expect(service.listMinhas('user-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('aprovar / rejeitar / processar / marcarPago', () => {
    const saqueBase = { id: 'saque-1', tenantId: 'tenant-A', walletId: 'wallet-1', amount: 200, pixKey: 'x', status: WithdrawalStatus.SOLICITADO };

    it('aprovar move SOLICITADO → APROVADO (via claim atômico) e recarrega', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ ...saqueBase })
        .mockResolvedValueOnce({ ...saqueBase, status: WithdrawalStatus.APROVADO, aprovadoPor: 'user-1' });
      const result = await service.aprovar('saque-1', tenantAdmin);
      expect(mockRepo.update).toHaveBeenCalledWith(
        { id: 'saque-1', status: expect.anything() },
        expect.objectContaining({ status: WithdrawalStatus.APROVADO, aprovadoPor: 'user-1' }),
      );
      expect(result.status).toBe(WithdrawalStatus.APROVADO);
    });

    it('TD-A08: aprovar quando o claim não afeta linha (status já mudou) → 400, sem efeito', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase });
      mockRepo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.aprovar('saque-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('rejeitar exige MFA step-up (TD-A08)', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase });
      await expect(service.rejeitar('saque-1', 'motivo x', tenantAdmin, undefined)).rejects.toThrow(UnauthorizedException);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });

    it('rejeitar devolve o valor bloqueado pro saldo disponível (com MFA)', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ ...saqueBase })
        .mockResolvedValueOnce({ ...saqueBase, status: WithdrawalStatus.REJEITADO, motivoRejeicao: 'documento inválido' });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 300, balanceBlocked: 200 });

      const result = await service.rejeitar('saque-1', 'documento inválido', tenantAdmin, '123456');

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balance: 500, balanceBlocked: 0 });
      expect(result.status).toBe(WithdrawalStatus.REJEITADO);
    });

    it('TD-A08: rejeitar concorrente que perde o claim NÃO devolve saldo de novo', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase });
      mockRepo.update.mockResolvedValueOnce({ affected: 0 }); // outra transição já venceu
      await expect(service.rejeitar('saque-1', 'motivo', tenantAdmin, '123456')).rejects.toThrow(BadRequestException);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
    });

    it('processar exige status APROVADO (claim não afeta linha)', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase, status: WithdrawalStatus.SOLICITADO });
      mockRepo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.processar('saque-1', tenantAdmin)).rejects.toThrow(BadRequestException);
    });

    it('marcarPago debita o saldo bloqueado e cria a transação de saque', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ ...saqueBase, status: WithdrawalStatus.PROCESSANDO })
        .mockResolvedValueOnce({ ...saqueBase, status: WithdrawalStatus.PAGO });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 300, balanceBlocked: 200 });
      mockTxRepo.create.mockImplementation((v: any) => v);

      const result = await service.marcarPago('saque-1', tenantAdmin, '123456');

      expect(mockWalletRepo.update).toHaveBeenCalledWith('wallet-1', { balanceBlocked: 0 });
      expect(mockTxRepo.save).toHaveBeenCalled();
      expect(result.status).toBe(WithdrawalStatus.PAGO);
    });

    // PUSH-07 (RN-070): saque resolvido à mão não avisava o motorista.
    it.each([
      ['marcarPago', WithdrawalStatus.PROCESSANDO, WithdrawalStatus.PAGO, (s: WithdrawalsService) => s.marcarPago('saque-1', tenantAdmin, '123456'), 'Saque concluído'],
      ['rejeitar', WithdrawalStatus.SOLICITADO, WithdrawalStatus.REJEITADO, (s: WithdrawalsService) => s.rejeitar('saque-1', 'dados divergentes', tenantAdmin, '123456'), 'Saque não aprovado'],
    ])('PUSH-07 — %s notifica o motorista por push depois do commit', async (_n, origem, alvo, acao, titulo) => {
      mockRepo.findOne
        .mockResolvedValueOnce({ ...saqueBase, status: origem })
        .mockResolvedValueOnce({ ...saqueBase, driverId: 'drv-1', status: alvo });
      mockWalletRepo.findOne.mockResolvedValue({ id: 'wallet-1', balance: 300, balanceBlocked: 200 });
      mockTxRepo.create.mockImplementation((v: any) => v);
      mockMotoristaRepo.findOne.mockResolvedValue({ id: 'drv-1', userId: 'user-mot' });

      await acao(service);
      await new Promise((r) => setImmediate(r));

      expect(mockNotifications.notifyWithPush).toHaveBeenCalledWith('user-mot', 'tenant-A', titulo, expect.any(String), 'saque-1', 'withdrawal');
    });

    it('PUSH-07 — claim perdido não notifica', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase, status: WithdrawalStatus.APROVADO });
      mockRepo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.marcarPago('saque-1', tenantAdmin, '123456')).rejects.toThrow(BadRequestException);
      expect(mockNotifications.notifyWithPush).not.toHaveBeenCalled();
    });

    it('TD-A08: marcarPago que perde o claim NÃO debita a carteira nem cria transação', async () => {
      mockRepo.findOne.mockResolvedValue({ ...saqueBase, status: WithdrawalStatus.APROVADO });
      mockRepo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.marcarPago('saque-1', tenantAdmin, '123456')).rejects.toThrow(BadRequestException);
      expect(mockWalletRepo.update).not.toHaveBeenCalled();
      expect(mockTxRepo.save).not.toHaveBeenCalled();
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
