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
const mockWalletsService = { registrarRoyalty: jest.fn(), somaRoyaltyRideSplit: jest.fn().mockResolvedValue(0) };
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

    // referenceId precisa ser um uuid valido (wallet_transactions.reference_id
    // e uuid no Postgres — achado real: a versao anterior passava a string
    // composta "royalty-tenant-A-2026-03" direto, o que quebrava com
    // "invalid input syntax for type uuid" pra qualquer franquia com
    // royaltyAmount > 0, mascarado pelo mock deste teste). Mesma entrada
    // (tenant+ano+mes) deve sempre gerar o mesmo uuid, por isso comparamos as
    // duas chamadas entre si em vez de fixar um valor esperado.
    // Gate 6.0 (F2): nada retido por corrida no período (mock → 0), então o
    // valor contratual inteiro (500) é lançado, marcado como ROYALTY_MONTHLY.
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(mockWalletsService.registrarRoyalty).toHaveBeenCalledWith('tenant-A', 500, expect.stringMatching(UUID_REGEX), expect.any(String), 'ROYALTY_MONTHLY');
    expect(mockWalletsService.registrarRoyalty).toHaveBeenCalledWith('tenant-B', 500, expect.stringMatching(UUID_REGEX), expect.any(String), 'ROYALTY_MONTHLY');
    expect(reports).toHaveLength(2);
    expect(reports.every((r) => r.lancado)).toBe(true);
    // P7 (hardening): lançamento de royalty precisa deixar trilha em audit_logs, não só log de aplicação.
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', action: 'ROYALTY_LANCAMENTO', resource: 'wallet_transactions' }));
    expect(mockAuditLogsService.log).toHaveBeenCalledTimes(2);
  });

  it('gera o mesmo referenceId ao reprocessar o mesmo período (idempotência real, não só no mock)', async () => {
    mockRoyaltyRepo.find.mockResolvedValue([{ tenantId: 'tenant-A' }]);
    mockFranchiseesService.getFinancialSummary.mockResolvedValue({ receitaBruta: 10000 });
    mockFranchiseesService.calculate.mockResolvedValue({ royaltyAmount: 500 });
    mockWalletsService.registrarRoyalty.mockResolvedValue({ id: 'tx-1' });

    await service.runMonthlyCalculation(3, 2026);
    const [, , primeiraReferenceId] = mockWalletsService.registrarRoyalty.mock.calls[0];

    jest.clearAllMocks();
    mockRoyaltyRepo.find.mockResolvedValue([{ tenantId: 'tenant-A' }]);
    mockFranchiseesService.getFinancialSummary.mockResolvedValue({ receitaBruta: 10000 });
    mockFranchiseesService.calculate.mockResolvedValue({ royaltyAmount: 500 });
    mockWalletsService.registrarRoyalty.mockResolvedValue({ id: 'tx-1' });

    await service.runMonthlyCalculation(3, 2026);
    const [, , segundaReferenceId] = mockWalletsService.registrarRoyalty.mock.calls[0];

    expect(segundaReferenceId).toBe(primeiraReferenceId);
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

  // Gate 6.0 — remediação F2: o fechamento mensal não pode recobrar o que a
  // liquidação por corrida já reteve (ROYALTY_RIDE_SPLIT). Só o resíduo entra.
  it('abate do royalty mensal o que já foi retido por corrida no período', async () => {
    mockRoyaltyRepo.find.mockResolvedValue([{ tenantId: 'tenant-A' }]);
    mockFranchiseesService.getFinancialSummary.mockResolvedValue({ receitaBruta: 10000 });
    mockFranchiseesService.calculate.mockResolvedValue({ royaltyAmount: 500 });
    mockWalletsService.somaRoyaltyRideSplit.mockResolvedValueOnce(320); // já retido por corrida
    mockWalletsService.registrarRoyalty.mockResolvedValue({ id: 'tx-1' });

    await service.runMonthlyCalculation(3, 2026);

    // 500 contratual − 320 já retido = 180 de resíduo
    expect(mockWalletsService.registrarRoyalty).toHaveBeenCalledWith('tenant-A', 180, expect.any(String), expect.any(String), 'ROYALTY_MONTHLY');
  });

  it('não lança nada no fechamento quando a retenção por corrida já cobriu o royalty contratual', async () => {
    mockRoyaltyRepo.find.mockResolvedValue([{ tenantId: 'tenant-A' }]);
    mockFranchiseesService.getFinancialSummary.mockResolvedValue({ receitaBruta: 10000 });
    mockFranchiseesService.calculate.mockResolvedValue({ royaltyAmount: 500 });
    mockWalletsService.somaRoyaltyRideSplit.mockResolvedValueOnce(500); // exatamente coberto

    const reports = await service.runMonthlyCalculation(3, 2026);

    expect(mockWalletsService.registrarRoyalty).not.toHaveBeenCalled();
    expect(reports[0].lancado).toBe(false);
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
