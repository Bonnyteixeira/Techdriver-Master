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
  @Column({ default: true }) ativo: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
