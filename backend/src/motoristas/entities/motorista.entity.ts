import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

// Fluxo de aprovação de cadastro (Master → Motoristas → Aprovações):
// PENDENTE → EM_ANALISE → (DOCUMENTACAO_PENDENTE ⇄ AGUARDANDO_CORRECAO) →
// ATIVO ("aprovado", motorista já opera) | REPROVADO (cadastro recusado —
// distinto de BLOQUEADO, que é ação disciplinar sobre um motorista já ativo).
// Não existe um valor "APROVADO" separado de propósito: seria um segundo
// conceito de "motorista pode operar" competindo com ATIVO, que dezenas de
// outros módulos (dispatch, wallets, corridas) já usam como fonte única de
// verdade — "aprovar o cadastro" simplesmente transiciona pra ATIVO.
export enum MotoristaSatus {
  PENDENTE = 'PENDENTE',
  EM_ANALISE = 'EM_ANALISE',
  DOCUMENTACAO_PENDENTE = 'DOCUMENTACAO_PENDENTE',
  AGUARDANDO_CORRECAO = 'AGUARDANDO_CORRECAO',
  ATIVO = 'ATIVO',
  REPROVADO = 'REPROVADO',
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
export enum MotoristaOrigem {
  AUTOCADASTRO = 'AUTOCADASTRO',
  PAINEL = 'PAINEL',
}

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

  // Missão Enterprise Gold (Serviços Personalizados, achado C —
  // Elegibilidade) — `compatibilidade.aceitaPet` era só informativo na
  // tela; vira preferência real do motorista, editável no próprio perfil.
  // Default true: motorista já cadastrado antes desta migration não é
  // silenciosamente excluído de nenhuma corrida que já aceitava — muda de
  // comportamento só quem desmarcar a opção depois.
  @Column({ name: 'aceita_pet', default: true })
  aceitaPet: boolean;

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

  @Column({ name: 'address_number', nullable: true })
  addressNumber: string | null;

  @Column({ name: 'address_complement', nullable: true })
  addressComplement: string | null;

  @Column({ nullable: true })
  neighborhood: string | null;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true })
  state: string;

  @Column({ name: 'zip_code', nullable: true })
  zipCode: string;

  // Etapa de Endereço do wizard (app mobile) — sempre 'Brasil' na prática
  // (ViaCEP, chamado pelo app, só resolve CEP brasileiro; ver
  // driver-registration/screens/AddressScreen.tsx no app), mas mapeado como
  // coluna própria pra não travar o cadastro caso o motorista edite
  // manualmente sem passar pelo autopreenchimento. Mesmo raciocínio de
  // Passageiro.country (migration 1700000093000).
  @Column({ nullable: true })
  country: string;

  // "Editar Perfil" (app motorista) — coletados na Etapa 02 do wizard
  // (sexo) ou só a partir de Editar Perfil (os demais, nunca fizeram parte
  // do autocadastro). Ver migration 1700000084000.
  @Column({ nullable: true })
  sexo: string | null;

  @Column({ name: 'estado_civil', nullable: true })
  estadoCivil: string | null;

  @Column({ nullable: true, default: 'Brasileira' })
  nacionalidade: string | null;

  @Column({ name: 'phone_secondary', nullable: true })
  phoneSecondary: string | null;

  // BR-PROF-005: quando a foto muda (self-service, motoristas.me/profile/
  // photo), grava aqui — "Última atualização" na tela, distinto de
  // `updatedAt` (que muda pra qualquer campo do perfil, não só a foto).
  @Column({ name: 'photo_updated_at', type: 'timestamp', nullable: true })
  photoUpdatedAt: Date | null;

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

  // Wizard de autocadastro (app mobile) — vínculo com a conta de login real,
  // criada junto com o Motorista em DriverRegistrationService.register() (mesmo
  // padrão de HrEmployee.userId). Null para motoristas cadastrados pelo admin
  // via Painel Master antes de o autocadastro existir, ou sem acesso ainda.
  @Column({ name: 'user_id', nullable: true })
  userId: string | null;

  // Modalidade operacional escolhida na Etapa 08 do wizard (mensal/híbrido/
  // porcentagem/diária) — aponta para o catálogo já existente de
  // DriverBillingPlan do tenant, não duplica o conceito.
  @Column({ name: 'billing_plan_id', nullable: true })
  billingPlanId: string | null;

  // RN-064 (Etapa 6) — limite de dívida do motorista (comissões de corridas
  // em dinheiro debitadas da carteira). Preenchido com o limite da franquia
  // quando a dívida o ultrapassa: o motorista sai de operação e só volta a
  // ficar online com o saldo de volta acima de −limite (null = sem bloqueio).
  @Column({ name: 'bloqueio_divida_limite', type: 'decimal', precision: 10, scale: 2, nullable: true })
  bloqueioDividaLimite: number | null;

  // Contrato de parceria aceito na Etapa 07 do wizard, e quando — Contract já
  // existente (backend/src/contracts), aqui só registramos qual versão este
  // motorista aceitou e quando.
  @Column({ name: 'contract_id', nullable: true })
  contractId: string | null;

  @Column({ name: 'contract_accepted_at', type: 'timestamp', nullable: true })
  contractAcceptedAt: Date | null;

  // Endereço IP de onde o contrato foi aceito — exibido na aba "Contrato" da
  // tela de Análise de Cadastro, valor probatório do aceite.
  @Column({ name: 'contract_accepted_ip', nullable: true })
  contractAcceptedIp: string | null;

  // F0-04 — de onde veio o cadastro (wizard do app × painel). NULL = legado.
  @Column({ type: 'varchar', length: 20, nullable: true })
  origem: MotoristaOrigem | null;

  // Dados bancários coletados na Etapa 05 do wizard (pixKey/pixKeyType já
  // existiam — banco/agência/conta/tipo de conta eram descartados até aqui).
  @Column({ nullable: true })
  bank: string | null;

  @Column({ nullable: true })
  agency: string | null;

  @Column({ nullable: true })
  account: string | null;

  @Column({ name: 'account_type', nullable: true })
  accountType: string | null;

  // Centro de Indicações (app mobile, backend/src/referrals) — código próprio
  // gerado sob demanda no primeiro GET /referrals/me (BR-REF-001/003, único
  // por constraint de banco). referredByCode/referredByDriverId gravam com
  // qual código (e de qual motorista) ESTE motorista se cadastrou, quando
  // veio de uma indicação — nulo pro cadastro comum, sem indicação.
  @Column({ name: 'referral_code', nullable: true, unique: true })
  referralCode: string | null;

  @Column({ name: 'referred_by_code', nullable: true })
  referredByCode: string | null;

  @Column({ name: 'referred_by_driver_id', nullable: true })
  referredByDriverId: string | null;

  // "Meu Perfil" (app motorista) — BR-PERFIL-004/005 (espelha Passageiro):
  // valor proposto + código (hash)/expiração enquanto a troca de telefone/
  // e-mail aguarda confirmação. Nunca expostos em getMyProfile — só usados
  // internamente pelo fluxo de OTP.
  @Column({ name: 'pending_phone', nullable: true })
  pendingPhone: string | null;

  @Column({ name: 'phone_otp_hash', nullable: true })
  phoneOtpHash: string | null;

  @Column({ name: 'phone_otp_expires_at', type: 'timestamp', nullable: true })
  phoneOtpExpiresAt: Date | null;

  @Column({ name: 'pending_email', nullable: true })
  pendingEmail: string | null;

  @Column({ name: 'email_otp_hash', nullable: true })
  emailOtpHash: string | null;

  @Column({ name: 'email_otp_expires_at', type: 'timestamp', nullable: true })
  emailOtpExpiresAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
