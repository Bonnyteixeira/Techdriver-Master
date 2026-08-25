import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

export enum PanicStatus {
  ATIVO = 'ATIVO',
  RECONHECIDO = 'RECONHECIDO',
  ENCERRADO = 'ENCERRADO',
}

// Botões de Pânico — módulo Segurança/Risco.
@Entity('security_panic_events')
export class SecurityPanicEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  // Exatamente um dos dois pares é preenchido — nunca os dois, nunca nenhum
  // (ver migration AddPassageiroToSecurityPanicEvents1700000096000).
  @Column({ name: 'motorista_id', nullable: true }) motoristaId: string | null;
  @Column({ name: 'motorista_nome', nullable: true }) motoristaNome: string;
  @Column({ name: 'passageiro_id', nullable: true }) passageiroId: string | null;
  @Column({ name: 'passageiro_nome', nullable: true }) passageiroNome: string | null;
  @Column({ name: 'corrida_id', nullable: true }) corridaId: string | null;
  @Column({ type: 'decimal', precision: 10, scale: 6 }) lat: number;
  @Column({ type: 'decimal', precision: 10, scale: 6 }) lng: number;
  @Column({ name: 'data_hora', type: 'timestamp' }) dataHora: Date;
  @Column({ type: 'enum', enum: PanicStatus, default: PanicStatus.ATIVO }) status: PanicStatus;
  @Column({ type: 'text', nullable: true }) observacoes: string;
  @Column({ name: 'reconhecido_por', nullable: true }) reconhecidoPor: string | null;
  @Column({ name: 'reconhecido_em', type: 'timestamp', nullable: true }) reconhecidoEm: Date | null;
}
