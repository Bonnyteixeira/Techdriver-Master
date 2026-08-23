import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

export enum PassageiroStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
  BLOQUEADO = 'BLOQUEADO',
  PENDENTE = 'PENDENTE',
}

@Entity('passageiros')
export class Passageiro {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  // Wizard de autocadastro (app mobile) — vínculo com a conta de login real,
  // criada junto com o Passageiro em PassengerRegistrationService.register()
  // (mesmo padrão de Motorista.userId). Null para passageiros cadastrados
  // pelo admin via Painel Master antes de o autocadastro existir.
  @Column({ name: 'user_id', nullable: true })
  userId: string | null;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ nullable: true })
  cpf: string;

  @Column({ name: 'birth_date', type: 'date', nullable: true })
  birthDate: Date;

  @Column({ name: 'profile_photo_url', nullable: true })
  profilePhotoUrl: string;

  @Column({ type: 'enum', enum: PassageiroStatus, default: PassageiroStatus.ATIVO })
  status: PassageiroStatus;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, nullable: true })
  rating: number;

  @Column({ name: 'total_rides', default: 0 })
  totalRides: number;

  // Preenchido por CorridasService.finalizar() — última corrida concluída
  // pelo passageiro (mesmo padrão em Motorista.lastRideAt).
  @Column({ name: 'last_ride_at', type: 'timestamp', nullable: true })
  lastRideAt: Date | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  balance: number;

  @Column({ name: 'block_reason', nullable: true })
  blockReason: string;

  @Column({ nullable: true })
  address: string;

  // Onboarding (etapa 2, BR-PASS-002) — granularidade que faltava pra
  // autopreencher endereço via CEP como o motorista já faz
  // (UpdateMyProfileDto). Todos opcionais: endereço não bloqueia o uso do app.
  @Column({ name: 'address_number', nullable: true })
  addressNumber: string;

  @Column({ name: 'address_complement', nullable: true })
  addressComplement: string;

  @Column({ nullable: true })
  neighborhood: string;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true })
  state: string;

  @Column({ name: 'zip_code', nullable: true })
  zipCode: string;

  @Column({ name: 'referral_code', nullable: true, unique: true })
  referralCode: string;

  @Column({ name: 'referred_by', nullable: true })
  referredBy: string;

  // Coluna existe desde a migration 1700000014000 mas nunca tinha sido mapeada em
  // nenhuma entity — sem app mobile ainda, nunca foi preenchida por um dispositivo
  // real; mapeada agora para o pipeline de Central de Notificações (backend/src/
  // notification-campaigns) já sair pronta para quando o app mobile existir.
  @Column({ name: 'fcm_token', nullable: true })
  fcmToken: string | null;

  // Onboarding (Etapa 05, BR-PASS-011) — preferência simples de "aceito pagar
  // em dinheiro", default true (dinheiro é o fallback universal, nenhum
  // passageiro deveria sair do cadastro sem nenhuma forma de pagar). Cartão
  // tokenizado e chave Pix (reembolso) ficam em tabelas próprias — ver
  // PassengerCardToken/PassengerPixKey (backend/src/security/entities/).
  @Column({ name: 'aceita_dinheiro', default: true })
  aceitaDinheiro: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
