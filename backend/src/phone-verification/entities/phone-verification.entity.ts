import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export enum PhoneVerificationPurpose {
  CADASTRO_PASSAGEIRO = 'CADASTRO_PASSAGEIRO',
  CADASTRO_MOTORISTA = 'CADASTRO_MOTORISTA',
}

// RN-038 — um código OTP enviado ao telefone (WhatsApp por padrão; SMS
// opcional). Só o hash do código é guardado.
@Entity('phone_verifications')
export class PhoneVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @Column({ type: 'varchar', length: 30 })
  purpose: PhoneVerificationPurpose;

  @Column({ name: 'code_hash', type: 'varchar', length: 64, select: false })
  codeHash: string;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'max_attempts', type: 'int', default: 5 })
  maxAttempts: number;

  @Column({ name: 'expires_at', type: 'timestamp' })
  expiresAt: Date;

  @Column({ name: 'verified_at', type: 'timestamp', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'consumed_at', type: 'timestamp', nullable: true })
  consumedAt: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
