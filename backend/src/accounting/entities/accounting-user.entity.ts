import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum AccountingUserStatus { ATIVO = 'ATIVO', INATIVO = 'INATIVO' }

// Equipe de um escritório contábil (contadores/analistas/auxiliares) — registro
// de contato/organograma, sem login próprio (diferente do AccountingFirm, que tem
// a própria conta de acesso). ultimoAcesso não é resolvido aqui porque não há User
// vinculado — fica sempre null até este conceito ganhar login próprio, se um dia
// fizer sentido (hoje quem loga pela equipe do escritório é a conta do escritório).
@Entity('accounting_users')
export class AccountingUser {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'escritorio_id', type: 'uuid' }) escritorioId: string;
  // GATE 7.1 — o login (users.role = CONTADOR) deste usuário do escritório.
  @Column({ name: 'user_id', type: 'uuid', nullable: true }) userId: string | null;

  @Column() nome: string;
  @Column({ nullable: true }) cargo: string | null;
  @Column() email: string;
  @Column({ nullable: true }) telefone: string | null;
  @Column({ type: 'enum', enum: AccountingUserStatus, default: AccountingUserStatus.ATIVO }) status: AccountingUserStatus;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
