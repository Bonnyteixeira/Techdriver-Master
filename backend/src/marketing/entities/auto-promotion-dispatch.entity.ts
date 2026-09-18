import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Rastro real de disparo do motor de Promoções Automáticas (ver
// MarketingService.avaliarAutoPromocoesRideTrigger e o job diário em
// AutoPromotionsScheduler) — `ciclo` identifica a janela que já recebeu o
// disparo pra este par promoção×passageiro (ex.: "2026-09-16" pro gatilho
// diário de inatividade, ou "TOTAL" pros gatilhos de corrida que só disparam
// uma vez na vida do passageiro — PRIMEIRA_CORRIDA/META_CORRIDAS). Sem isto,
// reavaliar o job diário credita ENVIAR_CUPOM/PUSH de novo todo dia enquanto
// a condição continuar verdadeira.
@Entity('marketing_auto_promotion_dispatches')
export class MarketingAutoPromotionDispatch {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ name: 'promotion_id' }) promotionId: string;
  @Column({ name: 'passageiro_id' }) passageiroId: string;
  @Column() ciclo: string;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
