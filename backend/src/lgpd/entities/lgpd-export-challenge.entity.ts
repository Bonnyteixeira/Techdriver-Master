import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum MetodoSegundoFator {
  TOTP = 'TOTP',
  EMAIL = 'EMAIL',
}

// Desafio de reautenticação forte do autoatendimento de portabilidade
// (POST /lgpd/me/export/challenge → POST /lgpd/me/export). Fica no Postgres,
// não em memória, pra valer igual nas N réplicas do backend. Só o hash do
// código por e-mail é gravado; o TOTP não grava código nenhum (valida contra
// o segredo MFA da conta).
@Entity('lgpd_export_challenges')
export class LgpdExportChallenge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 10 })
  metodo: MetodoSegundoFator;

  @Column({ name: 'codigo_hash', type: 'varchar', nullable: true })
  codigoHash: string | null;

  @Column({ type: 'int', default: 0 })
  tentativas: number;

  @Column({ name: 'expira_em', type: 'timestamp' })
  expiraEm: Date;

  @Column({ name: 'usado_em', type: 'timestamp', nullable: true })
  usadoEm: Date | null;

  @Column({ type: 'varchar', nullable: true })
  ip: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
