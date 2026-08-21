import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// As 5 redes pedidas pela tela Sobre. É enum (e não texto livre) porque o app
// resolve o ícone oficial de cada rede a partir deste valor — texto livre
// deixaria a tela sem ícone quando alguém digitasse "insta" ou "Instagram ".
export enum SocialNetwork {
  INSTAGRAM = 'INSTAGRAM',
  FACEBOOK = 'FACEBOOK',
  LINKEDIN = 'LINKEDIN',
  YOUTUBE = 'YOUTUBE',
  TIKTOK = 'TIKTOK',
}

// Redes sociais institucionais (BR-ABOUT-004: links configuráveis).
// Mesmo escopo do CompanyProfile: `tenant_id` NULL = rede/Matriz; uma franquia
// que cadastrar as próprias substitui a lista inteira da Matriz — e não uma
// mistura das duas, que deixaria o motorista vendo dois Instagram diferentes.
// Unicidade (tenant, rede) e (global, rede) vem de índices parciais na
// migração — mesmo motivo do CompanyProfile: NULL não conflita com NULL.
@Entity('company_social_links')
export class CompanySocialLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
  tenantId: string | null;

  @Column({ type: 'enum', enum: SocialNetwork })
  rede: SocialNetwork;

  @Column()
  url: string;

  @Column({ default: true })
  ativo: boolean;

  @Column({ default: 0 })
  ordem: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
