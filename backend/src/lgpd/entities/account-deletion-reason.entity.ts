import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Motivos exibidos no Select da tela "Excluir Conta" (app motorista) — nome
// 100% do Painel Master (mesmo raciocínio de ComplaintCategory), nunca
// hardcoded no app. Sem mapeamento pra nenhum enum de negócio (diferente de
// ComplaintCategory→TicketCategory): o motivo aqui é só descritivo, viaja
// como texto dentro de LgpdRequest.description.
@Entity('account_deletion_reasons')
export class AccountDeletionReason {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column({ default: true }) ativo: boolean;
  @Column({ default: 0 }) ordem: number;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
