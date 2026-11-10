import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Corrida } from './entities/corrida.entity';
import { CorridaMensagem } from './entities/corrida-mensagem.entity';
import { CorridaChatMensagem } from './entities/corrida-chat-mensagem.entity';
import { NoopVoiceProxyProvider, VOICE_PROXY_PROVIDER } from './voz/voice-proxy.provider';
import { CorridaAgendada } from './entities/corrida-agendada.entity';
import { SettlementOutbox } from './entities/settlement-outbox.entity';
import { Ocorrencia } from './entities/ocorrencia.entity';
import { Rating } from '../ratings/entities/rating.entity';
import { CorridasService } from './corridas.service';
import { ReciboCorridaService } from './recibo-corrida.service';
import { CorridasController } from './corridas.controller';
import { CorridasAgendadasService } from './corridas-agendadas.service';
import { CorridasAgendadasController } from './corridas-agendadas.controller';
import { CorridasAgendadasSchedulerService } from './corridas-agendadas-scheduler.service';
import { SettlementOutboxWorkerService } from './settlement-outbox-worker.service';
import { PagamentosWorkerService } from './pagamentos-worker.service';
import { IdempotencyKey } from '../payments/entities/idempotency-key.entity';
import { PaymentProvidersModule } from '../payment-providers/payment-providers.module';
import { CorridasAgendadasProcessor } from './corridas-agendadas.processor';
import { DispatchFollowUpProcessor } from './dispatch-followup.processor';
import { OcorrenciasService } from './ocorrencias.service';
import { OcorrenciasController } from './ocorrencias.controller';
import { CorridaAoVivoController } from './corrida-ao-vivo.controller';
import { CorridaAoVivoService } from './corrida-ao-vivo.service';
import { Location } from '../tracking/entities/location.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { User } from '../users/entities/user.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { CustomService } from '../custom-services/entities/custom-service.entity';
import { PricingRulesModule } from '../pricing-rules/pricing-rules.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { BillingPlansModule } from '../billing-plans/billing-plans.module';
import { MotoristasModule } from '../motoristas/motoristas.module';
import { PassageirosModule } from '../passageiros/passageiros.module';
import { DispatchModule } from '../dispatch/dispatch.module';
import { DynamicFaresModule } from '../dynamic-fares/dynamic-fares.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TrackingModule } from '../tracking/tracking.module';
import { EventsModule } from '../events/events.module';
import { RideEventsModule } from '../ride-events/ride-events.module';
import { WalletsModule } from '../wallets/wallets.module';
import { OperationalRulesModule } from '../operational-rules/operational-rules.module';
import { SettingsModule } from '../settings/settings.module';
import { PaymentsModule } from '../payments/payments.module';
import { MarketingModule } from '../marketing/marketing.module';
import { CuponsModule } from '../cupons/cupons.module';
import { SecurityRiskArea } from '../security/entities/security-risk-area.entity';
import { HeatmapModule } from '../heatmap/heatmap.module';
import { GeofencesModule } from '../geofences/geofences.module';
import { StorageModule } from '../storage/storage.module';
import { CorridaCotacao } from './cotacao/corrida-cotacao.entity';
import { CotacaoService } from './cotacao/cotacao.service';
import { RotaEstimativaService } from './cotacao/rota-estimativa.service';
import { CotacaoController } from './cotacao/cotacao.controller';
import { RatingsModule } from '../ratings/ratings.module';
import { CobrancasMotoristaModule } from '../cobrancas-motorista/cobrancas-motorista.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Corrida, CorridaMensagem, Motorista, Passageiro, Veiculo, ServiceCategory, CustomService, CorridaAgendada, Ocorrencia, User, Rating, SecurityRiskArea, SettlementOutbox, Location, CorridaCotacao, IdempotencyKey, CorridaChatMensagem]),
    PaymentProvidersModule,
    PricingRulesModule,
    PricingEngineModule,
    BillingPlansModule,
    MotoristasModule,
    PassageirosModule,
    DispatchModule,
    DynamicFaresModule,
    NotificationsModule,
    TrackingModule,
    EventsModule,
    RideEventsModule,
    WalletsModule,
    OperationalRulesModule,
    SettingsModule,
    PaymentsModule,
    MarketingModule,
    CuponsModule,
    HeatmapModule,
    GeofencesModule,
    StorageModule,
    RatingsModule,
    CobrancasMotoristaModule,
  ],
  // 3ª passada (red-team): os sub-controllers vêm ANTES do CorridasController —
  // `GET /corridas/:id` (ParseUUIDPipe) sombreava `GET /corridas/agendadas` e
  // `GET /corridas/ocorrencias` (casava "agendadas"/"ocorrencias" como :id e
  // devolvia 400 "uuid is expected"), deixando as duas listagens inacessíveis.
  // Falhava fechado (sem vazamento), mas as telas não carregavam.
  controllers: [CorridasAgendadasController, OcorrenciasController, CorridaAoVivoController, CotacaoController, CorridasController],
  providers: [
    CorridasService, CorridaAoVivoService,
    // RN-061 / D5 — sem provedor de voz real ainda (B-04): Noop.
    { provide: VOICE_PROXY_PROVIDER, useClass: NoopVoiceProxyProvider },
    ReciboCorridaService, CorridasAgendadasService, CorridasAgendadasSchedulerService, CorridasAgendadasProcessor, OcorrenciasService, DispatchFollowUpProcessor, SettlementOutboxWorkerService, CotacaoService, RotaEstimativaService, PagamentosWorkerService,
  ],
  // CorridasAgendadasService exportado para a Central de Atendimento orquestrar
  // o fluxo "Nova Solicitação" (imediata ou agendada) num único endpoint.
  exports: [CorridasService, CorridasAgendadasService],
})
export class CorridasModule {}
