import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

export enum OccurrenceType {
  ASSALTO = 'ASSALTO',
  TENTATIVA_ASSALTO = 'TENTATIVA_ASSALTO',
  AMEACA = 'AMEACA',
  AGRESSAO = 'AGRESSAO',
  ACIDENTE = 'ACIDENTE',
  FURTO = 'FURTO',
  ROUBO = 'ROUBO',
  DANO_VEICULO = 'DANO_VEICULO',
  PROBLEMA_PASSAGEIRO = 'PROBLEMA_PASSAGEIRO',
  PROBLEMA_MOTORISTA = 'PROBLEMA_MOTORISTA',
  FRAUDE = 'FRAUDE',
  OUTROS = 'OUTROS',
}

export enum OccurrenceStatus {
  ABERTA = 'ABERTA',
  EM_ANALISE = 'EM_ANALISE',
  EM_TRATATIVA = 'EM_TRATATIVA',
  RESOLVIDA = 'RESOLVIDA',
  ARQUIVADA = 'ARQUIVADA',
}

export interface OccurrenceAttachments {
  fotos: string[];
  audios: string[];
  documentos: string[];
  boletimOcorrencia: string | null;
  videos: string[];
}

// Central de Ocorrências — módulo Segurança/Risco.
@Entity('security_occurrences')
export class SecurityOccurrence {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() numero: string;
  @Column({ type: 'enum', enum: OccurrenceType }) tipo: OccurrenceType;
  @Column({ type: 'date' }) data: string;
  @Column() hora: string;
  @Column({ nullable: true }) cidade: string;
  @Column({ nullable: true }) bairro: string;
  @Column({ nullable: true }) endereco: string;
  @Column({ name: 'corrida_id', nullable: true }) corridaId: string | null;
  @Column({ name: 'motorista_id', nullable: true }) motoristaId: string | null;
  @Column({ name: 'passageiro_id', nullable: true }) passageiroId: string | null;
  @Column({ name: 'categoria_corrida', nullable: true }) categoriaCorrida: string;
  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true, transformer: decimalTransformer }) lat: number | null;
  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true, transformer: decimalTransformer }) lng: number | null;
  @Column({ nullable: true }) resumo: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ type: 'text', nullable: true }) providencias: string;
  @Column({ type: 'text', nullable: true }) observacoes: string;
  @Column({ type: 'jsonb', default: () => `'{"fotos":[],"audios":[],"documentos":[],"boletimOcorrencia":null,"videos":[]}'` })
  anexos: OccurrenceAttachments;
  @Column({ type: 'enum', enum: OccurrenceStatus, default: OccurrenceStatus.ABERTA }) status: OccurrenceStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
