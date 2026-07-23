import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export interface NivelFidelidade {
  corridasNecessarias: number;
  recompensaTipo: 'CUPOM' | 'CASHBACK' | 'CORRIDA_GRATIS' | 'DESCONTO' | 'BENEFICIO_ESPECIAL';
  recompensaDescricao: string;
}

@Entity('marketing_loyalty_programs')
export class MarketingLoyaltyProgram {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() nome: string;
  @Column({ type: 'jsonb', default: [] }) niveis: NivelFidelidade[];
  @Column({ default: true }) ativo: boolean;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
