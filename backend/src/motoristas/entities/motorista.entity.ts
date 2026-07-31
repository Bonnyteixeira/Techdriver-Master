import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

export enum MotoristaSatus {
  PENDENTE = 'PENDENTE',
  EM_ANALISE = 'EM_ANALISE',
  ATIVO = 'ATIVO',
  SUSPENSO = 'SUSPENSO',
  BLOQUEADO = 'BLOQUEADO',
  INATIVO = 'INATIVO',
}

// P7 (hardening — certificação nacional): achado real na homologação E2E —
// POST /motoristas/:id/status sempre retornava 500, gravando em
// `onlineStatus` sem essa coluna existir na entity nem no banco (`as any`
// escondia o erro de tipo). Endpoint existia, DTO existia, mas nunca
// funcionou. Nullable: o dispatch real não lê este campo (usa a posição
// real via `tracking`, ver dispatch.service.ts) — é só o status manual que
// o próprio motorista/atendimento pode alternar na tela, sem efeito no
// motor de despacho.
export enum MotoristaOnlineStatus {
  ONLINE = 'ONLINE',
  OFFLINE = 'OFFLINE',
  BUSY = 'BUSY',
}

export enum CnhCategoria {
  A = 'A',
  B = 'B',
  AB = 'AB',
  C = 'C',
  D = 'D',
  E = 'E',
}

@Entity('motoristas')
export class Motorista {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ unique: true })
  cpf: string;

  @Column({ name: 'birth_date', type: 'date', nullable: true })
  birthDate: Date;

  @Column({ name: 'cnh_number', nullable: true })
  cnhNumber: string;

  @Column({ name: 'cnh_category', type: 'enum', enum: CnhCategoria, nullable: true })
  cnhCategory: CnhCategoria;

  @Column({ name: 'cnh_expiry', type: 'date', nullable: true })
  cnhExpiry: Date;

  @Column({ type: 'enum', enum: MotoristaSatus, default: MotoristaSatus.PENDENTE })
  status: MotoristaSatus;

  @Column({ name: 'online_status', type: 'enum', enum: MotoristaOnlineStatus, nullable: true })
  onlineStatus: MotoristaOnlineStatus | null;

  @Column({ name: 'profile_photo_url', nullable: true })
  profilePhotoUrl: string;

  @Column({ name: 'cnh_front_url', nullable: true })
  cnhFrontUrl: string;

  @Column({ name: 'cnh_back_url', nullable: true })
  cnhBackUrl: string;

  @Column({ name: 'address_proof_url', nullable: true })
  addressProofUrl: string;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, nullable: true })
  rating: number;

  @Column({ name: 'total_rides', default: 0 })
  totalRides: number;

  // Preenchido por CorridasService.finalizar() — última corrida concluída
  // pelo motorista.
  @Column({ name: 'last_ride_at', type: 'timestamp', nullable: true })
  lastRideAt: Date | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  balance: number;

  @Column({ name: 'pix_key', nullable: true })
  pixKey: string;

  @Column({ name: 'pix_key_type', nullable: true })
  pixKeyType: string;

  @Column({ name: 'suspension_reason', nullable: true })
  suspensionReason: string;

  @Column({ nullable: true })
  address: string;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true })
  state: string;

  @Column({ name: 'zip_code', nullable: true })
  zipCode: string;

  // Coluna existe desde a migration 1700000014000 mas nunca tinha sido mapeada em
  // nenhuma entity — sem app mobile ainda, nunca foi preenchida por um dispositivo
  // real; mapeada agora para o pipeline de Central de Notificações (backend/src/
  // notification-campaigns) já sair pronta para quando o app mobile existir.
  @Column({ name: 'fcm_token', nullable: true })
  fcmToken: string | null;

  // Categorias de serviço que o motorista está habilitado a atender (Tela
  // "Categorias Habilitadas") — jsonb, mesmo padrão de Tenant.enabledModules;
  // null = nunca configurado, frontend aplica o default (só "economico" ativo).
  @Column({ name: 'enabled_categories', type: 'jsonb', nullable: true })
  enabledCategories: Record<string, boolean> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
