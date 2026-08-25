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
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { WalletsService } from '../wallets/wallets.service';
import { WalletOwnerType } from '../wallets/entities/wallet.entity';
import { TransactionType } from '../wallets/entities/wallet-transaction.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import type { Corrida } from '../corridas/entities/corrida.entity';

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
    @InjectRepository(Passageiro) private readonly passageiroRepo: Repository<Passageiro>,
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
        const entity = repo.create({ ...dto, tenantId } as DeepPartial<T>);
        const novo = await repo.save(entity);
        await this.audit(tenantId, userId, `${auditPrefix}_CRIACAO`, (novo as any).id);
        return novo;
      },
      update: async (id: string, dto: Partial<T>, scopeTenantId: string | undefined, userId?: string, action = `${auditPrefix}_EDICAO`): Promise<T> => {
        const where = scopeTenantId ? { id, tenantId: scopeTenantId } : { id };
        const atual = await repo.findOne({ where: where as any });
        if (!atual) throw new NotFoundException('Registro não encontrado');
        await repo.update(id, dto as any);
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
}
