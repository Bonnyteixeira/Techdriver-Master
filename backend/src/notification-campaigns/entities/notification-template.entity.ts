import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum NotificationTemplateCategoria {
  PROMOCAO = 'Promoção',
  CAMPANHA = 'Campanha',
  COMUNICADO = 'Comunicado',
  AVISO_OPERACIONAL = 'Aviso Operacional',
  ATUALIZACAO_SISTEMA = 'Atualização do Sistema',
}

@Entity('notification_templates')
export class NotificationTemplate {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column({ length: 160 }) nome: string;
  @Column({ type: 'enum', enum: NotificationTemplateCategoria, default: NotificationTemplateCategoria.COMUNICADO })
  categoria: NotificationTemplateCategoria;

  @Column({ length: 65 }) titulo: string;
  @Column({ length: 240 }) mensagem: string;
  @Column({ type: 'text', nullable: true }) imagem: string | null;
  @Column({ name: 'imagem_nome', nullable: true }) imagemNome: string | null;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
