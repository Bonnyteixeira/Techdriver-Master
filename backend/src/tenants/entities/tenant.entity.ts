import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

export enum TenantType {
  PROPRIA = 'PROPRIA',
  FRANQUIA = 'FRANQUIA',
  WHITE_LABEL = 'WHITE_LABEL',
}

// Slug fixo do tenant Matriz criado em database/seeds/run-seeds.ts — é a visão
// da rede, nunca uma operação (franquia, cidade ou unidade).
export const HOLDING_SLUG = 'techdriver-holding';

export enum TenantStatus {
  PENDENTE = 'PENDENTE',
  EM_ANALISE = 'EM_ANALISE',
  ATIVO = 'ATIVO',
  SUSPENSO = 'SUSPENSO',
  BLOQUEADO = 'BLOQUEADO',
  ENCERRADO = 'ENCERRADO',
}

@Entity('tenants')
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ name: 'legal_name', nullable: true })
  legalName: string;

  @Column({ unique: true })
  slug: string;

  @Column({ name: 'tenant_type', type: 'enum', enum: TenantType, default: TenantType.FRANQUIA })
  tenantType: TenantType;

  @Column({ type: 'enum', enum: TenantStatus, default: TenantStatus.PENDENTE })
  status: TenantStatus;

  // Indique e Ganhe — Franquia→Franquia (ver backend/src/referrals). Mesmo
  // padrão de Motorista.referralCode/Passageiro.referralCode.
  @Column({ name: 'referral_code', nullable: true })
  referralCode: string | null;

  @Column({ name: 'referred_by_tenant_id', nullable: true })
  referredByTenantId: string | null;

  @Column({ nullable: true })
  document: string;

  @Column({ name: 'state_registration', nullable: true })
  stateRegistration: string;

  @Column({ name: 'municipal_registration', nullable: true })
  municipalRegistration: string;

  @Column({ name: 'contact_email' })
  contactEmail: string;

  @Column({ name: 'contact_phone', nullable: true })
  contactPhone: string;

  // Responsável legal da operação (RN-FRQ / wizard de implantação — doc/FRANCHISE_OPERATION_MANUAL.md)
  @Column({ name: 'legal_rep_name', nullable: true })
  legalRepName: string;

  @Column({ name: 'legal_rep_cpf', nullable: true })
  legalRepCpf: string;

  @Column({ name: 'legal_rep_rg', nullable: true })
  legalRepRg: string;

  @Column({ name: 'legal_rep_email', nullable: true })
  legalRepEmail: string;

  @Column({ name: 'legal_rep_phone', nullable: true })
  legalRepPhone: string;

  @Column({ name: 'zip_code', nullable: true })
  zipCode: string;

  @Column({ nullable: true })
  address: string;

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

  @Column({ default: 'BR' })
  country: string;

  // Módulos/subpáginas liberados para esta franquia — { [moduloId]: { habilitado, itens: { [item]: boolean } } }
  @Column({ name: 'enabled_modules', type: 'jsonb', nullable: true, default: {} })
  enabledModules: Record<string, { habilitado: boolean; itens: Record<string, boolean> }>;

  // Métodos de pagamento liberados pro passageiro nesta franquia (valores de
  // Corrida.PagamentoMetodo — PIX/CARTAO_CREDITO/CARTAO_DEBITO/
  // CARTEIRA_DIGITAL/DINHEIRO). Null = sem restrição (mesma filosofia de
  // enabledModules ausente = tudo liberado) — o wizard de Métodos de
  // Pagamento do app mobile só filtra as opções quando este campo existe.
  @Column({ name: 'enabled_payment_methods', type: 'jsonb', nullable: true })
  enabledPaymentMethods: string[] | null;

  @Column({ name: 'app_name', nullable: true })
  appName: string;

  @Column({ name: 'logo_url', nullable: true })
  logoUrl: string;

  @Column({ name: 'icon_url', nullable: true })
  iconUrl: string;

  @Column({ name: 'splash_url', nullable: true })
  splashUrl: string;

  @Column({ name: 'primary_color', default: '#0055FF' })
  primaryColor: string;

  @Column({ name: 'secondary_color', default: '#111111' })
  secondaryColor: string;

  @Column({ name: 'accent_color', nullable: true })
  accentColor: string;

  @Column({ name: 'font_family', default: 'Inter' })
  fontFamily: string;

  // White Label: aplicar a mesma marca (logo, nome, cores) ao Painel quando um
  // usuário desta operação entra — configurado na Minha Marca.
  @Column({ name: 'painel_usa_marca', type: 'boolean', default: false })
  painelUsaMarca: boolean;

  @Column({ name: 'suspension_reason', nullable: true })
  suspensionReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
