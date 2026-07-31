import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { RoyaltiesSchedulerService } from './royalties-scheduler.service';
import { FranchiseeRoyalty } from '../franchisees/entities/franchisee-royalty.entity';
import { FranchiseesService } from '../franchisees/franchisees.service';
import { WalletsService } from '../wallets/wallets.service';
import { ROYALTIES_QUEUE } from '../queue/queue.module';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// P2 (hardening): antes desta implementação o scheduler só calculava e
// logava o royalty — nunca gerava WalletTransaction real. Estes testes
// travam o comportamento novo: lançamento real, idempotente por período, e
// resiliente a erro isolado de uma franquia (não derruba as demais).

const mockRoyaltyRepo = { find: jest.fn() };
const mockFranchiseesService = { getFinancialSummary: jest.fn(), calculate: jest.fn() };
const mockWalletsService = { registrarRoyalty: jest.fn() };
const mockQueue = { add: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };

describe('RoyaltiesSchedulerService — Financial Settlement Engine (P2)', () => {
  let service: RoyaltiesSchedulerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoyaltiesSchedulerService,
        { provide: getRepositoryToken(FranchiseeRoyalty), useValue: mockRoyaltyRepo },
        { provide: FranchiseesService, useValue: mockFranchiseesService },
        { provide: WalletsService, useValue: mockWalletsService },
        { provide: getQueueToken(ROYALTIES_QUEUE), useValue: mockQueue },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
      ],
    }).compile();

    service = module.get(RoyaltiesSchedulerService);
    jest.clearAllMocks();
  });

  it('lança um WalletTransaction real de ROYALTY por franquia configurada, com referenceId idempotente por período', async () => {
    mockRoyaltyRepo.find.mockResolvedValue([{ tenantId: 'tenant-A' }, { tenantId: 'tenant-B' }]);
    mockFranchiseesService.getFinancialSummary.mockResolvedValue({ receitaBruta: 10000 });
    mockFranchiseesService.calculate.mockResolvedValue({ royaltyAmount: 500 });
    mockWalletsService.registrarRoyalty.mockResolvedValue({ id: 'tx-1' });

    const reports = await service.runMonthlyCalculation(3, 2026);

    expect(mockWalletsService.registrarRoyalty).toHaveBeenCalledWith('tenant-A', 500, 'royalty-tenant-A-2026-03', expect.any(String));
    expect(mockWalletsService.registrarRoyalty).toHaveBeenCalledWith('tenant-B', 500, 'royalty-tenant-B-2026-03', expect.any(String));
    expect(reports).toHaveLength(2);
    expect(reports.every((r) => r.lancado)).toBe(true);
    // P7 (hardening): lançamento de royalty precisa deixar trilha em audit_logs, não só log de aplicação.
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', action: 'ROYALTY_LANCAMENTO', resource: 'wallet_transactions' }));
    expect(mockAuditLogsService.log).toHaveBeenCalledTimes(2);
  });

  it('marca lancado=false quando não há valor de royalty a lançar (ex.: franquia sem faturamento no período)', async () => {
    mockRoyaltyRepo.find.mockResolvedValue([{ tenantId: 'tenant-A' }]);
    mockFranchiseesService.getFinancialSummary.mockResolvedValue({ receitaBruta: 0 });
    mockFranchiseesService.calculate.mockResolvedValue({ royaltyAmount: 0 });
    mockWalletsService.registrarRoyalty.mockResolvedValue(null); // amount 0 → no-op no service

    const reports = await service.runMonthlyCalculation(3, 2026);

    expect(reports[0].lancado).toBe(false);
    expect(mockAuditLogsService.log).not.toHaveBeenCalled();
  });

  it('erro ao processar uma franquia não impede o cálculo das demais', async () => {
    mockRoyaltyRepo.find.mockResolvedValue([{ tenantId: 'tenant-com-erro' }, { tenantId: 'tenant-ok' }]);
    mockFranchiseesService.getFinancialSummary
      .mockRejectedValueOnce(new Error('falha de conexão'))
      .mockResolvedValueOnce({ receitaBruta: 5000 });
    mockFranchiseesService.calculate.mockResolvedValue({ royaltyAmount: 250 });
    mockWalletsService.registrarRoyalty.mockResolvedValue({ id: 'tx-2' });

    const reports = await service.runMonthlyCalculation(3, 2026);

    expect(reports).toHaveLength(1);
    expect(reports[0].tenantId).toBe('tenant-ok');
  });

  it('reprocessar o mesmo mês é idempotente (mesmo referenceId nas duas chamadas)', async () => {
    mockRoyaltyRepo.find.mockResolvedValue([{ tenantId: 'tenant-A' }]);
    mockFranchiseesService.getFinancialSummary.mockResolvedValue({ receitaBruta: 10000 });
    mockFranchiseesService.calculate.mockResolvedValue({ royaltyAmount: 500 });
    mockWalletsService.registrarRoyalty.mockResolvedValue({ id: 'tx-1' }); // WalletsService já garante idempotência

    await service.runMonthlyCalculation(3, 2026);
    await service.runMonthlyCalculation(3, 2026);

    const chamadas = mockWalletsService.registrarRoyalty.mock.calls;
    expect(chamadas[0][2]).toBe(chamadas[1][2]); // mesmo referenceId nas duas rodadas
  });

  describe('onModuleInit — agendamento via BullMQ (P10 — hardening)', () => {
    it('registra um job repetível com jobId fixo (idempotente entre réplicas/restarts)', async () => {
      await service.onModuleInit();

      expect(mockQueue.add).toHaveBeenCalledWith(
        'run-monthly',
        {},
        { jobId: RoyaltiesSchedulerService.JOB_ID, repeat: { pattern: RoyaltiesSchedulerService.CRON_DIA_1_MEIA_NOITE } },
      );
    });

    it('o cron aponta para todo dia 1 às 00:00', () => {
      expect(RoyaltiesSchedulerService.CRON_DIA_1_MEIA_NOITE).toBe('0 0 1 * *');
    });
  });
});
