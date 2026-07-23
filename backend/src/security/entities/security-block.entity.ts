import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum BlockTarget {
  MOTORISTA = 'MOTORISTA',
  PASSAGEIRO = 'PASSAGEIRO',
  VEICULO = 'VEICULO',
  CATEGORIA = 'CATEGORIA',
  USUARIO_INTERNO = 'USUARIO_INTERNO',
}

export enum BlockReason {
  FRAUDE = 'FRAUDE',
  SEGURANCA = 'SEGURANCA',
  DOCUMENTACAO = 'DOCUMENTACAO',
  INADIMPLENCIA = 'INADIMPLENCIA',
  OCORRENCIA_GRAVE = 'OCORRENCIA_GRAVE',
  DECISAO_ADMINISTRATIVA = 'DECISAO_ADMINISTRATIVA',
}

// Bloqueios (central única) — módulo Segurança/Risco.
@Entity('security_blocks')
export class SecurityBlock {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column({ name: 'alvo_tipo', type: 'enum', enum: BlockTarget }) alvoTipo: BlockTarget;
  @Column({ name: 'alvo_id' }) alvoId: string;
  @Column({ name: 'alvo_nome', nullable: true }) alvoNome: string;
  @Column({ type: 'enum', enum: BlockReason }) motivo: BlockReason;
  @Column({ type: 'text', nullable: true }) observacoes: string;
  @Column({ default: true }) ativo: boolean;
  @Column({ name: 'criado_por', nullable: true }) criadoPor: string;
  @CreateDateColumn({ name: 'criado_em' }) criadoEm: Date;
  @Column({ name: 'encerrado_em', type: 'timestamp', nullable: true }) encerradoEm: Date | null;
}
