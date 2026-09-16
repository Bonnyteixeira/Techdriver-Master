import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Rastro real de níveis de Fidelidade já concedidos (ver
// MarketingService.avaliarFidelidadeSeElegivel) — sem isto, toda corrida
// finalizada re-avaliaria o passageiro contra TODOS os níveis do programa e
// notificaria de novo um nível já alcançado antes. `nivelIndex` é a posição
// do nível dentro do array `niveis` do programa no momento da concessão
// (níveis são ordenados por corridasNecessarias crescente na tela).
@Entity('marketing_loyalty_redemptions')
export class MarketingLoyaltyRedemption {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ name: 'program_id' }) programId: string;
  @Column({ name: 'passageiro_id' }) passageiroId: string;
  @Column({ name: 'nivel_index' }) nivelIndex: number;
  @Column({ name: 'recompensa_tipo' }) recompensaTipo: string;
  @Column({ name: 'recompensa_descricao', type: 'text' }) recompensaDescricao: string;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
