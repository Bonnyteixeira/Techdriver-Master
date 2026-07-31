import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';
import { Role } from '../../roles/roles.enum';
import { encryptedColumn } from '../../common/crypto/encrypted-column.transformer';

export enum UserStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
  BLOQUEADO = 'BLOQUEADO',
  PENDENTE = 'PENDENTE',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ name: 'password_hash', select: false })
  passwordHash: string;

  @Column({ type: 'enum', enum: Role, default: Role.TENANT_ADMIN })
  role: Role;

  @Column({ type: 'enum', enum: UserStatus, default: UserStatus.ATIVO })
  status: UserStatus;

  @Column({ name: 'last_login_at', nullable: true })
  lastLoginAt: Date;

  @Column({ name: 'mfa_enabled', default: false })
  mfaEnabled: boolean;

  @Column({ name: 'cargo_id', nullable: true })
  cargoId: string | null;

  // Snapshot editável das permissões do cargo no momento em que foram
  // carregadas nesta conta (mesmo padrão do Funcionario.permissoes no mock de
  // RH) — o guard (ModuleAccessGuard) sempre lê daqui, nunca do AdminCargo
  // diretamente, então mudar o cargo depois não altera retroativamente quem
  // já carregou as permissões. Null/vazio = sem restrição adicional além do
  // enabledModules da franquia (mesma convenção de fallback já usada lá).
  @Column({ type: 'jsonb', nullable: true })
  permissoes: Record<string, { habilitado: boolean; itens: Record<string, boolean> }> | null;

  // P7 (hardening — certificação nacional): segredo TOTP era gravado em texto
  // puro — um dump/vazamento do Postgres permitia gerar códigos MFA válidos
  // pra qualquer conta (inclusive MASTER_ADMIN), anulando a proteção do MFA.
  // Mesmo transformer AES-256-GCM já usado para credenciais de gateway
  // (encrypted-column.transformer.ts) — migração sem downtime, dado legado em
  // texto puro continua legível até o próximo write.
  @Column({ name: 'mfa_secret', nullable: true, select: false, transformer: encryptedColumn })
  mfaSecret: string;

  @Column({ name: 'refresh_token', nullable: true, select: false })
  refreshToken: string;

  @Column({ name: 'reset_password_token', nullable: true, select: false })
  resetPasswordToken: string | null;

  @Column({ name: 'reset_password_expiry', type: 'timestamp', nullable: true, select: false })
  resetPasswordExpiry: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
