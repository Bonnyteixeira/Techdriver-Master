import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { RlsInterceptor, RlsMiddleware } from './common/rls/rls.interceptor';
import { CspReportModule } from './csp-report/csp-report.module';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { PerUserThrottlerGuard } from './common/guards/per-user-throttler.guard';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { TenantsModule } from './tenants/tenants.module';
import { MotoristasModule } from './motoristas/motoristas.module';
import { DriverRegistrationModule } from './driver-registration/driver-registration.module';
import { ReferralsModule } from './referrals/referrals.module';
import { PublicLocationsModule } from './public-locations/public-locations.module';
import { PassageirosModule } from './passageiros/passageiros.module';
import { PassengerRegistrationModule } from './passenger-registration/passenger-registration.module';
import { PassengerPaymentMethodsModule } from './passenger-payment-methods/passenger-payment-methods.module';
import { PassengerFavoritesModule } from './passenger-favorites/passenger-favorites.module';
import { VeiculosModule } from './veiculos/veiculos.module';
import { CorridasModule } from './corridas/corridas.module';
import { CitiesModule } from './cities/cities.module';
import { RatingsModule } from './ratings/ratings.module';
import { ContestacoesModule } from './contestacoes/contestacoes.module';
import { GorjetasModule } from './gorjetas/gorjetas.module';
import { WalletsModule } from './wallets/wallets.module';
import { PaymentsModule } from './payments/payments.module';
import { TrackingModule } from './tracking/tracking.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AdminModule } from './admin/admin.module';
import { MasterModule } from './master/master.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { HeatmapModule } from './heatmap/heatmap.module';
import { CentralAtendimentoModule } from './central-atendimento/central-atendimento.module';
import { ProgressaoModule } from './progressao/progressao.module';
import { CustomServicesModule } from './custom-services/custom-services.module';
import { CorporateModule } from './corporate/corporate.module';
import { MarketingModule } from './marketing/marketing.module';
import { SecurityModule } from './security/security.module';
import { DispatchModule } from './dispatch/dispatch.module';
import { GeofencesModule } from './geofences/geofences.module';
import { UrbanIntelligenceModule } from './urban-intelligence/urban-intelligence.module';
import { HrModule } from './hr/hr.module';
import { AccountingModule } from './accounting/accounting.module';
import { ControladoriaModule } from './controladoria/controladoria.module';
import { NotificationCampaignsModule } from './notification-campaigns/notification-campaigns.module';
import { DynamicFaresModule } from './dynamic-fares/dynamic-fares.module';
import { AdminCargosModule } from './admin-cargos/admin-cargos.module';
import { EventsModule } from './events/events.module';
import { CuponsModule } from './cupons/cupons.module';
import { SettingsModule } from './settings/settings.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { LgpdModule } from './lgpd/lgpd.module';
import { LegalTermsModule } from './legal-terms/legal-terms.module';
import { PhoneVerificationModule } from './phone-verification/phone-verification.module';
import { LgpdSelfServiceModule } from './lgpd/lgpd-self-service.module';
import { PricingRulesModule } from './pricing-rules/pricing-rules.module';
import { BillingPlansModule } from './billing-plans/billing-plans.module';
import { BrandingModule } from './branding/branding.module';
import { FranchiseesModule } from './franchisees/franchisees.module';
import { AiModule } from './ai/ai.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { I18nModule } from './i18n/i18n.module';
import { SiemModule } from './siem/siem.module';
import { EmailModule } from './email/email.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { MessagingModule } from './messaging/messaging.module';
import { ContractsModule } from './contracts/contracts.module';
import { JuridicoDocumentosModule } from './juridico-documentos/juridico-documentos.module';
import { SupportModule } from './support/support.module';
import { HelpArticlesModule } from './help-articles/help-articles.module';
import { CompanyModule } from './company/company.module';
import { SiteContentModule } from './site-content/site-content.module';
import { LanguagesModule } from './languages/languages.module';
import { ServiceCategoriesModule } from './service-categories/service-categories.module';
import { RoyaltiesModule } from './royalties/royalties.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { PaymentProvidersModule } from './payment-providers/payment-providers.module';
import { WithdrawalsModule } from './withdrawals/withdrawals.module';
import { OperationalRulesModule } from './operational-rules/operational-rules.module';
import { LiquidacaoModule } from './liquidacao/liquidacao.module';
import { OperationalDashboardModule } from './operational-dashboard/operational-dashboard.module';
import { HelpContentModule } from './help-content/help-content.module';
import { AccessControlModule } from './common/access-control.module';
import { ObservabilityModule } from './observability/observability.module';
import { QueueModule } from './queue/queue.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),

    // Observabilidade (P9 — hardening): métricas Prometheus (GET /metrics) +
    // captura de erros via Sentry (ver main.ts/HttpExceptionFilter) — antes
    // desta sessão, zero monitoramento existia.
    ObservabilityModule,

    // Fila com lock distribuído via Redis (P10 — hardening): substitui os
    // schedulers em setInterval (royalties, campanhas de notificação), que
    // duplicavam disparo em múltiplas réplicas.
    QueueModule,

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres',
        host: cfg.get('DB_HOST', 'localhost'),
        port: cfg.get<number>('DB_PORT', 5432),
        // GATE 6 (F-04): a aplicação conecta com o papel de menor privilégio
        // (techdriver_app), nunca com o migrator/superuser. Fallback para DB_*
        // mantém dev local e a suíte de testes intactos.
        username: cfg.get('APP_DB_USERNAME') || cfg.get('DB_USERNAME', 'techdriver'),
        password: cfg.get('APP_DB_PASSWORD') || cfg.get('DB_PASSWORD', 'techdriver_password'),
        database: cfg.get('DB_NAME', 'techdriver_db'),
        // Gate 12.1 (FASE 6): a separação leitura/escrita NÃO usa o `replication`
        // do TypeORM (que hijack-aria TODO repo.find, incluindo auth read-after-
        // write → inconsistência sob replica lag). Em vez disso, SÓ as leituras
        // de Analytics passam pelo ReadReplicaService, que tem seu próprio pool
        // dedicado à réplica (DB_REPLICA_HOST). Auth e o resto: sempre primary.
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        migrations: [__dirname + '/database/migrations/*{.ts,.js}'],
        synchronize: false,
        logging: false,
        // GATE 6 (F-07): quando DB_SSL=true, valida a cadeia de certificados
        // (rejectUnauthorized:true) usando a CA em DB_SSL_CA — não mais
        // `rejectUnauthorized:false`, que aceitava qualquer certificado (MITM).
        ssl: cfg.get('DB_SSL') === 'true'
          ? {
              rejectUnauthorized: cfg.get('DB_SSL_REJECT_UNAUTHORIZED', 'true') !== 'false',
              ca: cfg.get('DB_SSL_CA') || undefined,
            }
          : false,
        // pool explícito + statement_timeout de segurança no lado do cliente
        extra: {
          max: Number(cfg.get('DB_POOL_MAX', 20)),
          statement_timeout: Number(cfg.get('DB_STATEMENT_TIMEOUT_MS', 30000)),
          idle_in_transaction_session_timeout: 60000,
          // Gate 10.5 (G105-04): sem isto o pool `pg` espera para SEMPRE por uma
          // conexão nova durante um outage do banco — uma requisição que precise
          // de conexão fresca trava indefinidamente e satura o event loop.
          // 5s: falha rápido → exception filter → 503, sem pendurar o cliente.
          connectionTimeoutMillis: Number(cfg.get('DB_CONNECT_TIMEOUT_MS', 5000)),
          query_timeout: Number(cfg.get('DB_QUERY_TIMEOUT_MS', 30000)),
        },
        maxQueryExecutionTime: 1000, // loga queries > 1s (slow query)
        retryAttempts: 5,
        retryDelay: 3000,
      }),
      inject: [ConfigService],
    }),

    // Achado real da auditoria operacional: sem `blockDuration` explícito,
    // @nestjs/throttler usa o próprio `ttl` (60s) como duração do bloqueio —
    // assim que UMA rajada legítima (ex.: tela abrindo Home+Perfil+Carteira+
    // Notificações em paralelo) ultrapassa o limite por qualquer margem, o
    // balde inteiro fica bloqueado por 1 minuto inteiro, não só o excedente.
    // Limite global subiu de 100→300/min (mesmo valor já usado com segurança
    // em `branding`) e o bloqueio caiu para 5s — rajada real de app abrindo
    // continua muito abaixo do teto e, mesmo se ultrapassar, volta a aceitar
    // em segundos, não em um minuto inteiro. Rotas sensíveis (login/MFA/
    // cadastro/pagamentos) mantêm seus próprios `@Throttle()` mais restritos,
    // inalterados — a proteção contra brute force/flood não depende deste
    // valor global.
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 300, blockDuration: 5000 }]),

    // Infraestrutura global
    EmailModule,
    AuditLogsModule,
    LgpdModule,
    LegalTermsModule,
    PhoneVerificationModule,
    LgpdSelfServiceModule,
    CspReportModule,
    AccessControlModule,

    // Health
    HealthModule,

    // Core
    AuthModule,
    UsersModule,
    TenantsModule,

    // Operacional
    MotoristasModule,
    DriverRegistrationModule,
    ReferralsModule,
    PublicLocationsModule,
    PassageirosModule,
    PassengerRegistrationModule,
    PassengerPaymentMethodsModule,
    PassengerFavoritesModule,
    VeiculosModule,
    CorridasModule,

    // Novos módulos
    CitiesModule,
    RatingsModule,
    ContestacoesModule,
    GorjetasModule,
    WalletsModule,
    PaymentsModule,
    TrackingModule,
    NotificationsModule,

    // Painéis agregadores
    AdminModule,
    MasterModule,
    DashboardModule,
    AnalyticsModule,

    // Tempo real
    EventsModule,

    // Comercial
    CuponsModule,

    // Configurações por tenant
    SettingsModule,

    // White Label — identidade visual dinâmica por tenant (doc/8)
    BrandingModule,

    // Franquias — entidade + royalty automático (doc/7 + RN-MON-004)
    FranchiseesModule,

    // IA — score de risco, precificação dinâmica, logs (doc/14)
    AiModule,

    // Marketplace — parceiros por categoria (doc/17 §Fase 7)
    MarketplaceModule,

    // Serviços Personalizados — serviços adicionais de corrida por franquia (Pet, Wi-Fi, etc.)
    CustomServicesModule,

    // Corporativo / Multi-Empresa — mobilidade B2B (empresas conveniadas, centros de custo, faturamento)
    CorporateModule,

    // Marketing & Promoções — campanhas, cashback, fidelidade, indique e ganhe, bônus motoristas
    MarketingModule,

    // Segurança / Risco — ocorrências, incidentes, fraudes, bloqueios, pânico, áreas de risco, regras
    SecurityModule,

    // Central de Despacho — métodos, raio, exceções, regras por categoria, modelos operacionais
    DispatchModule,

    // Cercas Geográficas — geofencing (polígono/círculo) configurável por formulário
    GeofencesModule,

    // Central de Inteligência Urbana — dashboard urbano, pontos estratégicos, eventos
    // urbanos, mobilidade/trânsito, clima; reusa Geofences/CorridasHeatmap/AiInsights
    UrbanIntelligenceModule,

    // Recursos Humanos — departamentos, funções/cargos, funcionários (com provisionamento real de login)
    HrModule,

    // Contabilidade — escritórios contábeis (login real por tenant), usuários contábeis,
    // documentos fiscais, obrigações fiscais, folha de pagamento
    AccountingModule,

    // Controladoria — centros de custo e lançamentos manuais de receitas/despesas
    // (P8 — hardening: antes viviam só em localStorage no frontend)
    ControladoriaModule,

    // Central de Notificações — modelos, segmentações e campanhas Push reais (FCM),
    // com scheduler próprio para agendamentos
    NotificationCampaignsModule,

    // Tarifas Dinâmicas — regras de acréscimo percentual por dia/horário (não é pricing-rules)
    DynamicFaresModule,

    // Cargos administrativos por franquia — permissões granulares (checadas pelo ModuleAccessGuard)
    AdminCargosModule,

    // Internacionalização — locale, moeda e fuso por tenant (doc/17 §Fase 8)
    I18nModule,

    // SIEM — eventos de segurança + exportação CEF (doc/10 §SIEM)
    SiemModule,

    // Webhooks externos — Asaas pagamentos
    WebhooksModule,

    // Sistema de mensagens internas (DM, grupos, suporte à franqueadora)
    MessagingModule,

    // Entidades de negócio (sem endpoints próprios — schema management)
    PricingRulesModule,
    BillingPlansModule,

    // Contratos — franquia, white-label, parceria (doc/7)
    ContractsModule,
    JuridicoDocumentosModule,

    // Suporte / Help Desk — tickets com SLA (doc/9)
    SupportModule,
    HelpArticlesModule,
    CompanyModule,
    // Site Institucional — conteúdo do site público editável pelo Painel Master
    SiteContentModule,
    LanguagesModule,

    // Categorias de serviço — mototáxi, entregas, agendado (doc/17 Fase 6)
    ServiceCategoriesModule,

    // Royalties — cálculo automático mensal para franqueadas
    RoyaltiesModule,

    // Testes reais de conectividade de integrações (Google Maps, gateways, IA, WhatsApp) + QR Code
    IntegrationsModule,

    // Arquitetura multi-gateway: Tenant → Regras → Payment Router → Gateway
    PaymentProvidersModule,

    // Gestão Operacional — como o dinheiro recebido é distribuído (distinto do
    // Payment Routing Engine, que resolve só "como o dinheiro entra")
    WithdrawalsModule,
    OperationalRulesModule,
    LiquidacaoModule,
    OperationalDashboardModule,

    // TGHS — TechDriver Global Help System (Plataforma & Integrações → Central de Ajuda Global)
    HelpContentModule,
    // Gate Mapa de Calor Enterprise — snapshots agregados + camadas + comparativo
    HeatmapModule,
    CentralAtendimentoModule,
    ProgressaoModule,
  ],
  // ThrottlerGuard global — padrão 100 req/min (ThrottlerModule.forRoot).
  // Endpoints críticos sobrescrevem o limite com @Throttle() em cada controller.
  // PerUserThrottlerGuard (P2 — certificação nacional): rastreia por usuário
  // autenticado (JWT sub) em vez de só por IP, pra CGNAT não throttlar
  // usuários legítimos não-relacionados entre si.
  // RLS (Fase B 2026-09-25, Fase C 2026-09-29): todo request declara o contexto
  // de tenant que vale dentro do Postgres (tenant/rede/contador/posse) —
  // ver common/rls/rls.interceptor.ts e ADR-0001.
  providers: [
    { provide: APP_GUARD, useClass: PerUserThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: RlsInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Gate 10.5 — id de correlação em toda requisição HTTP.
    consumer.apply(RequestIdMiddleware).forRoutes('*');
    // RLS Fase C — contexto `autenticacao` declarado para a fase dos guards
    // (JwtStrategy/RolesGuard/ModuleAccessGuard); o RlsInterceptor troca pelo
    // contexto do papel antes do handler.
    consumer.apply(RlsMiddleware).forRoutes('*');
  }
}
