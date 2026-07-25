import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { CriteriosSegmentacao } from './notification-segment.entity';

export enum NotificationTipoEnvio {
  AGORA = 'AGORA',
  AGENDADO = 'AGENDADO',
}

export enum NotificationDestinatarioTipo {
  TODOS_USUARIOS = 'TODOS_USUARIOS',
  TODOS_MOTORISTAS = 'TODOS_MOTORISTAS',
  TODOS_PASSAGEIROS = 'TODOS_PASSAGEIROS',
  MOTORISTAS = 'MOTORISTAS',
  PASSAGEIROS = 'PASSAGEIROS',
  SEGMENTACAO_PERSONALIZADA = 'SEGMENTACAO_PERSONALIZADA',
}

export enum NotificationCampaignStatus {
  AGENDADA = 'AGENDADA',
  EM_PROCESSAMENTO = 'EM_PROCESSAMENTO',
  CONCLUIDA = 'CONCLUIDA',
  CANCELADA = 'CANCELADA',
}

@Entity('notification_campaigns')
export class NotificationCampaign {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column({ length: 65 }) titulo: string;
  @Column({ length: 240 }) mensagem: string;
  @Column({ type: 'text', nullable: true }) imagem: string | null;
  @Column({ name: 'imagem_nome', nullable: true }) imagemNome: string | null;
  @Column({ name: 'url_destino', nullable: true }) urlDestino: string | null;

  @Column({ name: 'tipo_envio', type: 'enum', enum: NotificationTipoEnvio }) tipoEnvio: NotificationTipoEnvio;
  @Column({ name: 'data_agendada', type: 'date', nullable: true }) dataAgendada: string | null;
  @Column({ name: 'hora_agendada', length: 5, nullable: true }) horaAgendada: string | null;

  @Column({ name: 'destinatario_tipo', type: 'enum', enum: NotificationDestinatarioTipo }) destinatarioTipo: NotificationDestinatarioTipo;
  @Column({ name: 'segmentacao_nome', nullable: true }) segmentacaoNome: string | null;
  @Column({ type: 'jsonb', nullable: true }) criterios: CriteriosSegmentacao | null;

  @Column({ type: 'enum', enum: NotificationCampaignStatus, default: NotificationCampaignStatus.AGENDADA })
  status: NotificationCampaignStatus;

  @Column({ name: 'destinatarios_count', default: 0 }) destinatariosCount: number;
  @Column({ name: 'entregues_count', default: 0 }) entreguesCount: number;
  // Sempre 0 hoje — abertura de push só é rastreável com um app mobile real
  // reportando o evento; sem isso, fingir uma taxa de abertura seria simular dado
  // que ninguém mediu. Fica pronto para quando existir esse reporte.
  @Column({ name: 'abertos_count', default: 0 }) abertosCount: number;
  @Column({ name: 'falhas_count', default: 0 }) falhasCount: number;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
  @Column({ name: 'enviado_em', type: 'timestamp', nullable: true }) enviadoEm: Date | null;
}
