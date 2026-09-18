import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { MarketingService } from './marketing.service';
import { MarketingCampaign } from './entities/campaign.entity';
import { MarketingCashback, MarketingValueType } from './entities/cashback.entity';
import { MarketingLoyaltyProgram } from './entities/loyalty-program.entity';
import { MarketingReferralProgram } from './entities/referral-program.entity';
import { MarketingAutoPromotion, PromotionAction, PromotionTrigger } from './entities/auto-promotion.entity';
import { MarketingDriverBonus, DriverBonusGoalType } from './entities/driver-bonus.entity';
import { MarketingSegment } from './entities/segment.entity';
import { MarketingCalendarEvent } from './entities/calendar-event.entity';
import { MarketingDriverBonusReward } from './entities/driver-bonus-reward.entity';
import { MarketingLoyaltyRedemption } from './entities/loyalty-redemption.entity';
import { MarketingAutoPromotionDispatch } from './entities/auto-promotion-dispatch.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverOnlineSession } from '../motoristas/entities/driver-online-session.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { WalletsService } from '../wallets/wallets.service';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { CorridaStatus, Corrida } from '../corridas/entities/corrida.entity';

// Certificação Final de Evidências (Item 3 — cobertura real): antes deste
// arquivo, MarketingService (create()/update() com a correção de mass
// assignment, e os 5 motores de execução construídos nas duas últimas rodadas
// desta auditoria) tinha 0% de cobertura real de linha — só era exercitado
// via evidência ao vivo (Postgres/Redis reais), nunca por um teste
// permanente de regressão. Cobre o caminho crítico de cada um.

const mockQB: any = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getOne: jest.fn().mockResolvedValue(null),
  getMany: jest.fn().mockResolvedValue([]),
};

function makeRepo(extra: Record<string, unknown> = {}) {
  return {
    createQueryBuilder: jest.fn().mockReturnValue(mockQB),
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((v: unknown) => v),
    save: jest.fn((v: unknown) => Promise.resolve({ id: 'novo-id', ...(v as object) })),
    update: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    insert: jest.fn().mockResolvedValue({ identifiers: [{ id: 'dispatch-1' }] }),
    increment: jest.fn().mockResolvedValue(undefined),
    manager: { query: jest.fn().mockResolvedValue([{ corridas: '0', faturamento: '0', horas: '0' }]) },
    ...extra,
  };
}

describe('MarketingService — Certificação Final de Evidências (cobertura real)', () => {
  let service: MarketingService;
  let cashbackRepo: ReturnType<typeof makeRepo>;
  let driverBonusRepo: ReturnType<typeof makeRepo>;
  let driverBonusRewardRepo: ReturnType<typeof makeRepo>;
  let loyaltyRepo: ReturnType<typeof makeRepo>;
  let loyaltyRedemptionRepo: ReturnType<typeof makeRepo>;
  let autoPromoRepo: ReturnType<typeof makeRepo>;
  let autoPromoDispatchRepo: ReturnType<typeof makeRepo>;
  let passageiroRepo: ReturnType<typeof makeRepo>;
  let motoristaRepo: ReturnType<typeof makeRepo>;
  let onlineSessionRepo: ReturnType<typeof makeRepo>;
  let walletsService: { creditSettlement: jest.Mock; jaLiquidado: jest.Mock };
  let notificationsService: { create: jest.Mock };
  let auditLogsService: { log: jest.Mock };

  const corrida = { id: 'corrida-1', tenantId: 'tenant-A', passageiroId: 'pax-1', motoristaId: 'mot-1' } as Corrida;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockQB.getOne.mockResolvedValue(null);
    mockQB.getMany.mockResolvedValue([]);

    cashbackRepo = makeRepo();
    driverBonusRepo = makeRepo();
    driverBonusRewardRepo = makeRepo();
    loyaltyRepo = makeRepo();
    loyaltyRedemptionRepo = makeRepo();
    autoPromoRepo = makeRepo();
    autoPromoDispatchRepo = makeRepo();
    passageiroRepo = makeRepo();
    motoristaRepo = makeRepo();
    onlineSessionRepo = makeRepo();

    walletsService = { creditSettlement: jest.fn().mockResolvedValue({ id: 'tx-1' }), jaLiquidado: jest.fn().mockResolvedValue(false) };
    notificationsService = { create: jest.fn().mockResolvedValue(undefined) };
    auditLogsService = { log: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MarketingService,
        { provide: getRepositoryToken(MarketingCampaign), useValue: makeRepo() },
        { provide: getRepositoryToken(MarketingCashback), useValue: cashbackRepo },
        { provide: getRepositoryToken(MarketingLoyaltyProgram), useValue: loyaltyRepo },
        { provide: getRepositoryToken(MarketingReferralProgram), useValue: makeRepo() },
        { provide: getRepositoryToken(MarketingAutoPromotion), useValue: autoPromoRepo },
        { provide: getRepositoryToken(MarketingDriverBonus), useValue: driverBonusRepo },
        { provide: getRepositoryToken(MarketingSegment), useValue: makeRepo() },
        { provide: getRepositoryToken(MarketingCalendarEvent), useValue: makeRepo() },
        { provide: getRepositoryToken(MarketingDriverBonusReward), useValue: driverBonusRewardRepo },
        { provide: getRepositoryToken(MarketingLoyaltyRedemption), useValue: loyaltyRedemptionRepo },
        { provide: getRepositoryToken(MarketingAutoPromotionDispatch), useValue: autoPromoDispatchRepo },
        { provide: getRepositoryToken(Passageiro), useValue: passageiroRepo },
        { provide: getRepositoryToken(Motorista), useValue: motoristaRepo },
        { provide: getRepositoryToken(DriverOnlineSession), useValue: onlineSessionRepo },
        { provide: AuditLogsService, useValue: auditLogsService },
        { provide: WalletsService, useValue: walletsService },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    service = module.get(MarketingService);
  });

  describe('fábrica CRUD — correção de mass assignment', () => {
    it('create() nunca deixa o cliente escolher id/tenantId', async () => {
      await service.cashbacks.create('tenant-A', { id: 'id-de-outro-tenant', tenantId: 'tenant-B', nome: 'Cashback X' } as any, 'user-1');
      const criado = (cashbackRepo.create as jest.Mock).mock.calls[0][0];
      expect(criado.id).toBeUndefined();
      expect(criado.tenantId).toBe('tenant-A');
    });

    it('update() nunca deixa o cliente mover o registro pra outro tenant', async () => {
      cashbackRepo.findOne.mockResolvedValueOnce({ id: 'c1', tenantId: 'tenant-A' });
      await service.cashbacks.update('c1', { tenantId: 'tenant-B', valor: 99 } as any, 'tenant-A', 'user-1');
      const payload = (cashbackRepo.update as jest.Mock).mock.calls[0][1];
      expect(payload.tenantId).toBeUndefined();
      expect(payload.valor).toBe(99);
    });

    it('update() lança NotFoundException fora do escopo do tenant', async () => {
      cashbackRepo.findOne.mockResolvedValueOnce(null);
      await expect(service.cashbacks.update('c1', { valor: 1 } as any, 'tenant-B')).rejects.toThrow(NotFoundException);
    });
  });

  describe('avaliarBonusMotoristaSeElegivel', () => {
    const campanha = {
      id: 'bonus-1', tenantId: 'tenant-A', nome: 'Meta 10 corridas', ativo: true,
      metaTipo: DriverBonusGoalType.META_CORRIDAS, metaValor: 10, recompensaValor: 25,
      periodoInicio: '2026-01-01', periodoFim: '2026-12-31',
    };

    it('credita a carteira quando a meta é batida e ainda não foi premiado', async () => {
      driverBonusRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([campanha]) });
      driverBonusRewardRepo.findOne.mockResolvedValueOnce(null);
      driverBonusRewardRepo.manager.query.mockResolvedValueOnce([{ corridas: '12', faturamento: '0' }]);
      motoristaRepo.findOne.mockResolvedValueOnce({ id: 'mot-1', userId: 'user-mot-1' });

      await service.avaliarBonusMotoristaSeElegivel(corrida);

      expect(walletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({ amount: 25, referenceId: 'bonus-1', type: TransactionType.BONUS }));
      expect(driverBonusRewardRepo.save).toHaveBeenCalled();
      expect(notificationsService.create).toHaveBeenCalled();
    });

    it('nunca credita duas vezes o mesmo motorista na mesma campanha', async () => {
      driverBonusRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([campanha]) });
      driverBonusRewardRepo.findOne.mockResolvedValueOnce({ id: 'reward-existente' });

      await service.avaliarBonusMotoristaSeElegivel(corrida);

      expect(walletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('não credita quando o progresso ainda não bateu a meta', async () => {
      driverBonusRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([campanha]) });
      driverBonusRewardRepo.findOne.mockResolvedValueOnce(null);
      driverBonusRewardRepo.manager.query.mockResolvedValueOnce([{ corridas: '3', faturamento: '0' }]);

      await service.avaliarBonusMotoristaSeElegivel(corrida);

      expect(walletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('sem motoristaId na corrida, não avalia nada', async () => {
      await service.avaliarBonusMotoristaSeElegivel({ ...corrida, motoristaId: undefined } as any);
      expect(driverBonusRepo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('avaliarFidelidadeSeElegivel', () => {
    const programa = {
      id: 'prog-1', tenantId: 'tenant-A', ativo: true,
      niveis: [{ corridasNecessarias: 10, recompensaTipo: 'CUPOM', recompensaDescricao: '10% de desconto' }],
    };

    it('registra o nível alcançado e notifica quando ainda não foi concedido', async () => {
      loyaltyRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getOne: jest.fn().mockResolvedValue(programa) });
      passageiroRepo.findOne.mockResolvedValueOnce({ id: 'pax-1', totalRides: 15, userId: 'user-pax-1' });
      loyaltyRedemptionRepo.findOne.mockResolvedValueOnce(null);

      await service.avaliarFidelidadeSeElegivel(corrida);

      expect(loyaltyRedemptionRepo.save).toHaveBeenCalled();
      expect(notificationsService.create).toHaveBeenCalled();
    });

    it('nunca concede o mesmo nível duas vezes', async () => {
      loyaltyRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getOne: jest.fn().mockResolvedValue(programa) });
      passageiroRepo.findOne.mockResolvedValueOnce({ id: 'pax-1', totalRides: 15, userId: 'user-pax-1' });
      loyaltyRedemptionRepo.findOne.mockResolvedValueOnce({ id: 'redemption-existente' });

      await service.avaliarFidelidadeSeElegivel(corrida);

      expect(loyaltyRedemptionRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('avaliarAutoPromocoesRideTrigger — PRIMEIRA_CORRIDA e META_CORRIDAS', () => {
    it('dispara PRIMEIRA_CORRIDA quando totalRides === 1', async () => {
      const promo = { id: 'promo-1', gatilho: PromotionTrigger.PRIMEIRA_CORRIDA, acao: PromotionAction.ENVIAR_CUPOM, nome: 'Bem-vindo', detalheAcao: null, metaCorridas: null };
      passageiroRepo.findOne.mockResolvedValueOnce({ id: 'pax-1', totalRides: 1, userId: 'user-pax-1' });
      autoPromoRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([promo]) });
      autoPromoDispatchRepo.findOne.mockResolvedValueOnce(null);

      await service.avaliarAutoPromocoesRideTrigger(corrida);

      expect(autoPromoDispatchRepo.insert).toHaveBeenCalledWith(expect.objectContaining({ promotionId: 'promo-1', ciclo: 'TOTAL' }));
      expect(notificationsService.create).toHaveBeenCalled();
    });

    it('dispara META_CORRIDAS quando o total acumulado cruza a meta configurada', async () => {
      const promo = { id: 'promo-2', gatilho: PromotionTrigger.META_CORRIDAS, acao: PromotionAction.ENVIAR_PUSH, nome: 'Meta 50', detalheAcao: 'Parabéns!', metaCorridas: 50 };
      passageiroRepo.findOne.mockResolvedValueOnce({ id: 'pax-1', totalRides: 51, userId: 'user-pax-1' });
      autoPromoRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([promo]) });
      autoPromoDispatchRepo.findOne.mockResolvedValueOnce(null);

      await service.avaliarAutoPromocoesRideTrigger(corrida);

      expect(autoPromoDispatchRepo.insert).toHaveBeenCalledWith(expect.objectContaining({ promotionId: 'promo-2' }));
    });

    it('não dispara META_CORRIDAS sem meta configurada no cadastro (nunca inventa threshold)', async () => {
      const promo = { id: 'promo-3', gatilho: PromotionTrigger.META_CORRIDAS, acao: PromotionAction.ENVIAR_PUSH, nome: 'Sem meta', detalheAcao: null, metaCorridas: null };
      passageiroRepo.findOne.mockResolvedValueOnce({ id: 'pax-1', totalRides: 999, userId: 'user-pax-1' });
      autoPromoRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([promo]) });

      await service.avaliarAutoPromocoesRideTrigger(corrida);

      expect(autoPromoDispatchRepo.insert).not.toHaveBeenCalled();
    });

    it('não redispara um gatilho já disparado (ciclo TOTAL)', async () => {
      const promo = { id: 'promo-1', gatilho: PromotionTrigger.PRIMEIRA_CORRIDA, acao: PromotionAction.ENVIAR_CUPOM, nome: 'Bem-vindo', detalheAcao: null, metaCorridas: null };
      passageiroRepo.findOne.mockResolvedValueOnce({ id: 'pax-1', totalRides: 1, userId: 'user-pax-1' });
      autoPromoRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([promo]) });
      autoPromoDispatchRepo.findOne.mockResolvedValueOnce({ id: 'ja-disparado' });

      await service.avaliarAutoPromocoesRideTrigger(corrida);

      expect(autoPromoDispatchRepo.insert).not.toHaveBeenCalled();
    });
  });

  describe('avaliarAutoPromocoesDiario — SEM_CORRIDA_Nd e ANIVERSARIO (scheduler)', () => {
    it('avalia SEM_CORRIDA_7D via SQL real (interval calculado no banco) e dispara pros candidatos', async () => {
      const promo = { id: 'promo-sc7', tenantId: 'tenant-A', gatilho: PromotionTrigger.SEM_CORRIDA_7D, acao: PromotionAction.ENVIAR_PUSH, nome: 'Sentimos sua falta', detalheAcao: null };
      autoPromoRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([promo]) });
      autoPromoRepo.manager.query.mockResolvedValueOnce([{ id: 'pax-1', userId: 'user-pax-1', ciclo: '2026-09-09' }]);

      const resultado = await service.avaliarAutoPromocoesDiario();

      expect(autoPromoRepo.manager.query).toHaveBeenCalledWith(expect.stringContaining('last_ride_at'), ['tenant-A', 'promo-sc7', 7]);
      expect(autoPromoDispatchRepo.insert).toHaveBeenCalledWith(expect.objectContaining({ ciclo: '2026-09-09' }));
      expect(resultado).toEqual({ promocoesAvaliadas: 1, disparos: 1 });
    });

    it('avalia ANIVERSARIO via SQL real (mês/dia batendo com hoje)', async () => {
      const promo = { id: 'promo-aniv', tenantId: 'tenant-A', gatilho: PromotionTrigger.ANIVERSARIO, acao: PromotionAction.ENVIAR_PUSH, nome: 'Feliz aniversário', detalheAcao: null };
      autoPromoRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([promo]) });
      autoPromoRepo.manager.query.mockResolvedValueOnce([{ id: 'pax-2', userId: 'user-pax-2', ciclo: '2026' }]);

      const resultado = await service.avaliarAutoPromocoesDiario();

      expect(autoPromoRepo.manager.query).toHaveBeenCalledWith(expect.stringContaining('birth_date'), ['tenant-A', 'promo-aniv']);
      expect(resultado.disparos).toBe(1);
    });

    it('idempotência: um INSERT que colide (23505) não conta como disparo novo', async () => {
      const promo = { id: 'promo-sc7', tenantId: 'tenant-A', gatilho: PromotionTrigger.SEM_CORRIDA_7D, acao: PromotionAction.ENVIAR_PUSH, nome: 'X', detalheAcao: null };
      autoPromoRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([promo]) });
      autoPromoRepo.manager.query.mockResolvedValueOnce([{ id: 'pax-1', userId: 'user-pax-1', ciclo: '2026-09-09' }]);
      autoPromoDispatchRepo.insert.mockRejectedValueOnce({ code: '23505' });

      const resultado = await service.avaliarAutoPromocoesDiario();

      expect(resultado).toEqual({ promocoesAvaliadas: 1, disparos: 0 });
      expect(notificationsService.create).not.toHaveBeenCalled();
      expect(auditLogsService.log).not.toHaveBeenCalled();
    });

    it('sem promoções de calendário ativas, não consulta candidatos nem dispara nada', async () => {
      autoPromoRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getMany: jest.fn().mockResolvedValue([]) });

      const resultado = await service.avaliarAutoPromocoesDiario();

      expect(resultado).toEqual({ promocoesAvaliadas: 0, disparos: 0 });
      expect(autoPromoRepo.manager.query).not.toHaveBeenCalled();
    });
  });

  describe('aplicarCashbackSeElegivel', () => {
    const campanha = {
      id: 'cb-1', tenantId: 'tenant-A', nome: 'Cashback 10%', ativo: true,
      tipo: MarketingValueType.PERCENTUAL, valor: 10, valorMaximo: null,
      quantidadeMaxima: null, vezesUtilizado: 0,
    };

    it('credita a carteira do passageiro quando há campanha ativa', async () => {
      cashbackRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getOne: jest.fn().mockResolvedValue(campanha) });
      passageiroRepo.findOne.mockResolvedValueOnce({ id: 'pax-1', userId: 'user-pax-1' });

      await service.aplicarCashbackSeElegivel(corrida, 100);

      expect(walletsService.creditSettlement).toHaveBeenCalledWith(expect.objectContaining({ amount: 10, type: TransactionType.CASHBACK }));
      expect(cashbackRepo.increment).toHaveBeenCalledTimes(2);
    });

    it('respeita o cap global da campanha (quantidadeMaxima)', async () => {
      cashbackRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getOne: jest.fn().mockResolvedValue({ ...campanha, quantidadeMaxima: 5, vezesUtilizado: 5 }) });

      await service.aplicarCashbackSeElegivel(corrida, 100);

      expect(walletsService.creditSettlement).not.toHaveBeenCalled();
    });

    it('nunca credita duas vezes a mesma corrida (checagem prévia de idempotência)', async () => {
      cashbackRepo.createQueryBuilder.mockReturnValueOnce({ ...mockQB, getOne: jest.fn().mockResolvedValue(campanha) });
      walletsService.jaLiquidado.mockResolvedValueOnce(true);

      await service.aplicarCashbackSeElegivel(corrida, 100);

      expect(walletsService.creditSettlement).not.toHaveBeenCalled();
    });
  });
});
