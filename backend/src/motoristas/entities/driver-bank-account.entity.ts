import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum BankAccountType {
  CORRENTE = 'CORRENTE',
  POUPANCA = 'POUPANCA',
  // Conta de pagamento (fintechs) — coletada no autocadastro; não recebe TED
  // pelo gateway (repasse automático vai pela chave Pix). Coluna é varchar.
  PAGAMENTO = 'PAGAMENTO',
}

// Formas de Recebimento — Contas Bancárias. Tabela nova (1-pra-N com
// Motorista) porque o motorista pode ter várias contas com uma marcada
// "Principal" — as colunas simples bank/agency/account/accountType em
// Motorista (preenchidas na Etapa 05 do wizard de autocadastro) não davam
// pra isso; a migration que cria esta tabela migra esses dados como o
// primeiro registro Principal de cada motorista, não descarta nada.
@Entity('driver_bank_accounts')
export class DriverBankAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'driver_id' })
  driverId: string;

  @Column({ name: 'bank_code', nullable: true })
  bankCode: string | null;

  @Column({ name: 'bank_name' })
  bankName: string;

  @Column({ name: 'account_type', type: 'enum', enum: BankAccountType, default: BankAccountType.CORRENTE })
  accountType: BankAccountType;

  @Column()
  agency: string;

  @Column()
  account: string;

  @Column({ name: 'account_digit', nullable: true })
  accountDigit: string | null;

  @Column({ name: 'holder_name' })
  holderName: string;

  @Column({ name: 'holder_cpf' })
  holderCpf: string;

  @Column({ name: 'is_principal', default: false })
  isPrincipal: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
