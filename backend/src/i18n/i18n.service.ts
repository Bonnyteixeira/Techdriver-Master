import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantLocale, SupportedLanguage, SupportedCurrency } from './entities/tenant-locale.entity';
import { UpsertLocaleDto } from './dto/upsert-locale.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

export interface FormattedMoney {
  raw:       number;
  formatted: string;   // ex: "R$ 1.234,56"
  currency:  SupportedCurrency;
  locale:    string;
}

export interface FormattedDate {
  raw:      string;    // ISO 8601
  local:    string;    // formatada no timezone do tenant
  timezone: string;
}

const DEFAULT_LOCALE: Omit<TenantLocale, 'id' | 'createdAt' | 'updatedAt'> = {
  tenantId: '',
  language: SupportedLanguage.PT_BR,
  currency: SupportedCurrency.BRL,
  timezone: 'America/Sao_Paulo',
};

@Injectable()
export class I18nService {
  constructor(
    @InjectRepository(TenantLocale)
    private readonly localeRepo: Repository<TenantLocale>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async getLocale(tenantId: string | null): Promise<TenantLocale> {
    // Papel sem franquia (Matriz, contador global): vale o padrão da plataforma.
    // Antes o null ia para o `where` e o TypeORM 1.x lançava erro (500).
    if (!tenantId) {
      return { ...DEFAULT_LOCALE, tenantId: null, id: '', createdAt: new Date(), updatedAt: new Date() };
    }
    const locale = await this.localeRepo.findOne({ where: { tenantId } });
    if (!locale) {
      // Retorna defaults sem persistir — tenant ainda não configurou
      return { ...DEFAULT_LOCALE, tenantId, id: '', createdAt: new Date(), updatedAt: new Date() };
    }
    return locale;
  }

  // doc/17 §Fase 8 — configura idioma, moeda e fuso do tenant
  async upsert(tenantId: string, userId: string, dto: UpsertLocaleDto): Promise<TenantLocale> {
    const existing = await this.localeRepo.findOne({ where: { tenantId } });

    let locale: TenantLocale;
    if (existing) {
      await this.localeRepo.update(existing.id, dto);
      locale = (await this.localeRepo.findOne({ where: { tenantId } }))!;
    } else {
      locale = await this.localeRepo.save(
        this.localeRepo.create({ tenantId, ...dto }),
      );
    }

    void this.auditLogsService.log({
      tenantId,
      userId,
      action: 'LOCALE_UPDATED',
      resource: 'tenant_locales',
      resourceId: locale.id,
    });

    return locale;
  }

  // Formata um valor monetário respeitando o locale do tenant
  formatMoney(amount: number, locale: TenantLocale): FormattedMoney {
    const langMap: Record<SupportedLanguage, string> = {
      [SupportedLanguage.PT_BR]: 'pt-BR',
      [SupportedLanguage.EN_US]: 'en-US',
      [SupportedLanguage.ES]:    'es',
    };

    const lang      = langMap[locale.language] ?? 'pt-BR';
    const formatted = new Intl.NumberFormat(lang, {
      style:    'currency',
      currency: locale.currency,
    }).format(amount);

    return { raw: amount, formatted, currency: locale.currency, locale: lang };
  }

  // Converte um Date UTC para o timezone do tenant
  formatDate(date: Date, locale: TenantLocale): FormattedDate {
    const langMap: Record<SupportedLanguage, string> = {
      [SupportedLanguage.PT_BR]: 'pt-BR',
      [SupportedLanguage.EN_US]: 'en-US',
      [SupportedLanguage.ES]:    'es',
    };

    const lang  = langMap[locale.language] ?? 'pt-BR';
    const local = new Intl.DateTimeFormat(lang, {
      timeZone:     locale.timezone,
      dateStyle:    'short',
      timeStyle:    'short',
    }).format(date);

    return { raw: date.toISOString(), local, timezone: locale.timezone };
  }
}
