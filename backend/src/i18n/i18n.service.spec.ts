import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { I18nService } from './i18n.service';
import { TenantLocale, SupportedLanguage, SupportedCurrency } from './entities/tenant-locale.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockRepo  = { findOne: jest.fn(), save: jest.fn(), create: jest.fn(), update: jest.fn() };
const mockAudit = { log: jest.fn() };

const makeLocale = (overrides: Partial<TenantLocale> = {}): TenantLocale => ({
  id:        'locale-1',
  tenantId:  'tenant-1',
  language:  SupportedLanguage.PT_BR,
  currency:  SupportedCurrency.BRL,
  timezone:  'America/Sao_Paulo',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
} as TenantLocale);

describe('I18nService — doc/17 §Fase 8 Internacionalização', () => {
  let service: I18nService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        I18nService,
        { provide: getRepositoryToken(TenantLocale), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<I18nService>(I18nService);
    jest.resetAllMocks();                                    // limpa fila de mockResolvedValueOnce entre testes
    mockRepo.create.mockImplementation((dto: any) => dto);
  });

  // ─── getLocale ────────────────────────────────────────────────────────────

  describe('getLocale', () => {
    it('retorna o locale configurado do tenant', async () => {
      mockRepo.findOne.mockResolvedValue(makeLocale({ language: SupportedLanguage.EN_US }));
      const result = await service.getLocale('tenant-1');
      expect(result.language).toBe(SupportedLanguage.EN_US);
    });

    it('retorna defaults (pt-BR / BRL / America/Sao_Paulo) quando nenhum locale está configurado', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const result = await service.getLocale('tenant-novo');
      expect(result.language).toBe(SupportedLanguage.PT_BR);
      expect(result.currency).toBe(SupportedCurrency.BRL);
      expect(result.timezone).toBe('America/Sao_Paulo');
    });

    // Papel sem franquia (Matriz/contador global): padrão da plataforma, sem
    // `where: { tenantId: null }` — que no TypeORM 1.x lança erro (era 500).
    it('tenant nulo → padrão da plataforma, sem consultar o banco', async () => {
      mockRepo.findOne.mockClear();
      const result = await service.getLocale(null);
      expect(mockRepo.findOne).not.toHaveBeenCalled();
      expect(result.tenantId).toBeNull();
      expect(result.language).toBe(SupportedLanguage.PT_BR);
    });
  });

  // ─── upsert ───────────────────────────────────────────────────────────────

  describe('upsert', () => {
    it('cria novo locale quando não existe', async () => {
      const novo = makeLocale({ language: SupportedLanguage.EN_US, currency: SupportedCurrency.USD });
      mockRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(novo);
      mockRepo.save.mockResolvedValue(novo);

      const result = await service.upsert('tenant-1', 'user-1', {
        language: SupportedLanguage.EN_US,
        currency: SupportedCurrency.USD,
      });

      expect(mockRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-1', language: SupportedLanguage.EN_US }),
      );
      expect(result.language).toBe(SupportedLanguage.EN_US);
    });

    it('atualiza locale existente', async () => {
      const atualizado = makeLocale({ timezone: 'America/New_York' });
      mockRepo.findOne
        .mockResolvedValueOnce(makeLocale())
        .mockResolvedValueOnce(atualizado);
      mockRepo.update.mockResolvedValue({ affected: 1 });

      const result = await service.upsert('tenant-1', 'user-1', { timezone: 'America/New_York' });

      expect(mockRepo.update).toHaveBeenCalledWith('locale-1', { timezone: 'America/New_York' });
      expect(result.timezone).toBe('America/New_York');
    });

    it('registra LOCALE_UPDATED no AuditLog', async () => {
      const locale = makeLocale();
      mockRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(locale);
      mockRepo.save.mockResolvedValue(locale);

      await service.upsert('tenant-1', 'user-1', { language: SupportedLanguage.ES });

      await new Promise(setImmediate);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOCALE_UPDATED', tenantId: 'tenant-1' }),
      );
    });

    it('aceita os 3 idiomas definidos no doc/17', async () => {
      for (const lang of Object.values(SupportedLanguage)) {
        mockRepo.findOne.mockReset().mockResolvedValue(null); // sempre cria (sem acúmulo)
        const locale = makeLocale({ language: lang });
        mockRepo.save.mockResolvedValue(locale);

        const result = await service.upsert('tenant-1', 'user-1', { language: lang });
        expect(result.language).toBe(lang);
      }
    });

    it('aceita todas as moedas dos mercados-alvo', async () => {
      for (const currency of Object.values(SupportedCurrency)) {
        mockRepo.findOne.mockReset().mockResolvedValue(null); // sempre cria (sem acúmulo)
        const locale = makeLocale({ currency });
        mockRepo.save.mockResolvedValue(locale);

        const result = await service.upsert('tenant-1', 'user-1', { currency });
        expect(result.currency).toBe(currency);
      }
    });
  });

  // ─── formatMoney ─────────────────────────────────────────────────────────

  describe('formatMoney — multi-moeda', () => {
    it('formata BRL em pt-BR', () => {
      const result = service.formatMoney(1234.56, makeLocale());
      expect(result.currency).toBe(SupportedCurrency.BRL);
      expect(result.locale).toBe('pt-BR');
      expect(result.formatted).toContain('1.234');
      expect(result.formatted).toContain('56');
      expect(result.raw).toBe(1234.56);
    });

    it('formata USD em en-US', () => {
      const result = service.formatMoney(1000, makeLocale({
        language: SupportedLanguage.EN_US,
        currency: SupportedCurrency.USD,
      }));
      expect(result.currency).toBe(SupportedCurrency.USD);
      expect(result.locale).toBe('en-US');
      expect(result.formatted).toContain('1,000');
    });

    it('formata EUR em es', () => {
      const result = service.formatMoney(500, makeLocale({
        language: SupportedLanguage.ES,
        currency: SupportedCurrency.EUR,
      }));
      expect(result.currency).toBe(SupportedCurrency.EUR);
      expect(result.locale).toBe('es');
    });

    it('valor zero formata sem erros', () => {
      const result = service.formatMoney(0, makeLocale());
      expect(result.raw).toBe(0);
      expect(result.formatted).toBeDefined();
    });
  });

  // ─── formatDate — multi-fuso ─────────────────────────────────────────────

  describe('formatDate — multi-fuso horário', () => {
    const fixedDate = new Date('2025-06-15T15:00:00Z'); // UTC 15:00

    it('formata data em America/Sao_Paulo (UTC-3)', () => {
      const result = service.formatDate(fixedDate, makeLocale({ timezone: 'America/Sao_Paulo' }));
      expect(result.timezone).toBe('America/Sao_Paulo');
      expect(result.raw).toBe(fixedDate.toISOString());
      expect(result.local).toBeDefined();
      // 15:00 UTC = 12:00 BRT
      expect(result.local).toContain('12');
    });

    it('formata data em America/New_York (UTC-4 em junho)', () => {
      const result = service.formatDate(fixedDate, makeLocale({
        language:  SupportedLanguage.EN_US,
        timezone:  'America/New_York',
      }));
      expect(result.timezone).toBe('America/New_York');
      // 15:00 UTC = 11:00 EDT
      expect(result.local).toContain('11');
    });

    it('formata data em Europe/Lisbon (UTC+1 em junho)', () => {
      const result = service.formatDate(fixedDate, makeLocale({
        language:  SupportedLanguage.ES,
        timezone:  'Europe/Lisbon',
      }));
      expect(result.timezone).toBe('Europe/Lisbon');
      // 15:00 UTC = 16:00 WEST
      expect(result.local).toContain('16');
    });

    it('raw é sempre ISO 8601 UTC', () => {
      const result = service.formatDate(fixedDate, makeLocale());
      expect(result.raw).toBe('2025-06-15T15:00:00.000Z');
    });
  });

  // ─── Isolamento multi-tenant ──────────────────────────────────────────────

  it('locales de tenants diferentes são independentes (RN-002)', async () => {
    mockRepo.findOne
      .mockResolvedValueOnce(makeLocale({ tenantId: 'tenant-A', language: SupportedLanguage.PT_BR }))
      .mockResolvedValueOnce(makeLocale({ tenantId: 'tenant-B', language: SupportedLanguage.EN_US }));

    const localeA = await service.getLocale('tenant-A');
    const localeB = await service.getLocale('tenant-B');

    expect(localeA.language).toBe(SupportedLanguage.PT_BR);
    expect(localeB.language).toBe(SupportedLanguage.EN_US);
  });
});
