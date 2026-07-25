import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum PayrollEntryStatus { PENDENTE = 'PENDENTE', PROCESSADA = 'PROCESSADA', PAGA = 'PAGA' }

// Lançamento de folha de pagamento por funcionário/competência. funcionarioId
// referencia hr_employees.id sem FK (módulos diferentes, mesmo padrão de referência
// solta usado em todo o app pra relações entre domínios distintos); funcionarioNome
// é resolvido por lookup contra HrService ao ler, nunca denormalizado.
@Entity('payroll_entries')
export class PayrollEntry {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'funcionario_id', type: 'uuid' }) funcionarioId: string;

  @Column() competencia: string;

  @Column({ name: 'salario_base', type: 'decimal', precision: 12, scale: 2 }) salarioBase: number;
  @Column({ name: 'desconto_inss', type: 'decimal', precision: 12, scale: 2, default: 0 }) descontoInss: number;
  @Column({ name: 'desconto_irrf', type: 'decimal', precision: 12, scale: 2, default: 0 }) descontoIrrf: number;
  @Column({ name: 'outros_descontos', type: 'decimal', precision: 12, scale: 2, default: 0 }) outrosDescontos: number;
  @Column({ name: 'vale_transporte', type: 'decimal', precision: 12, scale: 2, default: 0 }) valeTransporte: number;
  @Column({ name: 'vale_refeicao', type: 'decimal', precision: 12, scale: 2, default: 0 }) valeRefeicao: number;
  @Column({ name: 'outros_beneficios', type: 'decimal', precision: 12, scale: 2, default: 0 }) outrosBeneficios: number;
  @Column({ name: 'valor_liquido', type: 'decimal', precision: 12, scale: 2 }) valorLiquido: number;

  @Column({ type: 'enum', enum: PayrollEntryStatus, default: PayrollEntryStatus.PENDENTE }) status: PayrollEntryStatus;
  @Column({ name: 'data_pagamento', type: 'date', nullable: true }) dataPagamento: Date | null;
  @Column({ type: 'text', nullable: true }) observacoes: string | null;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
