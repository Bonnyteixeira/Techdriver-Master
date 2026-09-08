import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'user_id', nullable: true })
  userId: string;

  @Column()
  action: string;

  @Column({ nullable: true })
  resource: string;

  @Column({ name: 'resource_id', nullable: true })
  resourceId: string;

  @Column({ nullable: true })
  ip: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // GATE 6 (F-05) — trilha forense. Preenchidos por trigger no Postgres
  // (migration 1700000122000); a aplicação nunca escreve nem edita estes.
  @Column({ type: 'bigint', insert: false, update: false, select: false })
  seq?: string;

  @Column({ name: 'row_hash', type: 'char', length: 64, insert: false, update: false, select: false })
  rowHash?: string;

  @Column({ name: 'prev_hash', type: 'char', length: 64, insert: false, update: false, select: false })
  prevHash?: string;

  // Posição da cadeia — atribuída pelo trigger DENTRO do advisory lock
  // (migr. 1700000141000). É por ela que a cadeia é encadeada/verificada,
  // não pelo `seq` (que é pré-alocado e pode commitar fora de ordem).
  @Column({ name: 'chain_pos', type: 'bigint', insert: false, update: false, select: false })
  chainPos?: string;
}
