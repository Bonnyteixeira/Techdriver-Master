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

  // RN-038 — quando o telefone da conta foi provado por OTP (cadastro pelo app).
  @Column({ name: 'phone_verified_at', type: 'timestamp', nullable: true })
  phoneVerifiedAt: Date | null;

  @Column({ name: 'password_hash', select: false })
  passwordHash: string;

  @Column({ type: 'enum', enum: Role, default: Role.TENANT_ADMIN })
  role: Role;

  // RN-075 / D8 — papéis de app que a conta possui (DRIVER/PASSENGER).
  // `role` acima é o papel ATIVO da sessão; a troca só aceita um destes.
  @Column({ name: 'perfis_app', type: 'varchar', length: 20, array: true, default: () => "'{}'" })
  perfisApp: Role[];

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

  // GATE HR — Configurações real enforcement.
  // "Forçar Troca de Senha no Primeiro Acesso": true enquanto o usuário ainda
  // está usando uma senha atribuída por um terceiro (convite/reset do RH) e a
  // política do tenant exige troca — AuthService.login() intercepta antes de
  // emitir tokens finais (mesmo padrão de mfaSetupRequired). Nunca setado pra
  // troca de senha voluntária (AuthService.changePassword já exige a senha
  // atual, dispensa forçar de novo).
  @Column({ name: 'must_change_password', default: false })
  mustChangePassword: boolean;

  // "Permitir Múltiplos Logins": quando OFF pro tenant, um novo login bumpa
  // este contador e embarca o novo valor no JWT — JwtStrategy.revalidar()
  // compara a cada request e derruba qualquer token com versão anterior
  // (login em outro dispositivo = sessões antigas encerradas de verdade, não
  // só o refresh token). Default 0; nunca decrementado.
  @Column({ name: 'token_version', default: 0 })
  tokenVersion: number;

  @Column({ name: 'reset_password_token', nullable: true, select: false })
  resetPasswordToken: string | null;

  @Column({ name: 'reset_password_expiry', type: 'timestamp', nullable: true, select: false })
  resetPasswordExpiry: Date | null;

  // Login biométrico (Face ID/Touch ID/Digital) do app mobile — camada opcional
  // sobre a sessão JWT já existente, nunca a substitui. `lastDeviceId` guarda o
  // único aparelho autorizado a usar biometria por vez (BR-BIO-007: trocar de
  // aparelho exige login completo de novo, que reseta este campo via enable()).
  @Column({ name: 'biometric_enabled', default: false })
  biometricEnabled: boolean;

  @Column({ name: 'last_biometric_login_at', type: 'timestamp', nullable: true })
  lastBiometricLoginAt: Date | null;

  @Column({ name: 'last_device_id', nullable: true })
  lastDeviceId: string | null;

  // Login biométrico na tela de Login (depois de "Sair"): SHA-256 do segredo
  // de aparelho emitido em enableBiometric. O segredo cru só existe no
  // SecureStore do aparelho, protegido pela própria biometria (Keystore/
  // Keychain com autenticação obrigatória) — nunca é gravado aqui. Zerado
  // junto com biometricEnabled (desativar, trocar/redefinir senha).
  @Column({ name: 'biometric_secret_hash', type: 'varchar', nullable: true, select: false })
  biometricSecretHash: string | null;

  // Idioma de interface individual (Central de Idiomas, app mobile) —
  // BR-LANG-001/002: pertence só a este usuário, nunca afeta outros. Livre
  // (não FK pra app_languages) de propósito: se um idioma for desativado no
  // Painel Master depois, quem já estava nele não fica com um valor "órfão"
  // quebrando uma FK — o app mobile já cai pro fallback pt-BR sozinho
  // (i18n.ts.translate()) quando o dicionário não existe mais na lista ativa.
  @Column({ name: 'preferred_language', default: 'pt-BR' })
  preferredLanguage: string;

  // Tema visual do app mobile (Central de Aparência) — BR-THEME-001: pertence
  // só a este usuário, nunca afeta outros, mesmo raciocínio de
  // `preferredLanguage` acima. Guarda o `ThemeMode` do app
  // (mobile/src/shared/theme/themes/types.ts: 'light'|'dark'|'gold') sem
  // reencodar em um enum próprio — evita uma camada de mapeamento redundante
  // entre backend e o Theme Engine, que já é a fonte de verdade da paleta.
  // Default 'light' — usuário novo (autocadastro) sempre abre o app no
  // Light na primeira vez, mesmo padrão do ThemeProvider (mobile). Só afeta
  // INSERTs novos; usuários existentes mantêm o que já escolheram.
  @Column({ name: 'preferred_theme', default: 'light' })
  preferredTheme: string;

  // Central de Som de Notificação (app mobile, motorista) — BR-SOUND-001:
  // individual por usuário. `notificationSoundId` guarda o id técnico da
  // biblioteca embarcada no app (mobile/src/modules/driver/sounds/
  // soundLibrary.ts — os 10 sons já existem como asset real, catalogados sem
  // depender de uma tabela administrável, mesmo raciocínio de
  // `preferredTheme`). Volume em 0–100 (não 0–1) pra não carregar duas
  // convenções de escala entre backend e app.
  @Column({ name: 'notification_sound_id', default: 'classic_ring' })
  notificationSoundId: string;

  @Column({ name: 'notification_volume', type: 'smallint', default: 100 })
  notificationVolume: number;

  @Column({ name: 'vibration_mode', default: 'medium' })
  vibrationMode: string;

  // BR-SOUND-003: som de Nova Corrida é independente do som geral acima —
  // é o alerta que precisa ser percebido de verdade (celular no bolso), por
  // isso tem escolha própria em vez de herdar notificationSoundId.
  @Column({ name: 'new_ride_sound_id', default: 'priority_ring' })
  newRideSoundId: string;

  // 'once' | 'twice' | 'thrice' | 'until_interaction' — validado no DTO
  // (UpdateMyNotificationPreferencesDto). 'until_interaction' tem timeout de
  // segurança do lado do app (BR-SOUND-010, useNewOfferChime.ts) — nunca é
  // "infinito" de verdade mesmo quando salvo assim.
  @Column({ name: 'notification_repeat_mode', default: 'twice' })
  notificationRepeatMode: string;

  // Foto de perfil (cabeçalho do painel). `avatarUrl` é o que o StorageService
  // devolveu — data URL inteira no provider local, por isso select:false (não
  // viaja em toda leitura de usuário). `avatarAtualizadoEm` é o que o painel
  // usa pra saber se há foto e pra furar o cache quando ela muda.
  @Column({ name: 'avatar_url', type: 'text', nullable: true, select: false })
  avatarUrl: string | null;

  @Column({ name: 'avatar_mime', type: 'varchar', length: 20, nullable: true })
  avatarMime: string | null;

  @Column({ name: 'avatar_provider', type: 'varchar', length: 10, nullable: true })
  avatarProvider: string | null;

  @Column({ name: 'avatar_storage_key', type: 'text', nullable: true, select: false })
  avatarStorageKey: string | null;

  @Column({ name: 'avatar_atualizado_em', type: 'timestamp', nullable: true })
  avatarAtualizadoEm: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
