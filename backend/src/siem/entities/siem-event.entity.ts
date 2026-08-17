import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

// Ações monitoradas — alinhadas com doc/10 §Logs e §Monitoramento de Segurança
export enum SiemAction {
  LOGIN_SUCCESS       = 'LOGIN_SUCCESS',
  LOGIN_FAILED        = 'LOGIN_FAILED',
  LOGOUT              = 'LOGOUT',
  MFA_SUCCESS         = 'MFA_SUCCESS',
  MFA_FAILED          = 'MFA_FAILED',
  PASSWORD_CHANGED    = 'PASSWORD_CHANGED',
  PASSWORD_RESET      = 'PASSWORD_RESET',
  PAYMENT_PROCESSED   = 'PAYMENT_PROCESSED',
  PAYMENT_REFUNDED    = 'PAYMENT_REFUNDED',
  ADMIN_ACTION        = 'ADMIN_ACTION',
  TENANT_SUSPENDED    = 'TENANT_SUSPENDED',
  TENANT_BLOCKED      = 'TENANT_BLOCKED',
  SUSPICIOUS_ACTIVITY = 'SUSPICIOUS_ACTIVITY',
  BIOMETRIC_ENABLED         = 'BIOMETRIC_ENABLED',
  BIOMETRIC_DISABLED        = 'BIOMETRIC_DISABLED',
  BIOMETRIC_LOGIN_SUCCESS   = 'BIOMETRIC_LOGIN_SUCCESS',
  BIOMETRIC_LOGIN_FAILED    = 'BIOMETRIC_LOGIN_FAILED',
  BIOMETRIC_DEVICE_MISMATCH = 'BIOMETRIC_DEVICE_MISMATCH',
  // Formas de Recebimento do motorista (conta bancária/chave Pix criada,
  // editada, excluída ou trocada de principal) — ver
  // DriverPaymentMethodsService, migration 1700000073000.
  PAYMENT_METHOD_CHANGED = 'PAYMENT_METHOD_CHANGED',
}

// Severidade para triagem no SIEM
export enum SiemSeverity {
  LOW      = 'LOW',
  MEDIUM   = 'MEDIUM',
  HIGH     = 'HIGH',
  CRITICAL = 'CRITICAL',
}

// Campos definidos em doc/10 §Dados do Log: Usuário, IP, Data, Hora, Dispositivo, Tenant, Ação
@Entity('siem_events')
@Index(['tenantId', 'createdAt'])
@Index(['action'])
export class SiemEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'user_id', nullable: true })
  userId: string;

  @Column({ type: 'enum', enum: SiemAction })
  action: SiemAction;

  @Column({ type: 'enum', enum: SiemSeverity, default: SiemSeverity.LOW })
  severity: SiemSeverity;

  @Column({ nullable: true })
  ip: string;

  @Column({ name: 'user_agent', nullable: true })
  userAgent: string;

  // Contexto adicional serializado (ex: motivo de falha, recurso afetado)
  @Column({ type: 'json', nullable: true })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
