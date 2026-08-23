import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Mesmos 4 valores de backend/src/motoristas/entities/driver-pix-key.entity.ts
// — duplicado aqui de propósito, mesma convenção já usada no projeto pra
// manter os módulos de passageiro/motorista desacoplados.
export enum PixKeyType {
  CPF = 'CPF',
  EMAIL = 'EMAIL',
  PHONE = 'PHONE',
  RANDOM = 'RANDOM',
}

// Chave Pix do passageiro (Onboarding Etapa 05, BR-PASS-011) — só para
// reembolso/estorno/cashback. NUNCA usada para cobrar uma corrida (quem paga
// a corrida é dinheiro ou PassengerCardToken/cartão tokenizado). Mesma forma
// de DriverPixKey, só troca a FK.
@Entity('passenger_pix_keys')
export class PassengerPixKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passenger_id' })
  passengerId: string;

  @Column({ name: 'key_type', type: 'enum', enum: PixKeyType })
  keyType: PixKeyType;

  @Column({ name: 'key_value' })
  keyValue: string;

  @Column({ name: 'is_principal', default: false })
  isPrincipal: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
