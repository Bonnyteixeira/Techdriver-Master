import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// "categorias" existia no protótipo (checkbox de ServiceCategory) mas nunca foi
// aplicado de verdade no cálculo de audiência — Motorista/Passageiro não têm
// nenhum vínculo real com ServiceCategory. Removido daqui por honestidade, mesmo
// motivo que já removeu o filtro de categoria fictício do Mapa de Calor.
export interface CriteriosSegmentacao {
  franquiaIds: string[];
  cidades: string[];
  publico: 'MOTORISTAS' | 'PASSAGEIROS' | 'AMBOS';
  status: 'ATIVOS' | 'INATIVOS' | 'TODOS';
  cadastradoApos: string | null;
  faixaUtilizacaoMin: number | null;
  faixaUtilizacaoMax: number | null;
}

@Entity('notification_segments')
export class NotificationSegment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column({ length: 160 }) nome: string;
  @Column({ type: 'text', nullable: true }) descricao: string | null;
  @Column({ type: 'jsonb' }) criterios: CriteriosSegmentacao;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
