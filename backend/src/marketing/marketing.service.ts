import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { MarketingCampaign } from './entities/campaign.entity';
import { MarketingCashback, MarketingValueType } from './entities/cashback.entity';
import { MarketingLoyaltyProgram } from './entities/loyalty-program.entity';
import { MarketingReferralProgram } from './entities/referral-program.entity';
import { MarketingAutoPromotion } from './entities/auto-promotion.entity';
import { MarketingDriverBonus } from './entities/driver-bonus.entity';
import { MarketingSegment } from './entities/segment.entity';
import { MarketingCalendarEvent } from './entities/calendar-event.entity';
import { MarketingDriverBonusReward } from './entities/driver-bonus-reward.entity';
import { MarketingLoyaltyRedemption } from './entities/loyalty-redemption.entity';
import { MarketingAutoPromotionDispatch } from './entities/auto-promotion-dispatch.entity';
import { PromotionAction, PromotionTrigger } from './entities/auto-promotion.entity';
import { DriverBonusGoalType } from './entities/driver-bonus.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { DriverOnlineSession } from '../motoristas/entities/driver-online-session.entity';
import type { Corrida } from '../corridas/entities/corrida.entity';
import { CorridaStatus } from '../corridas/entities/corrida.entity';

@Injectable()
export class MarketingService {
  constructor(
    @InjectRepository(MarketingCampaign) private readonly campaignRepo: Repository<MarketingCampaign>,
    @InjectRepository(MarketingCashback) private readonly cashbackRepo: Repository<MarketingCashback>,
    @InjectRepository(MarketingLoyaltyProgram) private readonly loyaltyRepo: Repository<MarketingLoyaltyProgram>,
    @InjectRepository(MarketingReferralProgram) private readonly referralRepo: Repository<MarketingReferralProgram>,
    @InjectRepository(MarketingAutoPromotion) private readonly autoPromoRepo: Repository<MarketingAutoPromotion>,
    @InjectRepository(MarketingDriverBonus) private readonly driverBonusRepo: Repository<MarketingDriverBonus>,
    @InjectRepository(MarketingSegment) private readonly segmentRepo: Repository<MarketingSegment>,
    @InjectRepository(MarketingCalendarEvent) private readonly calendarRepo: Repository<MarketingCalendarEvent>,
    @InjectRepository(MarketingDriverBonusReward) private readonly driverBonusRewardRepo: Repository<MarketingDriverBonusReward>,
    @InjectRepository(MarketingLoyaltyRedemption) private readonly loyaltyRedemptionRepo: Repository<MarketingLoyaltyRedemption>,
    @InjectRepository(MarketingAutoPromotionDispatch) private readonly autoPromoDispatchRepo: Repository<MarketingAutoPromotionDispatch>,
    @InjectRepository(Passageiro) private readonly passageiroRepo: Repository<Passageiro>,
    @InjectRepository(Motorista) private readonly motoristaRepo: Repository<Motorista>,
    @InjectRepository(DriverOnlineSession) private readonly onlineSessionRepo: Repository<DriverOnlineSession>,
    private readonly auditLogsService: AuditLogsService,
    private readonly walletsService: WalletsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private audit(tenantId: string, userId: string | undefined, action: string, resourceId: string) {
    return this.auditLogsService.log({ tenantId, userId, action, resource: 'marketing', resourceId });
  }

  // Fábrica genérica de CRUD — os 8 domínios deste módulo são cadastros
  // simples e independentes entre si (sem FK cruzada), então o padrão
  // list/create/update/remove é idêntico; só muda o repositório e o prefixo
  // da ação de auditoria.
  //
  // scopeTenantId (update/remove/toggleAtivo): undefined = sem restrição (Matriz
  // operando em rede); string = restringe o findOne ao tenant do requester, igual
  // ao padrão já usado em marketplace.service.ts (findOne(id, tenantId) via WHERE)
  // — não-master nunca edita/remove/ativa registro de outro tenant.
  private crud<T extends { id: string; tenantId: string }>(repo: Repository<T>, auditPrefix: string) {
    return {
      list: async (tenantId?: string): Promise<T[]> => {
        const q = repo.createQueryBuilder('t').orderBy('t.created_at' as any, 'DESC');
        if (tenantId) q.where('t.tenant_id = :tenantId', { tenantId });
        return q.getMany();
      },
      create: async (tenantId: string, dto: Partial<T>, userId?: string): Promise<T> => {
        // Achado real (Missão Enterprise Gold — Marketing & Promoções): os 8
        // controllers deste módulo tipam o body como `dto: any` (sem DTO
        // com whitelist), então nada barrava um `id` vindo do cliente antes
        // daqui. `repo.save()` do TypeORM faz upsert por chave primária — um
        // `id` de um registro JÁ EXISTENTE (inclusive de OUTRO tenant) fazia
        // esta "criação" sobrescrever o registro alheio inteiro, inclusive
        // trocando o tenant_id dele pro tenant do atacante. Reproduzido ao
        // vivo contra o Postgres real antes desta correção. `id` (e
        // `tenantId`, que já era ignorado abaixo) nunca podem vir do
        // cliente numa criação — o banco sempre gera o UUID.
        const { id: _ignoredId, tenantId: _ignoredTenantId, ...safeDto } = dto as Partial<T> & { id?: unknown; tenantId?: unknown };
        const entity = repo.create({ ...safeDto, tenantId } as DeepPartial<T>);
        const novo = await repo.save(entity);
        await this.audit(tenantId, userId, `${auditPrefix}_CRIACAO`, (novo as any).id);
        return novo;
      },
      update: async (id: string, dto: Partial<T>, scopeTenantId: string | undefined, userId?: string, action = `${auditPrefix}_EDICAO`): Promise<T> => {
        const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
        const atual = await repo.findOne({ where: where as any });
        if (!atual) throw new NotFoundException('Registro não encontrado');
        // Mesmo achado real do create() acima, variante de update(): sem isto,
        // um franqueado editando um registro genuinamente seu conseguia
        // "doar"/mover esse registro pra OUTRO tenant só incluindo `tenantId`
        // no body do PATCH — reproduzido ao vivo (PATCH .../valores com
        // tenantId de outro tenant realmente trocava o dono da linha).
        const { id: _ignoredId, tenantId: _ignoredTenantId, ...safeDto } = dto as Partial<T> & { id?: unknown; tenantId?: unknown };
        await repo.update(id, safeDto as any);
        await this.audit((atual as any).tenantId, userId, action, id);
        return repo.findOne({ where: { id } as any }) as Promise<T>;
      },
      remove: async (id: string, scopeTenantId: string | undefined, userId?: string): Promise<void> => {
        const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
        const atual = await repo.findOne({ where: where as any });
        if (!atual) throw new NotFoundException('Registro não encontrado');
        await repo.delete(id);
        await this.audit((atual as any).tenantId, userId, `${auditPrefix}_EXCLUSAO`, id);
      },
      toggleAtivo: async (id: string, ativo: boolean, scopeTenantId: string | undefined, userId?: string): Promise<T> => {
        const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
        const atual = await repo.findOne({ where: where as any });
        if (!atual) throw new NotFoundException('Registro não encontrado');
        await repo.update(id, { ativo } as any);
        await this.audit((atual as any).tenantId, userId, ativo ? `${auditPrefix}_ATIVACAO` : `${auditPrefix}_DESATIVACAO`, id);
        return repo.findOne({ where: { id } as any }) as Promise<T>;
      },
    };
  }

  campaigns = this.crud(this.campaignRepo, 'MARKETING_CAMPANHA');
  cashbacks = this.crud(this.cashbackRepo, 'MARKETING_CASHBACK');
  loyaltyPrograms = this.crud(this.loyaltyRepo, 'MARKETING_FIDELIDADE');
  referralPrograms = this.crud(this.referralRepo, 'MARKETING_INDIQUE_GANHE');
  autoPromotions = this.crud(this.autoPromoRepo, 'MARKETING_PROMOCAO_AUTO');
  driverBonuses = this.crud(this.driverBonusRepo, 'MARKETING_BONUS_MOTORISTA');
  segments = this.crud(this.segmentRepo, 'MARKETING_SEGMENTO');
  calendarEvents = this.crud(this.calendarRepo, 'MARKETING_CALENDARIO');

  async duplicateCalendarEvent(id: string, novaData: string, scopeTenantId: string | undefined, userId?: string): Promise<MarketingCalendarEvent> {
    const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
    const original = await this.calendarRepo.findOne({ where: where as any });
    if (!original) throw new NotFoundException('Evento não encontrado');
    const copia = await this.calendarRepo.save(this.calendarRepo.create({
      ...original, id: undefined, data: novaData, status: 'PLANEJADO' as any,
    }));
    await this.audit(original.tenantId, userId, 'MARKETING_CALENDARIO_DUPLICACAO', copia.id);
    return copia;
  }

  // Motor de Cashback da Carteira do Passageiro — até este código, Cashback
  // era só uma campanha com contadores agregados que o admin editava na mão
  // (valorGerado/valorUtilizado), sem nada que de fato credite a carteira de
  // um passageiro. Chamado por CorridasService.finalizar() logo depois da
  // captura de pagamento — best-effort (nunca desfaz a finalização da
  // corrida). Idempotente via WalletsService.creditSettlement
  // (referenceId=corrida.id, type=CASHBACK), então reprocessar a mesma
  // corrida (retry manual) nunca credita duas vezes.
  async aplicarCashbackSeElegivel(corrida: Corrida, valorFinal: number): Promise<void> {
    if (!(valorFinal > 0)) return;
    const hoje = new Date().toISOString().slice(0, 10);
    const campanha = await this.cashbackRepo.createQueryBuilder('c')
      .where('c.tenant_id = :tenantId', { tenantId: corrida.tenantId })
      .andWhere('c.ativo = true')
      .andWhere('c.valido_de <= :hoje', { hoje })
      .andWhere('c.valido_ate >= :hoje', { hoje })
      .orderBy('c.created_at', 'DESC')
      .getOne();
    if (!campanha) return;

    // quantidadeMaxima é um cap GLOBAL da campanha (a entidade não tem coluna
    // de passageiro) — "campanha esgotada" pra todo mundo, não por pessoa.
    if (campanha.quantidadeMaxima !== null && campanha.vezesUtilizado >= campanha.quantidadeMaxima) return;

    let valor = campanha.tipo === MarketingValueType.PERCENTUAL
      ? valorFinal * (Number(campanha.valor) / 100)
      : Number(campanha.valor);
    if (campanha.valorMaximo !== null) valor = Math.min(valor, Number(campanha.valorMaximo));
    valor = Math.round(valor * 100) / 100;
    if (!(valor > 0)) return;

    // Checagem prévia — creditSettlement é idempotente (nunca duplica o
    // crédito em si), mas os increments de campanha abaixo NÃO são, então
    // precisam ser pulados num reprocessamento da mesma corrida.
    const jaCreditado = await this.walletsService.jaLiquidado(corrida.passageiroId, corrida.id, TransactionType.CASHBACK);
    if (jaCreditado) return;

    const transacao = await this.walletsService.creditSettlement({
      ownerId: corrida.passageiroId, ownerType: WalletOwnerType.PASSENGER, tenantId: corrida.tenantId,
      amount: valor, referenceId: corrida.id, type: TransactionType.CASHBACK,
      description: `Cashback — ${campanha.nome}`,
    });
    if (!transacao) return;

    await this.cashbackRepo.increment({ id: campanha.id }, 'valorGerado', valor);
    await this.cashbackRepo.increment({ id: campanha.id }, 'vezesUtilizado', 1);

    const passageiro = await this.passageiroRepo.findOne({ where: { id: corrida.passageiroId } });
    if (passageiro?.userId) {
      void this.notificationsService.create(
        passageiro.userId, corrida.tenantId, 'Cashback creditado',
        `Você recebeu ${valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} de cashback na corrida. O valor já está na sua Carteira.`,
        undefined, corrida.id, 'passenger_cashback',
      );
    }
  }

  // Achado real (Missão Enterprise Gold — Marketing & Promoções): "Bônus
  // para Motoristas" tinha CRUD completo de meta/período/recompensa, mas
  // nenhum código em lugar nenhum do backend jamais conferia se um motorista
  // bateu a meta — o cadastro não fazia nada. Chamado por
  // CorridasService.finalizar() logo depois do crédito da carteira do
  // motorista, mesma filosofia best-effort do cashback acima. Idempotente
  // em duas camadas: `creditSettlement` (wallet_id+referenceId=bonus.id+
  // type=BONUS) e a tabela `marketing_driver_bonus_rewards` (UNIQUE
  // bonus_id+motorista_id) — nenhuma delas sozinha dependeria da outra, mas
  // juntas cobrem tanto reprocessamento da mesma corrida quanto duas
  // corridas do mesmo motorista fechando a meta quase ao mesmo tempo.
  async avaliarBonusMotoristaSeElegivel(corrida: Corrida): Promise<void> {
    if (!corrida.motoristaId) return;
    const hoje = new Date().toISOString().slice(0, 10);
    const campanhas = await this.driverBonusRepo.createQueryBuilder('b')
      .where('b.tenant_id = :tenantId', { tenantId: corrida.tenantId })
      .andWhere('b.ativo = true')
      .andWhere('b.periodo_inicio <= :hoje', { hoje })
      .andWhere('b.periodo_fim >= :hoje', { hoje })
      .getMany();
    if (!campanhas.length) return;

    for (const campanha of campanhas) {
      const jaPremiado = await this.driverBonusRewardRepo.findOne({ where: { bonusId: campanha.id, motoristaId: corrida.motoristaId } });
      if (jaPremiado) continue;

      const inicio = `${campanha.periodoInicio} 00:00:00`;
      const fim = `${campanha.periodoFim} 23:59:59`;
      let progresso: number;
      if (campanha.metaTipo === DriverBonusGoalType.META_CORRIDAS || campanha.metaTipo === DriverBonusGoalType.META_FATURAMENTO) {
        const row = await this.driverBonusRewardRepo.manager.query(
          `select count(*)::int as corridas, coalesce(sum(valor_motorista),0)::float as faturamento
           from corridas where motorista_id = $1 and status = $2 and finalizado_at between $3 and $4`,
          [corrida.motoristaId, CorridaStatus.FINALIZADA, inicio, fim],
        );
        progresso = campanha.metaTipo === DriverBonusGoalType.META_CORRIDAS ? Number(row[0].corridas) : Number(row[0].faturamento);
      } else {
        const row = await this.onlineSessionRepo.manager.query(
          `select coalesce(sum(extract(epoch from (coalesce(finalizado_at, now()) - iniciado_at))) / 3600, 0)::float as horas
           from driver_online_sessions where motorista_id = $1 and iniciado_at <= $2 and (finalizado_at is null or finalizado_at >= $3)`,
          [corrida.motoristaId, fim, inicio],
        );
        progresso = Number(row[0].horas);
      }
      if (progresso < Number(campanha.metaValor)) continue;

      const valor = Number(campanha.recompensaValor);
      if (!(valor > 0)) continue;
      const transacao = await this.walletsService.creditSettlement({
        ownerId: corrida.motoristaId, ownerType: WalletOwnerType.DRIVER, tenantId: corrida.tenantId,
        amount: valor, referenceId: campanha.id, type: TransactionType.BONUS,
        description: `Bônus — ${campanha.nome}`,
      });
      if (!transacao) continue;

      await this.driverBonusRewardRepo.save(this.driverBonusRewardRepo.create({
        tenantId: corrida.tenantId, bonusId: campanha.id, motoristaId: corrida.motoristaId,
        walletTransactionId: transacao.id, valor,
      })).catch(() => {}); // 23505 do UNIQUE = outra corrida concorrente já registrou; o crédito em si já é idempotente acima.

      await this.audit(corrida.tenantId, undefined, 'MARKETING_BONUS_MOTORISTA_CREDITADO', campanha.id);
      const motorista = await this.motoristaRepo.findOne({ where: { id: corrida.motoristaId } });
      if (motorista?.userId) {
        void this.notificationsService.create(
          motorista.userId, corrida.tenantId, 'Bônus liberado!',
          `Você bateu a meta de "${campanha.nome}" e recebeu ${valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} na sua Carteira.`,
          undefined, campanha.id, 'driver_bonus',
        );
      }
    }
  }

  // Achado real (Missão Enterprise Gold — Marketing & Promoções): "Fidelidade"
  // tinha CRUD completo de níveis, mas nada conferia o total de corridas do
  // passageiro contra `corridasNecessarias`. Diferente do Cashback/Bônus
  // Motorista, um nível de fidelidade não tem valor numérico (`recompensa
  // Descricao` é texto livre — "corrida grátis", "20% de desconto na
  // próxima" etc.), então não há o que creditar automaticamente na carteira:
  // a automação real possível aqui é detectar o nível batido, registrar uma
  // vez (nunca renotificar o mesmo nível) e avisar o passageiro de verdade.
  async avaliarFidelidadeSeElegivel(corrida: Corrida): Promise<void> {
    const programa = await this.loyaltyRepo.createQueryBuilder('l')
      .where('l.tenant_id = :tenantId', { tenantId: corrida.tenantId })
      .andWhere('l.ativo = true')
      .orderBy('l.created_at', 'DESC')
      .getOne();
    if (!programa || !Array.isArray(programa.niveis) || !programa.niveis.length) return;

    const passageiro = await this.passageiroRepo.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro) return;

    for (let nivelIndex = 0; nivelIndex < programa.niveis.length; nivelIndex++) {
      const nivel = programa.niveis[nivelIndex];
      if (passageiro.totalRides < nivel.corridasNecessarias) continue;
      const jaConcedido = await this.loyaltyRedemptionRepo.findOne({ where: { programId: programa.id, passageiroId: passageiro.id, nivelIndex } });
      if (jaConcedido) continue;

      await this.loyaltyRedemptionRepo.save(this.loyaltyRedemptionRepo.create({
        tenantId: corrida.tenantId, programId: programa.id, passageiroId: passageiro.id, nivelIndex,
        recompensaTipo: nivel.recompensaTipo, recompensaDescricao: nivel.recompensaDescricao,
      })).catch(() => {}); // 23505 = já concedido por outra corrida concorrente.

      await this.audit(corrida.tenantId, undefined, 'MARKETING_FIDELIDADE_NIVEL_ALCANCADO', programa.id);
      if (passageiro.userId) {
        void this.notificationsService.create(
          passageiro.userId, corrida.tenantId, 'Novo nível de fidelidade!',
          `Você alcançou um novo nível em "${programa.nome}": ${nivel.recompensaDescricao}`,
          undefined, programa.id, 'passenger_loyalty',
        );
      }
    }
  }

  private acaoLabel(promocao: MarketingAutoPromotion): string {
    const label: Record<PromotionAction, string> = {
      [PromotionAction.ENVIAR_CUPOM]: 'Você ganhou um cupom especial',
      [PromotionAction.ENVIAR_CASHBACK]: 'Você ganhou um cashback especial',
      [PromotionAction.ENVIAR_BENEFICIO]: 'Você ganhou um benefício especial',
      [PromotionAction.ENVIAR_PUSH]: promocao.nome,
      [PromotionAction.ENVIAR_WHATSAPP]: promocao.nome,
    };
    return label[promocao.acao];
  }

  // Insere o rastro de disparo (idempotente — UNIQUE promotion_id+passageiro_id+
  // ciclo) e só notifica se o INSERT realmente aconteceu (nunca renotifica um
  // ciclo já disparado, inclusive sob concorrência real: duas execuções
  // concorrentes do job diário, ou o job diário e uma corrida no mesmo
  // instante, só uma delas ganha o INSERT).
  private async dispararPromocaoParaPassageiro(
    promocao: MarketingAutoPromotion, tenantId: string, passageiroId: string, userId: string | null, ciclo: string,
  ): Promise<boolean> {
    const disparo = await this.autoPromoDispatchRepo.insert({ tenantId, promotionId: promocao.id, passageiroId, ciclo }).catch(() => null);
    if (!disparo) return false; // 23505 = já disparado (outra execução concorrente ganhou)

    await this.audit(tenantId, undefined, 'MARKETING_PROMOCAO_AUTO_DISPARADA', promocao.id);
    if (userId) {
      void this.notificationsService.create(
        userId, tenantId, this.acaoLabel(promocao),
        promocao.detalheAcao || `Promoção "${promocao.nome}" liberada — parabéns!`,
        undefined, promocao.id, 'passenger_auto_promotion',
      );
    }
    return true;
  }

  // Achado real (Missão Enterprise Gold — Marketing & Promoções): "Promoções
  // Automáticas" tinha CRUD de gatilho/ação, mas nenhum gatilho jamais era
  // avaliado. Cobre os 2 gatilhos que fazem sentido checar no instante de uma
  // corrida real: PRIMEIRA_CORRIDA (Passageiro.totalRides, já incrementado
  // antes desta chamada, diz se esta é a primeira) e META_CORRIDAS (marco
  // acumulado — dispara uma única vez na vida do passageiro, mesmo ciclo
  // 'TOTAL' de PRIMEIRA_CORRIDA, quando totalRides cruza metaCorridas). Os
  // gatilhos de calendário/inatividade (SEM_CORRIDA_7D/15D/30D, ANIVERSARIO)
  // não têm corrida nenhuma acontecendo — ver avaliarAutoPromocoesDiario().
  async avaliarAutoPromocoesRideTrigger(corrida: Corrida): Promise<void> {
    const passageiro = await this.passageiroRepo.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro) return;

    const promocoes = await this.autoPromoRepo.createQueryBuilder('p')
      .where('p.tenant_id = :tenantId', { tenantId: corrida.tenantId })
      .andWhere('p.ativo = true')
      .andWhere('p.gatilho IN (:...gatilhos)', { gatilhos: [PromotionTrigger.PRIMEIRA_CORRIDA, PromotionTrigger.META_CORRIDAS] })
      .getMany();

    for (const promocao of promocoes) {
      const elegivel = promocao.gatilho === PromotionTrigger.PRIMEIRA_CORRIDA
        ? passageiro.totalRides === 1
        : promocao.metaCorridas != null && passageiro.totalRides >= promocao.metaCorridas;
      if (!elegivel) continue;

      const jaDisparado = await this.autoPromoDispatchRepo.findOne({ where: { promotionId: promocao.id, passageiroId: passageiro.id, ciclo: 'TOTAL' } });
      if (jaDisparado) continue;
      await this.dispararPromocaoParaPassageiro(promocao, corrida.tenantId, passageiro.id, passageiro.userId ?? null, 'TOTAL');
    }
  }

  private static readonly SEM_CORRIDA_DIAS: Partial<Record<PromotionTrigger, number>> = {
    [PromotionTrigger.SEM_CORRIDA_7D]: 7,
    [PromotionTrigger.SEM_CORRIDA_15D]: 15,
    [PromotionTrigger.SEM_CORRIDA_30D]: 30,
  };

  // Achado real (Gate Enterprise Gold Definitivo): SEM_CORRIDA_7D/15D/30D e
  // ANIVERSARIO não têm corrida nenhuma disparando — exigem um scan diário.
  // Chamado por AutoPromotionsProcessor (BullMQ, job repetível cron
  // '0 3 * * *' registrado por AutoPromotionsSchedulerService), mesmo padrão
  // já usado por royalties/notification-campaigns/corridas-agendadas: Redis
  // coordena, só uma réplica processa cada ocorrência.
  //
  // `ciclo` varia por gatilho pra decidir quando um disparo antigo "expira" e
  // permite um novo:
  // - SEM_CORRIDA_Nd: ciclo = data em que o passageiro completou N dias sem
  //   corrida (last_ride_at + N dias). Se ele voltar a rodar e ficar inativo
  //   de novo, last_ride_at muda e um novo ciclo (nova data) fica elegível —
  //   sem isso o job renotificaria todo dia enquanto a inatividade persistir.
  // - ANIVERSARIO: ciclo = ano corrente — dispara uma vez por ano, no dia
  //   exato (mês/dia do campo birth_date batendo com a data de hoje).
  async avaliarAutoPromocoesDiario(): Promise<{ promocoesAvaliadas: number; disparos: number }> {
    const promocoes = await this.autoPromoRepo.createQueryBuilder('p')
      .where('p.ativo = true')
      .andWhere('p.gatilho IN (:...gatilhos)', {
        gatilhos: [PromotionTrigger.SEM_CORRIDA_7D, PromotionTrigger.SEM_CORRIDA_15D, PromotionTrigger.SEM_CORRIDA_30D, PromotionTrigger.ANIVERSARIO],
      })
      .getMany();

    let disparos = 0;
    for (const promocao of promocoes) {
      const candidatos: { id: string; userId: string | null; ciclo: string }[] = promocao.gatilho === PromotionTrigger.ANIVERSARIO
        ? await this.autoPromoRepo.manager.query(
            `select p.id, p.user_id as "userId", to_char(now(), 'YYYY') as ciclo
             from passageiros p
             where p.tenant_id = $1 and p.status = 'ATIVO' and p.birth_date is not null
               and to_char(p.birth_date, 'MM-DD') = to_char(now(), 'MM-DD')
               and not exists (
                 select 1 from marketing_auto_promotion_dispatches d
                 where d.promotion_id = $2 and d.passageiro_id = p.id and d.ciclo = to_char(now(), 'YYYY')
               )`,
            [promocao.tenantId, promocao.id],
          )
        : await this.autoPromoRepo.manager.query(
            `select p.id, p.user_id as "userId",
                    to_char(p.last_ride_at + ($3::int || ' days')::interval, 'YYYY-MM-DD') as ciclo
             from passageiros p
             where p.tenant_id = $1 and p.status = 'ATIVO' and p.last_ride_at is not null
               and p.last_ride_at <= now() - ($3::int || ' days')::interval
               and not exists (
                 select 1 from marketing_auto_promotion_dispatches d
                 where d.promotion_id = $2 and d.passageiro_id = p.id
                   and d.ciclo = to_char(p.last_ride_at + ($3::int || ' days')::interval, 'YYYY-MM-DD')
               )`,
            [promocao.tenantId, promocao.id, MarketingService.SEM_CORRIDA_DIAS[promocao.gatilho]],
          );

      for (const c of candidatos) {
        const disparou = await this.dispararPromocaoParaPassageiro(promocao, promocao.tenantId, c.id, c.userId, c.ciclo);
        if (disparou) disparos++;
      }
    }
    return { promocoesAvaliadas: promocoes.length, disparos };
  }
}
