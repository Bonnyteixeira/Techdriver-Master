import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum AppPlatform {
  ANDROID = 'ANDROID',
  IOS = 'IOS',
}

// Registro de versões publicadas do aplicativo (BR-ABOUT-003).
//
// Divisão de responsabilidade deliberada: a versão e o build que a tela mostra
// NÃO saem desta tabela — saem do próprio binário instalado, via
// `expo-application` (nativeApplicationVersion / nativeBuildVersion). É o único
// jeito de o número exibido ser sempre o do APK que o motorista realmente tem
// na mão; se viesse do servidor, um motorista com versão antiga veria o número
// da versão nova e o campo mentiria.
//
// Esta tabela guarda o que o binário não sabe sobre si mesmo — data de
// lançamento e notas da versão — e é o que o Painel Master administra. O app
// casa a própria versão com a linha correspondente aqui para preencher
// "Data da versão"; se não achar, simplesmente omite o campo.
//
// Não é multi-tenant: o aplicativo é um só para toda a rede — uma franquia não
// publica a própria versão do APK.
@Entity('app_versions')
@Index(['plataforma', 'versao', 'build'], { unique: true })
export class AppVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: AppPlatform })
  plataforma: AppPlatform;

  /** Ex.: "1.0.0" — casa com nativeApplicationVersion no app. */
  @Column()
  versao: string;

  /** Ex.: "100" — casa com nativeBuildVersion (versionCode no Android). */
  @Column()
  build: string;

  @Column({ name: 'data_lancamento', type: 'date' })
  dataLancamento: string;

  @Column({ type: 'text', nullable: true })
  notas: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
