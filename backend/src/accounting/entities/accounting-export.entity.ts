import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// GATE 7.2 — Exportação: toda extração sensível do Portal Contábil é registrada
// como um job auditável. `idempotencyKey` = hash(usuario+tenant+modulo+filtros+
// formato) — POSTs idênticos concorrentes retornam o MESMO registro em vez de
// gerar arquivos duplicados. Jobs grandes vão para a fila BullMQ (status
// PENDENTE→PROCESSANDO→DISPONIVEL); pequenos resolvem inline.
export enum AccountingExportStatus {
  PENDENTE = 'PENDENTE',
  PROCESSANDO = 'PROCESSANDO',
  DISPONIVEL = 'DISPONIVEL',
  ERRO = 'ERRO',
}

@Entity('accounting_exports')
export class AccountingExport {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  @Column({ name: 'accounting_firm_id', type: 'uuid' }) accountingFirmId: string;
  @Column({ name: 'accounting_user_id', type: 'uuid' }) accountingUserId: string;

  @Column() modulo: string;
  @Column() formato: string; // CSV | XLSX | PDF
  @Column({ type: 'jsonb', default: () => "'{}'" }) filtros: Record<string, unknown>;

  @Column({ name: 'idempotency_key' }) idempotencyKey: string;

  @Column({ type: 'enum', enum: AccountingExportStatus, default: AccountingExportStatus.PENDENTE })
  status: AccountingExportStatus;

  @Column({ name: 'linhas', type: 'int', nullable: true }) linhas: number | null;
  @Column({ name: 'arquivo', type: 'text', nullable: true }) arquivo: string | null; // data URL
  @Column({ name: 'conteudo_hash', length: 64, nullable: true }) conteudoHash: string | null;
  @Column({ name: 'erro', type: 'text', nullable: true }) erro: string | null;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
  @UpdateDateColumn({ name: 'updated_at' }) atualizadoEm: Date;
}
