import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// GATE 7.2 — Pacote Contábil: fotografia controlada e versionada dos dados
// OFICIAIS de um (escritório, franquia, período). Nunca sobrescrito: cada
// regeneração cria uma nova versão. `conteudoHash` = SHA-256 determinístico do
// conteúdo relevante — detecta alteração silenciosa. O conteúdo consome os
// serviços oficiais (Controladoria/Financeiro); NÃO há segunda engine.
export enum AccountingPackageStatus {
  GERADO = 'GERADO',
  DISPONIVEL = 'DISPONIVEL',
  ARQUIVADO = 'ARQUIVADO',
}

@Entity('accounting_packages')
export class AccountingPackage {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  @Column({ name: 'accounting_firm_id', type: 'uuid' }) accountingFirmId: string;
  @Column({ name: 'accounting_user_id', type: 'uuid' }) accountingUserId: string;

  // competência AAAA-MM
  @Column() periodo: string;
  @Column() regime: string;
  @Column({ type: 'int' }) versao: number;

  @Column({ type: 'jsonb' }) conteudo: Record<string, unknown>;
  @Column({ name: 'conteudo_hash', length: 64 }) conteudoHash: string;

  @Column({ type: 'enum', enum: AccountingPackageStatus, default: AccountingPackageStatus.DISPONIVEL })
  status: AccountingPackageStatus;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
