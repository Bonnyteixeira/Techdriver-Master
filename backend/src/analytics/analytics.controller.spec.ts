import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsRollupSchedulerService } from './analytics-rollup-scheduler.service';
import { AnalyticsCacheService } from './analytics-cache.service';
import { Role } from '../roles/roles.enum';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  getExecutivo: jest.fn(),
  getOperacional: jest.fn(),
  getFinanceiroReal: jest.fn(),
  getCorridasReal: jest.fn(),
  getMotoristas: jest.fn(),
  getPassageiros: jest.fn(),
  getFranquias: jest.fn(),
  getComparativos: jest.fn(),
};

const mockRollup = {
  status: jest.fn().mockResolvedValue({ dias: 10 }),
  reconciliar: jest.fn().mockResolvedValue({ ok: true, divergencias: [] }),
  backfill: jest.fn().mockResolvedValue({ dias: 5, primeiro: '2026-01-01', ultimo: '2026-01-05' }),
};
const mockRollupScheduler = {
  enfileirarBackfill: jest.fn().mockResolvedValue({ enfileirado: true, jobId: 'analytics-rollup-backfill' }),
  backfillEmAndamento: jest.fn().mockResolvedValue(false),
};
// Gate 12.1 — o cache é transparente: buildKey monta uma string, wrap só chama fn().
const mockCache = {
  buildKey: jest.fn((p: any) => `${p.tenantId ? `t:${p.tenantId}` : (p.isMaster ? 'rede' : 'nil')}:${p.method}:all`),
  wrap: jest.fn((_k: string, fn: () => any) => fn()),
};

describe('AnalyticsController', () => {
  let controller: AnalyticsController;
  const T_PROPRIA = '11111111-1111-4111-8111-111111111111';
  const T_OUTRO = '22222222-2222-4222-8222-222222222222';
  const matriz = { role: Role.MASTER_ADMIN, tenantId: null };
  const franquia = { role: Role.TENANT_ADMIN, tenantId: T_PROPRIA };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AnalyticsController],
      providers: [
        { provide: AnalyticsService, useValue: mockSvc },
        { provide: AnalyticsRollupService, useValue: mockRollup },
        { provide: AnalyticsRollupSchedulerService, useValue: mockRollupScheduler },
        { provide: AnalyticsCacheService, useValue: mockCache },
      ],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .compile();

    controller = module.get<AnalyticsController>(AnalyticsController);
    jest.clearAllMocks();
  });

  describe('executivo — resolução de escopo', () => {
    it('Matriz sem query vê a rede inteira (isMaster=true)', async () => {
      mockSvc.getExecutivo.mockResolvedValue({});
      await controller.executivo(matriz, undefined);
      expect(mockSvc.getExecutivo).toHaveBeenCalledWith(undefined, true);
    });

    it('franquia sempre usa o próprio tenantId (isMaster=false)', async () => {
      mockSvc.getExecutivo.mockResolvedValue({});
      await controller.executivo(franquia, T_OUTRO);
      expect(mockSvc.getExecutivo).toHaveBeenCalledWith(T_PROPRIA, false);
    });

    it('Gate 10 (G10-10) — ?tenantId não-UUID → 400, nunca chega ao SQL ::uuid', async () => {
      await expect(controller.executivo(matriz, "' OR 1=1 --")).rejects.toThrow('UUID');
      await expect(controller.executivo(matriz, 'nao-e-uuid')).rejects.toThrow('UUID');
      expect(mockSvc.getExecutivo).not.toHaveBeenCalled();
    });
  });

  it('operacional/financeiro/corridas/motoristas/passageiros delegam com o tenantId resolvido', async () => {
    mockSvc.getOperacional.mockResolvedValue({});
    await controller.operacional(franquia, undefined);
    expect(mockSvc.getOperacional).toHaveBeenCalledWith(T_PROPRIA);

    mockSvc.getFinanceiroReal.mockResolvedValue({});
    await controller.financeiro(franquia, undefined);
    expect(mockSvc.getFinanceiroReal).toHaveBeenCalledWith(T_PROPRIA, false);

    mockSvc.getCorridasReal.mockResolvedValue({});
    await controller.corridas(franquia, undefined);
    expect(mockSvc.getCorridasReal).toHaveBeenCalledWith(T_PROPRIA);

    mockSvc.getMotoristas.mockResolvedValue({});
    await controller.motoristas(franquia, undefined);
    expect(mockSvc.getMotoristas).toHaveBeenCalledWith(T_PROPRIA);

    mockSvc.getPassageiros.mockResolvedValue({});
    await controller.passageiros(franquia, undefined);
    expect(mockSvc.getPassageiros).toHaveBeenCalledWith(T_PROPRIA);
  });

  it('Gate 10.5 (G105-01) — financeiro repassa isMaster; franquia=false (não dispara as queries de rede), Matriz=true', async () => {
    mockSvc.getFinanceiroReal.mockResolvedValue({});
    await controller.financeiro(franquia, undefined);
    expect(mockSvc.getFinanceiroReal).toHaveBeenLastCalledWith(T_PROPRIA, false);
    await controller.financeiro(matriz, undefined);
    expect(mockSvc.getFinanceiroReal).toHaveBeenLastCalledWith(undefined, true);
  });

  describe('franquias — exclusivo de Matriz', () => {
    it('retorna os dados reais para Matriz', async () => {
      mockSvc.getFranquias.mockResolvedValue({ franquiasAtivas: 5 });
      const result = await controller.franquias(matriz);
      expect(mockSvc.getFranquias).toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: { franquiasAtivas: 5 } });
    });

    it('Gate 10 (G10-01) — franquia recebe 403, nunca 200 com payload vazio', async () => {
      await expect(controller.franquias(franquia)).rejects.toThrow('exclusivo da Matriz');
      expect(mockSvc.getFranquias).not.toHaveBeenCalled();
    });
  });

  describe('comparativos — exclusivo de Matriz', () => {
    it('retorna os dados reais para Matriz', async () => {
      mockSvc.getComparativos.mockResolvedValue([{ mes: '2026-06' }]);
      const result = await controller.comparativos(matriz);
      expect(result).toEqual({ success: true, data: [{ mes: '2026-06' }] });
    });

    it('Gate 10 (G10-01) — franquia recebe 403, nunca 200 com lista vazia', async () => {
      await expect(controller.comparativos(franquia)).rejects.toThrow('exclusivo da Matriz');
      expect(mockSvc.getComparativos).not.toHaveBeenCalled();
    });
  });

  describe('Gate 11 — endpoints de rollup', () => {
    it('rollup/status: Matriz → 200; franquia → 403', async () => {
      await expect(controller.rollupStatus(matriz, undefined)).resolves.toEqual({ success: true, data: { dias: 10, backfillEmAndamento: false } });
      await expect(controller.rollupStatus(franquia, undefined)).rejects.toThrow('Matriz');
    });

    it('rollup/status: tenantId não-UUID → 400', async () => {
      await expect(controller.rollupStatus(matriz, 'lixo')).rejects.toThrow('inválido');
    });

    it('rollup/reconciliacao: ADMIN_ROLES → 200 com {ok}; DRIVER → 403', async () => {
      await expect(controller.rollupReconciliacao(matriz, undefined)).resolves.toEqual({ success: true, data: { ok: true, divergencias: [] } });
      await expect(controller.rollupReconciliacao({ role: Role.DRIVER, tenantId: null }, undefined)).rejects.toThrow();
    });

    it('rollup/backfill: Matriz → 202 (job enfileirado); franquia → 403; data inválida → 400', async () => {
      await expect(controller.rollupBackfill(matriz, {})).resolves.toEqual({ success: true, data: { enfileirado: true, jobId: 'analytics-rollup-backfill' } });
      expect(mockRollupScheduler.enfileirarBackfill).toHaveBeenCalled();
      await expect(controller.rollupBackfill(franquia, {})).rejects.toThrow('Matriz');
      await expect(controller.rollupBackfill(matriz, { desde: 'ontem' })).rejects.toThrow('AAAA-MM-DD');
      // formato ok mas data de calendário impossível → 400 (antes ia como ::date pro Postgres = 500)
      await expect(controller.rollupBackfill(matriz, { ate: '2026-13-99' })).rejects.toThrow('inválida');
      await expect(controller.rollupBackfill(matriz, { desde: '2026-05-01', ate: '2026-04-01' })).rejects.toThrow('depois de ate');
    });
  });
});
