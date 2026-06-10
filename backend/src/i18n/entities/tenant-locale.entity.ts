import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

// Idiomas definidos explicitamente em doc/17 §Fase 8
export enum SupportedLanguage {
  PT_BR = 'pt-BR',
  EN_US = 'en-US',
  ES    = 'es',
}

// Moedas principais dos mercados-alvo (doc/17 §Mercados Prioritários)
export enum SupportedCurrency {
  BRL = 'BRL', // Brasil
  USD = 'USD', // América do Norte
  EUR = 'EUR', // Europa
  ARS = 'ARS', // Argentina
  COP = 'COP', // Colômbia
  MXN = 'MXN', // México
}

@Entity('tenant_locales')
export class TenantLocale {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', unique: true })
  tenantId: string;

  @Column({ type: 'enum', enum: SupportedLanguage, default: SupportedLanguage.PT_BR })
  language: SupportedLanguage;

  @Column({ type: 'enum', enum: SupportedCurrency, default: SupportedCurrency.BRL })
  currency: SupportedCurrency;

  // IANA timezone — ex: America/Sao_Paulo, America/New_York, Europe/Lisbon
  @Column({ default: 'America/Sao_Paulo' })
  timezone: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
