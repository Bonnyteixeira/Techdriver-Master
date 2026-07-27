import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository } from 'typeorm';
import { MarketingCampaign } from './entities/campaign.entity';
import { MarketingCashback } from './entities/cashback.entity';
import { MarketingLoyaltyProgram } from './entities/loyalty-program.entity';
import { MarketingReferralProgram } from './entities/referral-program.entity';
import { MarketingAutoPromotion } from './entities/auto-promotion.entity';
import { MarketingDriverBonus } from './entities/driver-bonus.entity';
import { MarketingSegment } from './entities/segment.entity';
import { MarketingCalendarEvent } from './entities/calendar-event.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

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
    private readonly auditLogsService: AuditLogsService,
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
}
