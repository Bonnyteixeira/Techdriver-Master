import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum LgpdRequestType {
  CONFIRMACAO = 'CONFIRMACAO',
  ACESSO = 'ACESSO',
  CORRECAO = 'CORRECAO',
  PORTABILIDADE = 'PORTABILIDADE',
  REVOGACAO = 'REVOGACAO',
  EXCLUSAO = 'EXCLUSAO',
  INFORMACOES = 'INFORMACOES',
}

// GATE FINAL (Zero Ressalvas) — ressalva 02: máquina de estados formal.
// ABERTO/EM_ANALISE do enunciado mapeiam 1:1 pros valores já em produção
// (PENDENTE/EM_ANDAMENTO — renomear quebraria dados existentes sem ganho
// real); APROVADO é o único valor novo, aditivo (ALTER TYPE ... ADD VALUE,
// migration 1700000134000). Transições válidas em LgpdService.LGPD_TRANSICOES:
//   PENDENTE → EM_ANDAMENTO | RECUSADO
//   EM_ANDAMENTO → APROVADO | RECUSADO
//   APROVADO → CONCLUIDO | RECUSADO   (exportUserData/anonymizeUser SÓ executam a partir daqui)
//   CONCLUIDO / RECUSADO → (terminais, nenhuma transição)
export enum LgpdRequestStatus {
  PENDENTE = 'PENDENTE',
  EM_ANDAMENTO = 'EM_ANDAMENTO',
  APROVADO = 'APROVADO',
  CONCLUIDO = 'CONCLUIDO',
  RECUSADO = 'RECUSADO',
}

@Entity('lgpd_requests')
export class LgpdRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'request_type', type: 'enum', enum: LgpdRequestType })
  requestType: LgpdRequestType;

  @Column({ type: 'enum', enum: LgpdRequestStatus, default: LgpdRequestStatus.PENDENTE })
  status: LgpdRequestStatus;

  @Column({ nullable: true })
  description: string;

  // Só preenchido pra solicitações self-service (app mobile — hoje só
  // EXCLUSAO/"Excluir Conta"). Formato EXC-ANO-00001, mesmo esquema de
  // support_tickets.protocolo (support.service.ts) — não existia nenhum
  // protocolo pra requests criadas pelo Painel Master antes disto.
  @Column({ nullable: true })
  protocolo: string | null;

  @Column({ name: 'response_notes', nullable: true })
  responseNotes: string;

  @Column({ name: 'responded_at', type: 'timestamp', nullable: true })
  respondedAt: Date | null;

  @Column({ nullable: true })
  ip: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
