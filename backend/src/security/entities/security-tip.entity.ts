import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum SecurityTipCategoria {
  DICA = 'DICA',
  BOA_PRATICA = 'BOA_PRATICA',
  PROCEDIMENTO = 'PROCEDIMENTO',
}

// Central de Segurança educativa (app mobile, tela SOS) — conteúdo 100%
// editorial do Painel Master (BR-SOS-009), mesmo espírito de help_articles
// mas propositalmente separado: é conteúdo de segurança, não FAQ geral.
@Entity('security_tips')
export class SecurityTip {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() titulo: string;
  @Column({ type: 'text' }) conteudo: string;
  @Column({ type: 'varchar', default: SecurityTipCategoria.DICA }) categoria: SecurityTipCategoria;
  @Column({ default: 0 }) ordem: number;
  @Column({ default: true }) ativo: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
