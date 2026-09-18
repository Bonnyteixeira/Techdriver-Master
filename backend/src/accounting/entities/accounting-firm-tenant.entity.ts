import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// GATE 7.1 — a relação franquia ↔ escritório. Cada linha é INDEPENDENTE:
// status e permissões próprios. Revogar a relação de uma franquia não toca as
// outras. UNIQUE(accounting_firm_id, tenant_id) — uma franquia não convida o
// mesmo escritório duas vezes.
export enum AccountingFirmTenantStatus {
  CONVITE_ENVIADO = 'CONVITE_ENVIADO',
  ATIVO = 'ATIVO',
  SUSPENSO = 'SUSPENSO',
  REVOGADO = 'REVOGADO',
}

@Entity('accounting_firm_tenants')
export class AccountingFirmTenant {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'accounting_firm_id', type: 'uuid' }) accountingFirmId: string;
  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;

  @Column({ type: 'enum', enum: AccountingFirmTenantStatus, default: AccountingFirmTenantStatus.ATIVO })
  status: AccountingFirmTenantStatus;

  // { moduloId: { view:true, download:true, export:false, request:true } }
  @Column({ type: 'jsonb', default: () => "'{}'" })
  permissoes: Record<string, Record<string, boolean>>;

  @Column({ name: 'convidado_em', type: 'timestamp', nullable: true }) convidadoEm: Date | null;
  @Column({ name: 'ativo_em', type: 'timestamp', nullable: true }) ativoEm: Date | null;
  @Column({ name: 'revogado_em', type: 'timestamp', nullable: true }) revogadoEm: Date | null;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
  @UpdateDateColumn({ name: 'updated_at' }) atualizadoEm: Date;
}
