import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum SupportArea {
  TECNOLOGIA = 'TECNOLOGIA',
  FINANCEIRO = 'FINANCEIRO',
  JURIDICO = 'JURIDICO',
  COMERCIAL = 'COMERCIAL',
  OPERACIONAL = 'OPERACIONAL',
  CONTABILIDADE = 'CONTABILIDADE',
}

// Overlay operacional sobre backend/src/hr — o funcionário continua sendo
// dono do RH; esta tabela só guarda a camada própria da Central de Suporte
// (área de atendimento + disponibilidade). tenantId é sempre derivado do
// HrEmployee no momento do upsert (nunca aceito direto do cliente) — ver
// SupportOpsService.upsertTeamMember.
@Entity('support_team_members')
export class SupportTeamMember {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  @Column({ name: 'funcionario_id', type: 'uuid', unique: true }) funcionarioId: string;

  @Column({ type: 'enum', enum: SupportArea }) area: SupportArea;
  @Column({ default: true }) disponivel: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
