import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// GATE 7.1 — a autorização de UM usuário do escritório para UMA franquia.
// João pode acessar Catanduva e Florianópolis mas não Campinas; e a permissão
// que tem em Catanduva não vale em Florianópolis. A permissão efetiva é a
// INTERSEÇÃO deste grant com a permissão da relação (accounting_firm_tenants).
@Entity('accounting_user_grants')
export class AccountingUserGrant {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'accounting_user_id', type: 'uuid' }) accountingUserId: string;
  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  permissoes: Record<string, Record<string, boolean>>;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
  @UpdateDateColumn({ name: 'updated_at' }) atualizadoEm: Date;
}
