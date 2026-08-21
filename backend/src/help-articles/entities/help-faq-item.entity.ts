import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum HelpFaqStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
}

@Entity('help_faq_items')
export class HelpFaqItem {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'categoria_id', type: 'uuid', nullable: true }) categoriaId: string | null;

  @Column() pergunta: string;
  @Column({ type: 'text' }) resposta: string;
  @Column({ default: 0 }) ordem: number;
  @Column({ type: 'varchar', default: HelpFaqStatus.ATIVO }) status: HelpFaqStatus;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
