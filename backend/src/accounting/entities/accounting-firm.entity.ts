import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// GATE 7 (CTB-003/§6) — ciclo de vida do vínculo franquia ↔ escritório.
// SUSPENSO = pausado temporariamente pela franquia; REVOGADO = vínculo
// encerrado, histórico preservado (sem hard delete).
export enum AccountingFirmStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
  SUSPENSO = 'SUSPENSO',
  REVOGADO = 'REVOGADO',
}
export enum AccountingFirmStatusAcesso {
  CONVITE_ENVIADO = 'CONVITE_ENVIADO',
  AGUARDANDO_PRIMEIRO_ACESSO = 'AGUARDANDO_PRIMEIRO_ACESSO',
  ATIVO = 'ATIVO',
  BLOQUEADO = 'BLOQUEADO',
  INATIVO = 'INATIVO',
}

// tenant_id NULL = escritório cadastrado pela própria Matriz (atende a rede
// inteira). Um mesmo escritório real (mesmo CNPJ) que atende várias franquias
// gera uma linha POR FRANQUIA — cada franquia cadastra sua própria relação com o
// escritório, sempre escopada ao próprio tenant (decisão do usuário; nada de um
// array de "franquiasVinculadas" tentando fazer 1 linha servir vários tenants,
// o que não teria como mapear pra um único User real de qualquer forma). Mesmo
// espírito de "Acesso ao Sistema" real do HrEmployee: possuiAcesso=true cria um
// User de verdade, escopado ao tenantId desta linha.
@Entity('accounting_firms')
export class AccountingFirm {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'user_id', type: 'uuid', nullable: true }) userId: string | null;

  @Column({ name: 'razao_social' }) razaoSocial: string;
  @Column({ name: 'nome_fantasia' }) nomeFantasia: string;
  @Column() cnpj: string;
  @Column({ name: 'inscricao_estadual', nullable: true }) inscricaoEstadual: string | null;
  @Column({ name: 'inscricao_municipal', nullable: true }) inscricaoMunicipal: string | null;
  @Column({ name: 'data_fundacao', type: 'date', nullable: true }) dataFundacao: Date | null;

  @Column({ name: 'telefone_comercial' }) telefoneComercial: string;
  @Column() whatsapp: string;
  @Column({ name: 'email_principal' }) emailPrincipal: string;

  @Column({ nullable: true }) cep: string | null;
  @Column() logradouro: string;
  @Column() numero: string;
  @Column({ nullable: true }) complemento: string | null;
  @Column() bairro: string;
  @Column() cidade: string;
  @Column() estado: string;

  @Column({ name: 'responsavel_nome' }) responsavelNome: string;
  @Column({ name: 'responsavel_cpf' }) responsavelCpf: string;
  @Column({ name: 'responsavel_crc' }) responsavelCrc: string;
  @Column({ name: 'responsavel_telefone' }) responsavelTelefone: string;
  @Column({ name: 'responsavel_whatsapp' }) responsavelWhatsapp: string;
  @Column({ name: 'responsavel_email' }) responsavelEmail: string;

  @Column({ name: 'possui_acesso', default: false }) possuiAcesso: boolean;
  @Column({ name: 'email_acesso', nullable: true }) emailAcesso: string | null;
  @Column({ nullable: true }) login: string | null;
  @Column({ name: 'perfil_acesso', nullable: true }) perfilAcesso: string | null;
  @Column({ name: 'status_acesso', type: 'enum', enum: AccountingFirmStatusAcesso, default: AccountingFirmStatusAcesso.INATIVO })
  statusAcesso: AccountingFirmStatusAcesso;

  @Column({ type: 'jsonb', default: () => "'{}'" }) permissoes: Record<string, Record<string, boolean>>;
  @Column({ type: 'enum', enum: AccountingFirmStatus, default: AccountingFirmStatus.ATIVO }) status: AccountingFirmStatus;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
