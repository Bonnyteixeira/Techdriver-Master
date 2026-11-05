import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// RN-051 / T-04 — `Idempotency-Key` enviada pelo app numa operação que cria
// recurso (hoje: POST /corridas). UNIQUE (user_id, escopo, chave): o retry da
// mesma requisição (rede caiu depois do servidor gravar) devolve o MESMO
// recurso em vez de criar outro (migration 1700000200000, com RLS).
@Entity('idempotency_keys')
export class IdempotencyKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ type: 'varchar', length: 40 })
  escopo: string;

  @Column({ type: 'varchar', length: 200 })
  chave: string;

  @Column({ name: 'recurso_id', type: 'uuid', nullable: true })
  recursoId: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
