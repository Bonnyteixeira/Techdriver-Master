import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum PromotionTrigger {
  SEM_CORRIDA_7D = 'SEM_CORRIDA_7D', SEM_CORRIDA_15D = 'SEM_CORRIDA_15D', SEM_CORRIDA_30D = 'SEM_CORRIDA_30D',
  ANIVERSARIO = 'ANIVERSARIO', PRIMEIRA_CORRIDA = 'PRIMEIRA_CORRIDA', META_CORRIDAS = 'META_CORRIDAS',
}
export enum PromotionAction {
  ENVIAR_CUPOM = 'ENVIAR_CUPOM', ENVIAR_CASHBACK = 'ENVIAR_CASHBACK', ENVIAR_BENEFICIO = 'ENVIAR_BENEFICIO',
  ENVIAR_PUSH = 'ENVIAR_PUSH', ENVIAR_WHATSAPP = 'ENVIAR_WHATSAPP',
}

@Entity('marketing_auto_promotions')
export class MarketingAutoPromotion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ type: 'enum', enum: PromotionTrigger }) gatilho: PromotionTrigger;
  @Column({ type: 'enum', enum: PromotionAction }) acao: PromotionAction;
  @Column({ name: 'detalhe_acao', type: 'text', nullable: true }) detalheAcao: string;
  // Meta de corridas acumuladas (na vida do passageiro) pro gatilho
  // META_CORRIDAS — nullable porque só faz sentido pra esse gatilho; os
  // outros 5 não usam este campo.
  @Column({ name: 'meta_corridas', type: 'int', nullable: true }) metaCorridas: number | null;
  @Column({ default: true }) ativo: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
