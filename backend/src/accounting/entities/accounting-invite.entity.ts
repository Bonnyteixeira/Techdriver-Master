import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// GATE 7.2 — convite de uma FRANQUIA para um ESCRITÓRIO contábil.
// O convite é a origem auditável da relação accounting_firm_tenants: a franquia
// convida (CONVITE_ENVIADO) → o escritório aceita → a relação vira ATIVO.
// tokenHash: SHA-256 do token entregue ao escritório (o token cru nunca é
// persistido). UNIQUE parcial (tenant_id, cnpj_normalizado) enquanto PENDENTE
// impede convite duplicado para o mesmo CNPJ na mesma franquia.
export enum AccountingInviteStatus {
  PENDENTE = 'PENDENTE',
  ACEITO = 'ACEITO',
  RECUSADO = 'RECUSADO',
  EXPIRADO = 'EXPIRADO',
  CANCELADO = 'CANCELADO',
}

@Entity('accounting_invites')
export class AccountingInvite {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  // CNPJ normalizado (só dígitos) do escritório convidado — o vínculo é por CNPJ,
  // não por id, porque o escritório pode ainda não existir no cadastro.
  @Column({ name: 'cnpj_normalizado' }) cnpjNormalizado: string;
  @Column({ name: 'accounting_firm_id', type: 'uuid', nullable: true }) accountingFirmId: string | null;

  @Column({ name: 'email_convidado' }) emailConvidado: string;
  @Column({ name: 'razao_social_sugerida', nullable: true }) razaoSocialSugerida: string | null;

  @Column({ name: 'token_hash' }) tokenHash: string;

  // permissões que a relação receberá quando o convite for aceito
  @Column({ type: 'jsonb', default: () => "'{}'" })
  permissoes: Record<string, Record<string, boolean>>;

  @Column({ type: 'enum', enum: AccountingInviteStatus, default: AccountingInviteStatus.PENDENTE })
  status: AccountingInviteStatus;

  @Column({ name: 'expira_em', type: 'timestamp' }) expiraEm: Date;
  @Column({ name: 'aceito_em', type: 'timestamp', nullable: true }) aceitoEm: Date | null;
  @Column({ name: 'aceito_por_user_id', type: 'uuid', nullable: true }) aceitoPorUserId: string | null;
  @Column({ name: 'criado_por_user_id', type: 'uuid', nullable: true }) criadoPorUserId: string | null;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
  @UpdateDateColumn({ name: 'updated_at' }) atualizadoEm: Date;
}
