import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Categorias da tela "Objetos Perdidos" (app passageiro) — nome exibido é
// 100% do Painel Master (mesmo espírito de ComplaintCategory, mesmo motor
// de tickets support_tickets, nunca duplicado num módulo à parte).
@Entity('lost_item_categories')
export class LostItemCategory {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column({ default: true }) ativo: boolean;
  @Column({ default: 0 }) ordem: number;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
