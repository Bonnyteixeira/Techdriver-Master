import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('consent_records')
export class ConsentRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'term_version' })
  termVersion: string;

  @Column({ nullable: true })
  ip: string;

  @Column({ name: 'consented_at', type: 'timestamp' })
  consentedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
