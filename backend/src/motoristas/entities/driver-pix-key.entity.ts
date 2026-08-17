import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum PixKeyType {
  CPF = 'CPF',
  EMAIL = 'EMAIL',
  PHONE = 'PHONE',
  RANDOM = 'RANDOM',
}

// Formas de Recebimento — Chaves Pix. Tabela nova (1-pra-N com Motorista)
// pelo mesmo motivo de DriverBankAccount — o motorista pode ter várias
// chaves com uma marcada "Principal"; Motorista.pixKey/pixKeyType (Etapa 05
// do wizard) é migrado como o primeiro registro Principal.
@Entity('driver_pix_keys')
export class DriverPixKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'driver_id' })
  driverId: string;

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
