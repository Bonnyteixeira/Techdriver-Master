import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';
import { PagamentoMetodo } from '../../corridas/entities/corrida.entity';

export enum PassageiroStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
  BLOQUEADO = 'BLOQUEADO',
  PENDENTE = 'PENDENTE',
}

// De onde o cadastro nasceu. CENTRAL_ATENDIMENTO = passageiro avulso criado
// pela Central (sem conta no app, sem e-mail sintético, sem consentimento LGPD
// automático — ver PassageirosService.findOrCreateAvulso / auditoria A-C4).
export enum PassageiroOrigemCadastro {
  APP = 'APP',
  PAINEL = 'PAINEL',
  CENTRAL_ATENDIMENTO = 'CENTRAL_ATENDIMENTO',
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

  // Passageiro avulso da Central de Atendimento não tem e-mail — o índice
  // unique permite múltiplos NULL no Postgres.
  @Column({ unique: true, nullable: true })
  email: string | null;

  @Column({ nullable: true })
  phone: string;

  @Column({ nullable: true })
  cpf: string;

  @Column({ name: 'birth_date', type: 'date', nullable: true })
  birthDate: Date;

  @Column({ name: 'profile_photo_url', nullable: true })
  profilePhotoUrl: string;

  // "Editar Perfil" (app passageiro) — mesmo padrão de Motorista.photoUpdatedAt.
  @Column({ name: 'photo_updated_at', type: 'timestamp', nullable: true })
  photoUpdatedAt: Date | null;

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

  // Etapa de Endereço do wizard (app mobile) — sempre 'Brasil' na prática
  // (ViaCEP, chamado pelo app, só resolve CEP brasileiro; ver
  // passenger-registration/screens/AddressScreen.tsx no app), mas mapeado
  // como coluna própria (não fixo no código) pra não travar o cadastro caso
  // o passageiro edite manualmente sem passar pelo autopreenchimento.
  @Column({ nullable: true })
  country: string;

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

  // Carteira — "usar saldo automaticamente" (só a preferência; o motor de
  // pagamento da corrida ainda usa 1 método só, sem split entre carteira e
  // cartão — ver migration AddUsarCarteiraAutomaticamenteToPassageiro).
  @Column({ name: 'usar_carteira_automaticamente', default: false })
  usarCarteiraAutomaticamente: boolean;

  // Tela Forma de Pagamento — método usado por padrão sempre que uma
  // corrida é solicitada (RideRequestScreen pré-seleciona a partir daqui,
  // caindo pro heurístico antigo — dinheiro > cartão > pix — quando null ou
  // quando o método escolhido deixou de estar disponível, ex.: CARTAO_* sem
  // nenhum cartão salvo). Reaproveita o mesmo enum de Corrida.pagamentoMetodo
  // (nunca duplica a lista de valores). Independente de
  // usarCarteiraAutomaticamente: a Carteira automática continua vencendo
  // ESTE campo quando ligada e o saldo cobrir a corrida (resolução no
  // cliente, RideRequestScreen — mesmo lugar que já combina saldo/cartões/
  // dinheiro hoje).
  @Column({ name: 'metodo_pagamento_padrao', type: 'enum', enum: PagamentoMetodo, nullable: true })
  metodoPagamentoPadrao: PagamentoMetodo | null;

  // "Meu Perfil" (app passageiro) — BR-PERFIL-004/005: valor proposto +
  // código (hash)/expiração enquanto a troca de telefone/e-mail aguarda
  // confirmação (ver PassageirosService.requestPhoneChange/requestEmailChange).
  // Nunca expostos em getMyProfile — só usados internamente pelo fluxo de OTP.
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

  @Column({ name: 'origem_cadastro', type: 'enum', enum: PassageiroOrigemCadastro, default: PassageiroOrigemCadastro.APP })
  origemCadastro: PassageiroOrigemCadastro;

  // true = passageiro de balcão da Central (sem login, sem app). Dedupe por
  // (tenant_id, phone) em vez do dedupe global de e-mail/telefone.
  @Column({ default: false })
  avulso: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
